import { activity } from '../activities/registry';
import type { ActivityId, OutfitId } from '../activities/types';
import { addDays, atTime, minutesOf, startOfDay, ymd } from '../time/civil';
import { defaultPlanning } from './defaults';
import type { DayKey, Occurrence, Planning, Resolved, Template } from './types';
import { DAY_KEYS } from './types';

export function dayKeyOf(d: Date): DayKey {
  return DAY_KEYS[d.getDay()] as DayKey;
}

const FALLBACK = defaultPlanning();

/** Identifiant du modèle de journée qui s'applique à ce jour (exceptions d'abord). */
export function templateIdFor(planning: Planning, day: Date): string {
  const key = ymd(day);
  for (const ex of planning.exceptions) {
    if (ex.from <= key && key <= ex.to && planning.templates[ex.template]) return ex.template;
  }
  return planning.week[dayKeyOf(day)];
}

function templateFor(planning: Planning, day: Date): { id: string; tpl: Template } {
  const id = templateIdFor(planning, day);
  const tpl = planning.templates[id];
  if (tpl && tpl.slots.length > 0) return { id, tpl };
  // Planning abîmé : on retombe sur le modèle par défaut du même jour.
  const fid = FALLBACK.week[dayKeyOf(day)];
  return { id: fid, tpl: FALLBACK.templates[fid] as Template };
}

/** Créneaux datés d'un jour, triés et strictement croissants (les créneaux vides sont retirés). */
export function occurrencesOfDay(planning: Planning, dayIn: Date): Occurrence[] {
  const day = startOfDay(dayIn);
  const { id, tpl } = templateFor(planning, day);
  const sorted = tpl.slots
    .map((slot, index) => ({ slot, index }))
    .sort((a, b) => minutesOf(a.slot.t) - minutesOf(b.slot.t));
  const out: Occurrence[] = [];
  for (const { slot, index } of sorted) {
    const start = atTime(day, slot.t);
    const prev = out[out.length - 1];
    // Jour de passage à l'heure d'été : 02:30 devient 03:30 et peut doubler 03:00. On garde l'ordre.
    if (prev && start.getTime() <= prev.start.getTime()) continue;
    out.push({ activity: slot.a, start, slot, template: id, day, index });
  }
  return out;
}

/** Créneaux de la veille, du jour et du lendemain : suffisant pour encadrer n'importe quel instant. */
function around(planning: Planning, now: Date): Occurrence[] {
  const today = startOfDay(now);
  return [
    ...occurrencesOfDay(planning, addDays(today, -1)),
    ...occurrencesOfDay(planning, today),
    ...occurrencesOfDay(planning, addDays(today, 1)),
  ];
}

/** Ce qui se passe à l'instant `now`. */
export function resolveAt(planning: Planning, now: Date): Resolved {
  const occ = around(planning, now);
  const t = now.getTime();
  let i = -1;
  for (let k = 0; k < occ.length; k++) {
    if ((occ[k] as Occurrence).start.getTime() <= t) i = k;
    else break;
  }
  // i ≥ 0 toujours (la veille a au moins un créneau) ; i < length - 1 toujours (le lendemain aussi).
  const current = occ[Math.max(0, i)] as Occurrence;
  const next = occ[Math.max(0, i) + 1] as Occurrence;
  const start = current.start.getTime();
  const end = next.start.getTime();
  const span = Math.max(1, end - start);
  const progress = Math.min(0.999999, Math.max(0, (t - start) / span));
  return { current, next, end: next.start, progress, remainingMs: Math.max(0, end - t) };
}

/** Créneaux (bornés) qui recouvrent [from, to[ : pour le cadran de l'horloge. */
export function slotsInWindow(
  planning: Planning,
  from: Date,
  to: Date,
): { activity: ActivityId; start: Date; end: Date; occ: Occurrence }[] {
  const days = [addDays(startOfDay(from), -1), startOfDay(from), addDays(startOfDay(from), 1), addDays(startOfDay(from), 2)];
  const occ = days.flatMap((d) => occurrencesOfDay(planning, d));
  const res: { activity: ActivityId; start: Date; end: Date; occ: Occurrence }[] = [];
  for (let k = 0; k < occ.length - 1; k++) {
    const o = occ[k] as Occurrence;
    const n = occ[k + 1] as Occurrence;
    const s = Math.max(o.start.getTime(), from.getTime());
    const e = Math.min(n.start.getTime(), to.getTime());
    if (e > s) res.push({ activity: o.activity, start: new Date(s), end: new Date(e), occ: o });
  }
  return res;
}

/**
 * Tenue du lapin à l'instant `now` : la dernière tenue fixée par un créneau (ou son activité).
 * Le bain fait exception : il ne déshabille que pendant son propre créneau.
 */
export function outfitAt(planning: Planning, now: Date): OutfitId {
  const occ = around(planning, now).filter((o) => o.start.getTime() <= now.getTime());
  for (let k = occ.length - 1; k >= 0; k--) {
    const o = occ[k] as Occurrence;
    if (o.slot.tenue) return o.slot.tenue;
    const t = activity(o.activity).tenue;
    if (t === 'bain' && k < occ.length - 1) continue;
    if (t !== 'keep') return t;
  }
  return 'pyjama';
}

/** Annonce vocale prévue pour ce créneau ? */
export function shouldAnnounce(o: Occurrence): boolean {
  return o.slot.annonce ?? activity(o.activity).annonce;
}

/** Rappel 5 min avant prévu pour ce créneau ? (seulement si le créneau précédent dure au moins 30 min) */
export function shouldRemind(o: Occurrence): boolean {
  if (o.slot.rappel === false) return false;
  if (!shouldAnnounce(o)) return false;
  return Boolean(activity(o.activity).rappel);
}
