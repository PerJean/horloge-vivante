import { activity } from './activities/registry';
import { addDays, atTime, startOfDay } from './time/civil';
import { avecAvances, occurrencesOfDay } from './schedule/resolve';
import type { Planning } from './schedule/types';

/**
 * Horloge « scénique » : le ciel suit le planning (nuit au coucher, aube au réveil),
 * pas le soleil réel. Les couleurs sont des entiers 0xRRGGBB (sRGB).
 */
export interface SkyState {
  phase: 'nuit' | 'aube' | 'lever' | 'jour' | 'dore' | 'couchant' | 'soiree';
  top: number;
  horizon: number;
  sunColor: number;
  sunIntensity: number;
  hemi: number;
  /** 0 = lampes éteintes, 1 = toutes allumées. */
  lamps: number;
  /** 0..1 */
  stars: number;
  /** 0 = plein jour, 1 = pleine nuit (pour la veilleuse, l'assombrissement, la lune). */
  night: number;
  /** Hauteur du soleil −1 (sous l'horizon) .. 1 (zénith), pour placer soleil et lune. */
  sunHeight: number;
}

type Key = Omit<SkyState, 'phase'>;
const P: Record<SkyState['phase'], Key> = {
  nuit: { top: 0x0e1433, horizon: 0x283062, sunColor: 0x9db4ff, sunIntensity: 0.6, hemi: 0.35, lamps: 0, stars: 1, night: 1, sunHeight: -0.8 },
  aube: { top: 0x2e3470, horizon: 0xf0a7a6, sunColor: 0xffb8a0, sunIntensity: 1.0, hemi: 0.6, lamps: 0.4, stars: 0.4, night: 0.6, sunHeight: -0.1 },
  lever: { top: 0x8ec5f0, horizon: 0xffd6ae, sunColor: 0xffe2be, sunIntensity: 1.8, hemi: 1.1, lamps: 0.2, stars: 0, night: 0.1, sunHeight: 0.2 },
  jour: { top: 0x6fb7f2, horizon: 0xd2ecfb, sunColor: 0xfff6e6, sunIntensity: 2.4, hemi: 1.5, lamps: 0, stars: 0, night: 0, sunHeight: 0.9 },
  dore: { top: 0x78b6ec, horizon: 0xffe3b3, sunColor: 0xffe1a8, sunIntensity: 2.1, hemi: 1.35, lamps: 0, stars: 0, night: 0, sunHeight: 0.45 },
  couchant: { top: 0x5b5fa8, horizon: 0xff9e7a, sunColor: 0xff9a6b, sunIntensity: 1.4, hemi: 0.9, lamps: 0.7, stars: 0.15, night: 0.3, sunHeight: 0.02 },
  soiree: { top: 0x1e2556, horizon: 0x5b4886, sunColor: 0xa8b4ff, sunIntensity: 0.7, hemi: 0.5, lamps: 1, stars: 0.6, night: 0.75, sunHeight: -0.4 },
};

const MIN = 60_000;

function lerpColor(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  const r = Math.round(ar + (br - ar) * t), g = Math.round(ag + (bg - ag) * t), bl = Math.round(ab + (bb - ab) * t);
  return (r << 16) | (g << 8) | bl;
}
const smooth = (t: number) => t * t * (3 - 2 * t);

function mix(a: Key, b: Key, t: number): Key {
  const s = smooth(Math.min(1, Math.max(0, t)));
  const n = (x: number, y: number) => x + (y - x) * s;
  return {
    top: lerpColor(a.top, b.top, s),
    horizon: lerpColor(a.horizon, b.horizon, s),
    sunColor: lerpColor(a.sunColor, b.sunColor, s),
    sunIntensity: n(a.sunIntensity, b.sunIntensity),
    hemi: n(a.hemi, b.hemi),
    lamps: n(a.lamps, b.lamps),
    stars: n(a.stars, b.stars),
    night: n(a.night, b.night),
    sunHeight: n(a.sunHeight, b.sunHeight),
  };
}

/** Repères du jour : W (réveil), D (dîner), B (dodo), en millisecondes. */
export function dayMarks(planning: Planning, day: Date): { W: number; D: number; B: number } {
  const prevu = occurrencesOfDay(planning, day);
  // Coucher ou réveil avancé : la nuit suit. Le dîner garde son heure, sinon le ciel sauterait d'un coup.
  const occ = avecAvances(planning, prevu);
  const first = occ[0];
  const wake = occ.find((o) => o.activity === 'reveil') ?? first;
  const sleep = occ.find((o) => o.activity === 'dormir' && o.start.getTime() > (wake?.start.getTime() ?? 0));
  const B = sleep ? sleep.start.getTime() : atTime(day, '20:30').getTime();
  const dinner = prevu.find((o) => o.activity === 'diner');
  const D = dinner && dinner.start.getTime() < B ? dinner.start.getTime() : B - 90 * MIN;
  const W = wake ? wake.start.getTime() : atTime(day, '07:00').getTime();
  return { W, D, B };
}

/** Images-clés (heure, palette) d'une journée, strictement croissantes. */
function keyframes(planning: Planning, day: Date): [number, SkyState['phase']][] {
  const { W, D, B } = dayMarks(planning, day);
  const golden = atTime(day, '15:30').getTime();
  const raw: [number, SkyState['phase']][] = [
    [W - 45 * MIN, 'nuit'],
    [W - 10 * MIN, 'aube'],
    [W + 10 * MIN, 'lever'],
    [W + 50 * MIN, 'jour'],
    [Math.min(golden, D - 90 * MIN), 'jour'],
    [D - 45 * MIN, 'dore'],
    [D - 5 * MIN, 'couchant'],
    [D + 30 * MIN, 'soiree'],
    [B, 'soiree'],
    [B + 15 * MIN, 'nuit'],
  ];
  const out: [number, SkyState['phase']][] = [];
  for (const k of raw) {
    const prev = out[out.length - 1];
    if (prev && k[0] <= prev[0]) k[0] = prev[0] + 1;
    out.push(k);
  }
  return out;
}

export function skyAt(planning: Planning, now: Date): SkyState {
  const t = now.getTime();
  const today = startOfDay(now);
  // On prend les images-clés de la veille, du jour et du lendemain : la nuit chevauche minuit.
  const ks = [
    ...keyframes(planning, addDays(today, -1)),
    ...keyframes(planning, today),
    ...keyframes(planning, addDays(today, 1)),
  ].sort((a, b) => a[0] - b[0]);
  let i = 0;
  while (i < ks.length - 1 && (ks[i + 1] as [number, string])[0] <= t) i++;
  const [t0, p0] = ks[i] as [number, SkyState['phase']];
  const nextK = ks[i + 1];
  if (!nextK || t < t0) return { phase: p0, ...P[p0] };
  const [t1, p1] = nextK;
  const k = mix(P[p0], P[p1], (t - t0) / Math.max(1, t1 - t0));
  return { phase: (t - t0) / (t1 - t0) < 0.5 ? p0 : p1, ...k };
}

/**
 * Pénombre de la sieste : rideaux tirés en plein jour (k = 0 ouverts, 1 fermés). Lumière plus basse et
 * rosée, comme filtrée par les rideaux. Écrit dans `out` (aucune allocation).
 */
export function dimByCurtains(sky: SkyState, k: number, out: SkyState): SkyState {
  const s = smooth(Math.min(1, Math.max(0, k)));
  Object.assign(out, sky);
  out.sunIntensity = sky.sunIntensity * (1 - 0.5 * s);
  out.hemi = sky.hemi * (1 - 0.36 * s);
  out.sunColor = lerpColor(sky.sunColor, 0xffb9a8, 0.7 * s);
  return out;
}

/** Le lapin dort-il (pour le mode nuit de l'interface) ? */
export function isSleeping(activityId: string): boolean {
  return activityId === 'dormir';
}

export function zoneOf(activityId: string): string {
  return activity(activityId).zone;
}
