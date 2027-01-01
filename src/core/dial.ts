import { ficheOf, type PictoId } from './activities/sorties';
import type { ActivityId } from './activities/types';
import { slotsInWindow } from './schedule/resolve';
import type { Occurrence, Planning } from './schedule/types';

export interface DialArc {
  activity: ActivityId;
  color: string;
  /** Dessin à poser sur le secteur (absent : celui de l'activité). */
  picto?: PictoId;
  /** Angles en degrés, 0 = midi (12), sens horaire. */
  a0: number;
  a1: number;
  past: boolean;
  start: Date;
  end: Date;
}

const H = 3_600_000;

/** Angle (degrés) d'un instant sur un cadran de 12 h. */
export function angleOf(d: Date): number {
  return (((d.getHours() % 12) * 60 + d.getMinutes() + d.getSeconds() / 60) / 720) * 360;
}

/** Angles des aiguilles. */
export function handAngles(d: Date): { hour: number; minute: number } {
  return { hour: angleOf(d), minute: ((d.getMinutes() + d.getSeconds() / 60) / 60) * 360 };
}

/**
 * Secteurs du cadran sur la fenêtre [maintenant − 1 h, maintenant + 11 h].
 * Activités identiques consécutives fusionnées ; la partie passée est marquée `past`.
 */
export function dialArcs(planning: Planning, now: Date): DialArc[] {
  const from = new Date(now.getTime() - 1 * H);
  const to = new Date(now.getTime() + 11 * H);
  const slots = slotsInWindow(planning, from, to);
  // Découpe à « maintenant » pour distinguer passé et futur.
  const pieces: { activity: ActivityId; occ: Occurrence; start: Date; end: Date; past: boolean }[] = [];
  for (const s of slots) {
    const n = now.getTime();
    if (s.start.getTime() < n && s.end.getTime() > n) {
      pieces.push({ activity: s.activity, occ: s.occ, start: s.start, end: now, past: true });
      pieces.push({ activity: s.activity, occ: s.occ, start: now, end: s.end, past: false });
    } else {
      pieces.push({ activity: s.activity, occ: s.occ, start: s.start, end: s.end, past: s.end.getTime() <= n });
    }
  }
  const merged: typeof pieces = [];
  for (const p of pieces) {
    const last = merged[merged.length - 1];
    if (last && last.activity === p.activity && last.occ.sortie?.id === p.occ.sortie?.id && last.past === p.past && last.end.getTime() === p.start.getTime()) {
      last.end = p.end;
    } else merged.push({ ...p });
  }
  const arcs: DialArc[] = [];
  let swept = 0;
  for (const m of merged) {
    const span = ((m.end.getTime() - m.start.getTime()) / (12 * H)) * 360;
    const room = 358 - swept;
    if (room <= 0) break;
    const a0 = angleOf(m.start);
    const s = Math.min(span, room);
    const f = ficheOf(m.occ);
    arcs.push({ activity: m.activity, color: f.couleur, picto: f.picto, a0, a1: a0 + s, past: m.past, start: m.start, end: m.end });
    swept += s;
  }
  return arcs;
}
