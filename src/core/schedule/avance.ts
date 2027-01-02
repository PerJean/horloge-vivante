import { parseLocal } from '../time/civil';
import { occKey, resolveAt } from './resolve';
import type { KV } from './storage';
import { STORAGE_PREFIX } from './storage';
import type { Avance, Planning, Resolved } from './types';

/**
 * PASSER À LA SUITE sans toucher au planning : on note à part que l'activité prévue à `vers` a commencé
 * à `de` (voir `timeline` dans resolve.ts). L'heure de fin ne bouge pas, la journée reprend donc d'elle-même.
 * Pendant une sortie, passer à la suite veut dire rentrer plus tôt : on retrouve l'activité de cette heure-là.
 */

const H = 3_600_000;
/** La nuit, on ne peut avancer le réveil que dans la dernière heure. */
export const REVEIL_AVANCE_MAX_MS = H;
/** Une avance terminée reste utile un moment (tenue, créneau précédent), puis s'oublie. */
const GARDE_MS = 36 * H;
const KEY = `${STORAGE_PREFIX}avances`;

export function peutAvancer(r: Resolved): boolean {
  return r.current.activity !== 'dormir' || r.remainingMs <= REVEIL_AVANCE_MAX_MS;
}

/** Passe à l'activité suivante : renvoie les nouvelles avances, ou null si ce n'est pas possible. */
export function avancer(planning: Planning, now: Date): Avance[] | null {
  const r = resolveAt(planning, now);
  if (!peutAvancer(r)) return null;
  const de = now.getTime();
  const vers = r.next.start.getTime();
  const gardees = (planning.avances ?? []).filter((x) => de - x.vers < GARDE_MS);
  const s = r.current.sortie;
  const suivante = r.next.sortie;
  // Une autre sortie commence juste après : on part pour celle-là, sans repasser par la maison.
  const enchaine = suivante && suivante !== s && parseLocal(suivante.de)?.getTime() === vers;
  const a: Avance = { de, vers, a: r.next.activity, jusqua: vers };
  if (s && !enchaine) {
    a.rentre = s.id;
    a.jusqua = resolveAt({ ...planning, avances: [...gardees, a] }, now).end.getTime();
  }
  const avances = [...gardees, a];
  // Rien ne changerait (planning abîmé) : on ne note rien.
  return occKey(resolveAt({ ...planning, avances }, now).current) === occKey(r.current) ? null : avances;
}

/** Peut-on encore revenir à l'activité prévue ? */
export function peutAnnuler(avances: readonly Avance[], now: Date): boolean {
  const t = now.getTime();
  return avances.some((x) => t < x.jusqua);
}

/**
 * Revient à l'activité prévue à cette heure, même après plusieurs avances de suite.
 * Un retour de sortie s'annule seul : annuler un goûter avancé ne renvoie pas Lapinou en voiture.
 */
export function annuler(avances: readonly Avance[], now: Date): Avance[] {
  const t = now.getTime();
  const actives = avances.filter((x) => t < x.jusqua);
  const derniere = actives[actives.length - 1];
  if (!derniere) return [...avances];
  return avances.filter((x) => (derniere.rentre ? x !== derniere : t >= x.jusqua || x.rentre));
}

export function loadAvances(kv: KV | null): Avance[] {
  try {
    const brut: unknown = JSON.parse(kv?.getItem(KEY) ?? '[]');
    return Array.isArray(brut) ? brut.filter(valide) : [];
  } catch {
    return [];
  }
}

export function saveAvances(kv: KV, avances: readonly Avance[]): void {
  if (avances.length) kv.setItem(KEY, JSON.stringify(avances));
  else kv.removeItem(KEY);
}

function valide(x: unknown): x is Avance {
  if (typeof x !== 'object' || x === null) return false;
  const o = x as Record<string, unknown>;
  return (
    Number.isFinite(o.de) && Number.isFinite(o.vers) && Number.isFinite(o.jusqua) && typeof o.a === 'string' &&
    (o.rentre === undefined || typeof o.rentre === 'string')
  );
}
