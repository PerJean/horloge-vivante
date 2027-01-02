import { activity } from '../activities/registry';
import { ficheOf } from '../activities/sorties';
import type { ActivityId, OutfitId } from '../activities/types';
import { addDays, atTime, formatHHMM, minutesOf, parseLocal, startOfDay, ymd } from '../time/civil';
import { defaultPlanning } from './defaults';
import type { DayKey, Occurrence, Planning, Resolved, Slot, Sortie, Template } from './types';
import { DAY_KEYS } from './types';

export function dayKeyOf(d: Date): DayKey {
  return DAY_KEYS[d.getDay()] as DayKey;
}

const FALLBACK = defaultPlanning();

/** Identité d'un créneau daté : change quand une autre activité commence. */
export function occKey(o: Occurrence): string {
  return `${o.start.getTime()}|${o.activity}${o.sortie ? `|${o.sortie.id}` : ''}`;
}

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

interface Bornes {
  s: Sortie;
  de: number;
  a: number;
}

function sortiesValides(planning: Planning): Bornes[] {
  const out: Bornes[] = [];
  for (const s of planning.sorties ?? []) {
    const de = parseLocal(s.de);
    let a = parseLocal(s.a);
    // Rentré plus tôt. Si la sortie a été déplacée depuis, ce retour ne la concerne plus.
    for (const x of planning.avances ?? []) if (a && x.rentre === s.id && x.vers === a.getTime()) a = new Date(x.de);
    if (de && a && a.getTime() > de.getTime()) out.push({ s, de: de.getTime(), a: a.getTime() });
  }
  return out.sort((x, y) => x.de - y.de || y.a - x.a);
}

/** Fait commencer plus tôt les activités avancées par un appui long. Leur fin ne bouge pas. */
export function avecAvances(planning: Planning, occ: Occurrence[]): Occurrence[] {
  const avances = planning.avances?.filter((x) => !x.rentre);
  if (!avances?.length) return occ;
  const out: Occurrence[] = [];
  for (const o of occ) {
    const x = avances.find((v) => v.vers === o.start.getTime() && v.a === o.activity);
    if (!x) {
      out.push(o);
      continue;
    }
    // Un créneau ajouté entre-temps au milieu de l'avance disparaît : l'ordre reste croissant.
    while (out.length && (out[out.length - 1] as Occurrence).start.getTime() >= x.de) out.pop();
    out.push({ ...o, start: new Date(x.de) });
  }
  return out;
}

/**
 * Créneaux datés de `from` à `to` (jours inclus), sorties comprises. Une sortie remplace ce qui tombe
 * pendant elle ; au retour, le créneau en cours à la maison reprend, sans annonce. Une sortie posée
 * à l'intérieur d'une autre (un anniversaire pendant les vacances) passe devant.
 * Si une sortie dépasse `to`, la liste continue jusqu'au lendemain de son retour.
 * Les activités avancées par un appui long commencent à l'heure de l'appui.
 */
export function timeline(planning: Planning, from: Date, to: Date): Occurrence[] {
  return avecAvances(planning, timelinePrevue(planning, from, to));
}

function timelinePrevue(planning: Planning, from: Date, to: Date): Occurrence[] {
  const days: Date[] = [];
  for (let d = startOfDay(from); d.getTime() <= to.getTime(); d = addDays(d, 1)) days.push(d);
  const toutes = sortiesValides(planning);
  const brut = (): Occurrence[] => days.flatMap((d) => occurrencesOfDay(planning, d));
  if (toutes.length === 0) return brut();

  const debut = startOfDay(from).getTime();
  let fin = addDays(startOfDay(to), 1).getTime();
  const sorties: Bornes[] = [];
  for (const b of toutes) {
    if (b.a <= debut || b.de >= fin) continue;
    sorties.push(b);
    if (b.a < fin) continue;
    // Les jours entièrement couverts sont inutiles : il ne faut que ceux qui entourent le retour.
    const retour = startOfDay(new Date(b.a));
    for (const n of [-1, 0, 1]) {
      const d = addDays(retour, n);
      if (!days.some((x) => x.getTime() === d.getTime())) days.push(d);
    }
    fin = addDays(retour, 2).getTime();
  }
  days.sort((x, y) => x.getTime() - y.getTime());
  const occ = brut();
  if (sorties.length === 0) return occ;

  // Parmi les sorties en cours, la dernière commencée (à départ égal, la plus courte) : tri de sortiesValides.
  const enCours = (t: number): Bornes | null => {
    for (let i = sorties.length - 1; i >= 0; i--) {
      const b = sorties[i] as Bornes;
      if (b.de <= t && t < b.a) return b;
    }
    return null;
  };
  const instants = [...new Set([...occ.map((o) => o.start.getTime()), ...sorties.flatMap((b) => [b.de, b.a])])].sort((x, y) => x - y);
  const out: Occurrence[] = [];
  let k = -1;
  for (const t of instants) {
    while (k + 1 < occ.length && (occ[k + 1] as Occurrence).start.getTime() <= t) k++;
    const last = out[out.length - 1];
    const b = enCours(t);
    if (b) {
      if (last?.sortie === b.s) continue;
      const start = new Date(t);
      const slot: Slot = { t: formatHHMM(start), a: 'sortie' };
      // Reprise des vacances après une sortie posée au milieu : il ne repart pas de la maison.
      if (t !== b.de) slot.annonce = false;
      out.push({ activity: 'sortie', start, slot, template: '', day: startOfDay(start), index: -1, sortie: b.s });
      continue;
    }
    const o = occ[k];
    if (!o) continue;
    if (o.start.getTime() === t) out.push(o);
    else if (last?.sortie) out.push({ ...o, start: new Date(t), slot: { ...o.slot, annonce: false } });
  }
  return out;
}

/** Créneaux de la veille, du jour et du lendemain : suffisant pour encadrer n'importe quel instant. */
function around(planning: Planning, now: Date): Occurrence[] {
  const today = startOfDay(now);
  return timeline(planning, addDays(today, -1), addDays(today, 1));
}

/** Est-ce l'heure de dormir, d'après le modèle de journée (sans tenir compte des sorties) ? */
function heureDeDormir(planning: Planning, now: Date): boolean {
  const today = startOfDay(now);
  const t = now.getTime();
  let a: ActivityId | null = null;
  for (const o of [...occurrencesOfDay(planning, addDays(today, -1)), ...occurrencesOfDay(planning, today)]) {
    if (o.start.getTime() <= t) a = o.activity;
  }
  return a === 'dormir';
}

/** Créneau précédent, sorties comprises. */
export function previousOccurrence(planning: Planning, occ: Occurrence): Occurrence | null {
  const t = occ.start.getTime();
  let prev: Occurrence | null = null;
  for (const o of around(planning, occ.start)) {
    if (o.start.getTime() >= t) break;
    prev = o;
  }
  return prev;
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
  const r: Resolved = { current, next, end: next.start, progress, remainingMs: Math.max(0, end - t) };
  if (current.sortie) r.nuit = heureDeDormir(planning, now);
  return r;
}

/** Créneaux (bornés) qui recouvrent [from, to[ : pour le cadran de l'horloge. */
export function slotsInWindow(
  planning: Planning,
  from: Date,
  to: Date,
): { activity: ActivityId; start: Date; end: Date; occ: Occurrence }[] {
  const occ = timeline(planning, addDays(startOfDay(from), -1), addDays(startOfDay(from), 2));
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
  // On ne sort pas en pyjama : pour une sortie, et jusqu'au prochain changement, la tenue de jour.
  let sorti = false;
  for (let k = occ.length - 1; k >= 0; k--) {
    const o = occ[k] as Occurrence;
    if (o.sortie) {
      sorti = true;
      continue;
    }
    if (sorti) {
      const t = o.slot.tenue ?? activity(o.activity).tenue;
      if (t === 'keep' || t === 'bain') continue;
      return t === 'dimanche' ? t : 'jour';
    }
    if (o.slot.tenue) return o.slot.tenue;
    const t = activity(o.activity).tenue;
    if (t === 'bain' && k < occ.length - 1) continue;
    if (t !== 'keep') return t;
  }
  return sorti ? 'jour' : 'pyjama';
}

/**
 * Durée minimale du créneau en cours pour rappeler le suivant 5 min avant. Une sortie se prépare
 * (chaussures, manteau) : on la rappelle aussi après un créneau court.
 */
export function rappelSlotMin(next: Occurrence): number {
  return (next.sortie ? 10 : 30) * 60_000;
}

/** Annonce vocale prévue pour ce créneau ? */
export function shouldAnnounce(o: Occurrence): boolean {
  return o.slot.annonce ?? ficheOf(o).annonce;
}

/** Rappel 5 min avant prévu pour ce créneau ? (seulement si le créneau précédent dure au moins 30 min) */
export function shouldRemind(o: Occurrence): boolean {
  if (o.slot.rappel === false) return false;
  if (!shouldAnnounce(o)) return false;
  return Boolean(ficheOf(o).rappel);
}
