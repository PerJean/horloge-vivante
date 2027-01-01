import { ficheOf, type PictoId } from '../core/activities/sorties';
import type { DialArc } from '../core/dial';
import { shortDelay } from '../core/sayTime';
import { nightsBetween } from '../core/time/civil';
import type { Resolved } from '../core/schedule/types';

/**
 * Logique pure de l'interface enfants (aucun DOM) : ce que montrent la bulle, le badge et le cadran.
 * Testée sous Node (tests/unit/ui-*.test.ts).
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const MIN = 60_000;

/** Mode nuit de l'interface : du début de « dormir » jusqu'au réveil. */
export function isNightMode(resolved: Resolved): boolean {
  return resolved.current.activity === 'dormir' || Boolean(resolved.nuit);
}

/** Texte court du temps restant (pour les parents) : « dans 20 min », « dans 1 h 15 », « maintenant ! ». */
export function remainingText(ms: number, nights = 0): string {
  if (ms < MIN) return 'maintenant !';
  // Retour de vacances : les enfants comptent en dodos.
  if (ms >= 24 * 60 * MIN && nights > 0) return nights === 1 ? 'dans 1 dodo' : `dans ${nights} dodos`;
  return shortDelay(ms);
}

export interface BubbleModel {
  /** Dessin à montrer. */
  id: PictoId;
  mot: string;
  color: string;
  delay: string;
  /** Remplissage de la jauge, 0..1 (progression du créneau en cours). */
  progress: number;
  /** Les 5 dernières minutes : la bulle pulse doucement. */
  pulse: boolean;
  night: boolean;
}

/** Bulle « Ensuite » : l'activité suivante et la jauge du créneau en cours (la nuit : le réveil et la nuit). */
export function bubbleModel(resolved: Resolved, now: Date): BubbleModel {
  const next = ficheOf(resolved.next);
  const remaining = Math.max(0, resolved.end.getTime() - now.getTime());
  const span = Math.max(1, resolved.end.getTime() - resolved.current.start.getTime());
  const progress = Math.min(1, Math.max(0, (now.getTime() - resolved.current.start.getTime()) / span));
  return {
    id: next.picto,
    mot: next.mot,
    color: next.couleur,
    delay: remainingText(remaining, nightsBetween(now, resolved.end)),
    progress,
    pulse: remaining <= 5 * MIN,
    night: isNightMode(resolved),
  };
}

export interface BadgeModel {
  /** Dessin à montrer. */
  id: PictoId;
  mot: string;
  color: string;
}

/** Badge « Maintenant ». */
export function badgeModel(resolved: Resolved): BadgeModel {
  const a = ficheOf(resolved.current);
  return { id: a.picto, mot: a.mot, color: a.couleur };
}

// ─────────────────────────────── couleurs ───────────────────────────────

function parseHex(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0');
  const n = parseInt(full.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`.toUpperCase();
}

/** Mélange linéaire de deux couleurs « #RRGGBB » (t = part de b). */
export function mixColor(a: string, b: string, t: number): string {
  const A = parseHex(a);
  const B = parseHex(b);
  return toHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
}

/** Couleur d'un secteur la nuit : saturation ramenée à 55 % et un peu assombrie. */
export function nightColor(hex: string): string {
  const [r, g, b] = parseHex(hex);
  const grey = 0.299 * r + 0.587 * g + 0.114 * b;
  const s = 0.55;
  const k = 0.78;
  return toHex((grey + (r - grey) * s) * k, (grey + (g - grey) * s) * k, (grey + (b - grey) * s) * k);
}

/** Fond de la tuile du picto de la bulle : 18 % de la couleur de l'activité suivante dans le blanc. */
export function pictoTile(color: string, night: boolean): string {
  return night ? mixColor('#DDE3FF', color, 0.22) : mixColor('#FFFFFF', color, 0.18);
}

/** Fond du badge : 25 % de la couleur de l'activité dans le crème. */
export function badgeBackground(color: string, night: boolean): string {
  return night ? mixColor('#1E2547', color, 0.3) : mixColor('#FFF9F0', color, 0.25);
}

// ─────────────────────────────── cadran ───────────────────────────────

/** Point du cadran (viewBox 200, centre 100,100) à l'angle `deg` (0 = midi, sens horaire) et au rayon r. */
export function polar(deg: number, r: number): { x: number; y: number } {
  const a = ((deg - 90) * Math.PI) / 180;
  return { x: 100 + r * Math.cos(a), y: 100 + r * Math.sin(a) };
}

const f2 = (n: number) => String(Math.round(n * 100) / 100);

/** Secteur de couronne entre les angles a0 et a1 (degrés), rayons rIn..rOut. */
export function sectorPath(a0: number, a1: number, rIn: number, rOut: number): string {
  const span = Math.max(0, a1 - a0);
  const large = span > 180 ? 1 : 0;
  const p0 = polar(a0, rOut);
  const p1 = polar(a1, rOut);
  const q1 = polar(a1, rIn);
  const q0 = polar(a0, rIn);
  return (
    `M${f2(p0.x)} ${f2(p0.y)} A${rOut} ${rOut} 0 ${large} 1 ${f2(p1.x)} ${f2(p1.y)} ` +
    `L${f2(q1.x)} ${f2(q1.y)} A${rIn} ${rIn} 0 ${large} 0 ${f2(q0.x)} ${f2(q0.y)} Z`
  );
}

/** Places possibles de l'heure numérique dans le cadran (centre du texte), par ordre de préférence. */
export const DIGITAL_SPOTS = [
  // `tol` : écart angulaire minimal avec une aiguille (le texte est large : plus en haut et en bas).
  { id: 'bas', deg: 180, x: 100, y: 134, tol: 45 },
  { id: 'haut', deg: 0, x: 100, y: 66, tol: 45 },
  // Sur les côtés, un peu en retrait pour ne pas se coller au 3 ou au 9.
  { id: 'droite', deg: 90, x: 124, y: 100, tol: 25 },
  { id: 'gauche', deg: 270, x: 76, y: 100, tol: 25 },
] as const;
export type DigitalSpot = (typeof DIGITAL_SPOTS)[number];

/** Écart angulaire (0..180°) entre deux directions. */
export function angleGap(a: number, b: number): number {
  const d = Math.abs((((a - b) % 360) + 360) % 360);
  return Math.min(d, 360 - d);
}

/**
 * Où écrire l'heure numérique pour que les aiguilles ne passent pas dessus : en bas de préférence,
 * sinon la première place libre (assez loin des deux aiguilles), à défaut la plus dégagée.
 */
export function digitalSpot(hourDeg: number, minuteDeg: number): DigitalSpot {
  const margin = (s: DigitalSpot) => Math.min(angleGap(s.deg, hourDeg), angleGap(s.deg, minuteDeg)) - s.tol;
  let best: DigitalSpot = DIGITAL_SPOTS[0];
  for (const s of DIGITAL_SPOTS) {
    if (margin(s) >= 0) return s;
    if (margin(s) > margin(best)) best = s;
  }
  return best;
}

export interface RingPicto {
  /** Dessin à montrer. */
  id: PictoId;
  /** Centre du picto dans le cadran. */
  x: number;
  y: number;
  past: boolean;
}

/**
 * Pictos à poser sur l'anneau : un par secteur d'au moins 30 min (15°), au milieu du secteur.
 * Les deux morceaux (passé / à venir) d'une même activité sont regroupés pour le calcul de la durée,
 * le picto allant sur la partie à venir quand elle suffit.
 */
export function ringPictos(arcs: readonly DialArc[], r = 85, minDeg = 15): RingPicto[] {
  const out: RingPicto[] = [];
  for (const a of arcs) {
    if (a.past) continue;
    const span = a.a1 - a.a0;
    if (span < minDeg) continue;
    const p = polar((a.a0 + a.a1) / 2, r);
    out.push({ id: a.picto ?? a.activity, x: p.x, y: p.y, past: false });
  }
  return out;
}

// ─────────────────────────────── mise en page ───────────────────────────────

/** Rapport largeur / hauteur typique des plans de caméra (CUISINE_TABLE 3,0 × 2,2, NUIT 2,7 × 2,1…). */
export const SHOT_ASPECT = 1.35;

/** Aire du plus grand rectangle de rapport `aspect` qui tient dans r. */
export function inscribedArea(r: Rect, aspect: number): number {
  if (r.w <= 0 || r.h <= 0) return 0;
  const w = Math.min(r.w, r.h * aspect);
  return w * (w / aspect);
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/**
 * Zone de l'écran laissée libre par les widgets, pour cadrer la 3D (`camera.setViewOffset`).
 *
 * On énumère les rectangles vides délimités par les bords des widgets (élargis de `gap`) et on garde
 * celui où un plan de rapport `aspect` serait le plus grand. En paysage, c'est en général la zone à
 * droite de l'horloge et au-dessus de la bulle (le lapin y est bien plus grand que dans la bande
 * au-dessus de l'horloge) ; en portrait, toute la largeur entre le badge et la bande du bas.
 */
export function computeFreeRect(
  view: { w: number; h: number },
  widgets: { clock?: Rect | null; bubble?: Rect | null; badge?: Rect | null },
  opts: { gap?: number; aspect?: number } = {},
): Rect {
  const gap = opts.gap ?? 12;
  const aspect = opts.aspect ?? SHOT_ASPECT;
  const obstacles: Rect[] = [];
  for (const r of [widgets.clock, widgets.bubble, widgets.badge]) {
    if (r && r.w > 0 && r.h > 0) obstacles.push({ x: r.x - gap, y: r.y - gap, w: r.w + 2 * gap, h: r.h + 2 * gap });
  }
  const clampX = (v: number) => Math.min(view.w, Math.max(0, v));
  const clampY = (v: number) => Math.min(view.h, Math.max(0, v));
  const xs = [...new Set([0, view.w, ...obstacles.flatMap((o) => [clampX(o.x), clampX(o.x + o.w)])])].sort((a, b) => a - b);
  const ys = [...new Set([0, view.h, ...obstacles.flatMap((o) => [clampY(o.y), clampY(o.y + o.h)])])].sort((a, b) => a - b);

  let best: Rect = { x: 0, y: 0, w: view.w, h: view.h };
  let bestScore = -1;
  for (let i = 0; i < xs.length; i++) {
    for (let j = i + 1; j < xs.length; j++) {
      for (let k = 0; k < ys.length; k++) {
        for (let l = k + 1; l < ys.length; l++) {
          const x0 = xs[i] as number;
          const y0 = ys[k] as number;
          const r: Rect = { x: x0, y: y0, w: (xs[j] as number) - x0, h: (ys[l] as number) - y0 };
          if (obstacles.some((o) => overlaps(r, o))) continue;
          // À score égal (à 1 % près), on préfère la plus grande aire puis la plus centrée.
          const score = inscribedArea(r, aspect);
          if (score > bestScore * 1.01 || (score >= bestScore * 0.99 && r.w * r.h > best.w * best.h)) {
            best = r;
            bestScore = Math.max(score, bestScore);
          }
        }
      }
    }
  }
  if (bestScore < view.w * view.h * 0.05) {
    // Écran minuscule ou recouvert : on cadre quand même sur la moitié haute plutôt que sur rien.
    return { x: 0, y: 0, w: view.w, h: Math.max(1, Math.round(view.h * 0.6)) };
  }
  return { x: Math.round(best.x), y: Math.round(best.y), w: Math.round(best.w), h: Math.round(best.h) };
}

/**
 * Opacité du voile de nuit : réglage du parent (0 à 0,8), un peu plus léger à l'aube ;
 * nul le jour et pendant que le HUD est « rallumé » par un toucher.
 */
export function nightDimOpacity(night: boolean, awake: boolean, nightDim: number, skyNight: number): number {
  if (!night || awake) return 0;
  const k = 0.55 + 0.45 * Math.min(1, Math.max(0, skyNight));
  return Math.min(0.8, Math.max(0, nightDim)) * k;
}

/** Décalage anti-marquage : motif de 9 points dans ±4 px, un nouveau point toutes les 5 min. */
export function burnInOffset(now: Date): { x: number; y: number } {
  const PATTERN: [number, number][] = [
    [0, 0], [4, 0], [4, 4], [0, 4], [-4, 4], [-4, 0], [-4, -4], [0, -4], [4, -4],
  ];
  const step = Math.floor(now.getTime() / (5 * MIN));
  const p = PATTERN[((step % 9) + 9) % 9] as [number, number];
  return { x: p[0], y: p[1] };
}
