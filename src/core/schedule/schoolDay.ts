import { activity } from '../activities/registry';
import { atTime } from '../time/civil';
import type { Resolved } from './types';

export type SchoolPhase = 'arrivee' | 'classe' | 'recre' | 'sortie' | 'cantine';

const MIN = 60_000;
const RECRES: [string, string][] = [
  ['10:00', '10:20'],
  ['15:00', '15:15'],
];

/**
 * Sous-phase de la journée d'école, calculée dans les bornes du créneau.
 * `prevZone` = zone de l'activité précédente (pour savoir si on « arrive »).
 */
export function schoolPhase(r: Resolved, now: Date, prevZone: string | null): SchoolPhase | null {
  const a = r.current.activity;
  const zone = activity(a).zone;
  if (zone !== 'ecole') return null;
  const t = now.getTime();
  const start = r.current.start.getTime();
  const end = r.end.getTime();
  const nextZone = activity(r.next.activity).zone;
  if (a === 'cantine') {
    // Récré dans la cour pendant les 40 dernières minutes (si le créneau est assez long).
    if (end - start >= 60 * MIN && end - t <= 40 * MIN) return 'recre';
    return 'cantine';
  }
  if (prevZone !== 'ecole' && t - start < 15 * MIN && end - start > 30 * MIN) return 'arrivee';
  if (nextZone !== 'ecole' && end - t <= 15 * MIN && end - start > 30 * MIN) return 'sortie';
  for (const [a0, a1] of RECRES) {
    const s = atTime(r.current.start, a0).getTime();
    const e = atTime(r.current.start, a1).getTime();
    if (t >= Math.max(s, start) && t < Math.min(e, end)) return 'recre';
  }
  return 'classe';
}
