/**
 * Édition du planning : fonctions PURES (aucun DOM), testées sous Node.
 * Chaque fonction prend un Planning et en rend un nouveau, sans jamais muter l'entrée.
 * Les créneaux d'un modèle sont toujours rendus triés par heure : l'indice affiché = l'indice stocké.
 */
import { activity } from '../../core/activities/registry';
import type { ActivityId } from '../../core/activities/types';
import { defaultPlanning } from '../../core/schedule/defaults';
import { templateIdFor } from '../../core/schedule/resolve';
import type { DateException, DayKey, Planning, Slot, Sortie, Template } from '../../core/schedule/types';
import { parseSorties, SORTIES_MAX, validateTemplate, type Issue } from '../../core/schedule/validate';
import { addDays, minutesOf, parseHHMM, parseLocal, ymd } from '../../core/time/civil';

export type { Issue };

/** Jours dans l'ordre d'affichage (lundi d'abord). */
export const WEEK_ORDER: readonly DayKey[] = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'];

export const DAY_LABELS: Record<DayKey, string> = {
  lun: 'Lundi',
  mar: 'Mardi',
  mer: 'Mercredi',
  jeu: 'Jeudi',
  ven: 'Vendredi',
  sam: 'Samedi',
  dim: 'Dimanche',
};

export const DAY_SHORT: Record<DayKey, string> = {
  lun: 'lun.',
  mar: 'mar.',
  mer: 'mer.',
  jeu: 'jeu.',
  ven: 'ven.',
  sam: 'sam.',
  dim: 'dim.',
};

export const MAX_SLOTS = 30;
export const NO_SCHOOL_LABEL = 'Pas d’école';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// ---------------------------------------------------------------------------
// Heures

/** Minutes depuis minuit → « HH:MM » (modulo 24 h). */
export function hhmm(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** Arrondit une heure au pas de 5 minutes le plus proche (sans dépasser 23:55). */
export function roundTo5(t: string): string {
  return hhmm(Math.min(1435, Math.round(minutesOf(t) / 5) * 5));
}

/** « 25 min », « 1 h », « 1 h 30 ». */
export function formatDuration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r === 0 ? `${h} h` : `${h} h ${String(r).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------
// Copies (jamais de mutation : on recopie le chemin modifié)

function cloneSlot(s: Slot): Slot {
  return { ...s };
}

function cloneTemplate(t: Template): Template {
  return { label: t.label, slots: t.slots.map(cloneSlot) };
}

/** Copie profonde d'un planning (sans partage de tableaux entre modèles). */
export function clonePlanning(p: Planning): Planning {
  const templates: Record<string, Template> = {};
  for (const [id, t] of Object.entries(p.templates)) templates[id] = cloneTemplate(t);
  return {
    week: { ...p.week },
    templates,
    exceptions: p.exceptions.map((e) => ({ ...e })),
    ...(p.sorties?.length ? { sorties: p.sorties.map((s) => ({ ...s })) } : {}),
  };
}

/** Tri stable par heure. */
export function sortSlots(slots: readonly Slot[]): Slot[] {
  return slots
    .map((s, i) => ({ s, i }))
    .sort((a, b) => minutesOf(a.s.t) - minutesOf(b.s.t) || a.i - b.i)
    .map((x) => x.s);
}

/** Planning avec tous les modèles triés (à appliquer au brouillon à l'ouverture). */
export function normalizePlanning(p: Planning): Planning {
  const c = clonePlanning(p);
  for (const id of Object.keys(c.templates)) {
    const t = c.templates[id] as Template;
    c.templates[id] = { label: t.label, slots: sortSlots(t.slots) };
  }
  return c;
}

function withTemplate(p: Planning, id: string, fn: (t: Template) => Template): Planning {
  const t = p.templates[id];
  if (!t) return p;
  const next = fn(t);
  return { ...p, templates: { ...p.templates, [id]: { label: next.label, slots: sortSlots(next.slots) } } };
}

function withSlot(p: Planning, id: string, index: number, fn: (s: Slot) => Slot): Planning {
  const t = p.templates[id];
  if (!t || index < 0 || index >= t.slots.length) return p;
  return withTemplate(p, id, (tpl) => ({
    label: tpl.label,
    slots: tpl.slots.map((s, i) => (i === index ? fn({ ...s }) : s)),
  }));
}

/** Égalité de contenu (pour savoir si le brouillon diffère de l'enregistré). */
export function samePlanning(a: Planning, b: Planning): boolean {
  return JSON.stringify(normalizePlanning(a)) === JSON.stringify(normalizePlanning(b));
}

// ---------------------------------------------------------------------------
// Créneaux

/** Annonce effective d'un créneau (défaut : celui de l'activité). */
export function slotAnnounces(s: Slot): boolean {
  return s.annonce ?? activity(s.a).annonce;
}

/** L'activité a-t-elle une phrase de rappel ? */
export function activityHasReminder(a: ActivityId): boolean {
  return Boolean(activity(a).rappel);
}

/** Rappel effectif (même règle que shouldRemind, hors durée du créneau). */
export function slotReminds(s: Slot): boolean {
  return s.rappel !== false && slotAnnounces(s) && activityHasReminder(s.a);
}

/** Change l'heure d'un créneau (« déplacer ») : la liste se retrie. */
export function setSlotTime(p: Planning, id: string, index: number, t: string): Planning {
  if (!parseHHMM(t)) return p;
  return withSlot(p, id, index, (s) => ({ ...s, t }));
}

/** Change l'activité : la tenue, la variante et les interrupteurs reviennent aux valeurs de l'activité. */
export function setSlotActivity(p: Planning, id: string, index: number, a: ActivityId): Planning {
  return withSlot(p, id, index, (s) => (s.a === a ? s : { t: s.t, a }));
}

/** Interrupteur annonce ou rappel. On ne garde la valeur explicite que si elle diffère du défaut. */
export function setSlotFlag(p: Planning, id: string, index: number, flag: 'annonce' | 'rappel', on: boolean): Planning {
  return withSlot(p, id, index, (s) => {
    const out: Slot = { ...s };
    if (flag === 'annonce') {
      if (on === activity(s.a).annonce) delete out.annonce;
      else out.annonce = on;
    } else {
      if (on) delete out.rappel;
      else out.rappel = false;
    }
    return out;
  });
}

/**
 * Heure libre proposée pour une nouvelle activité : le milieu du plus grand trou de la journée
 * (entre le premier et le dernier créneau), arrondi à 5 min. Modèle vide : 08:00.
 */
export function suggestTime(tpl: Template): string {
  const times = [...new Set(tpl.slots.map((s) => minutesOf(s.t)))].sort((a, b) => a - b);
  const taken = new Set(times);
  if (times.length === 0) return '08:00';
  let best = -1;
  let bestGap = 0;
  for (let i = 1; i < times.length; i++) {
    const gap = (times[i] as number) - (times[i - 1] as number);
    if (gap > bestGap) {
      bestGap = gap;
      best = i - 1;
    }
  }
  if (best >= 0 && bestGap >= 10) {
    const start = times[best] as number;
    let m = start + Math.max(5, Math.round(bestGap / 2 / 5) * 5);
    if (m >= start + bestGap) m = start + 5;
    if (!taken.has(m)) return hhmm(m);
  }
  // Pas de trou : 30 min après la dernière, sinon la première heure libre.
  const last = times[times.length - 1] as number;
  for (let m = last + 30; m < 1440; m += 5) if (!taken.has(m)) return hhmm(m);
  for (let m = 0; m < 1440; m += 5) if (!taken.has(m)) return hhmm(m);
  return '08:00';
}

/** Ajoute un créneau (heure proposée par suggestTime si absente). */
export function addSlot(p: Planning, id: string, slot?: Partial<Slot>): Planning {
  const t = p.templates[id];
  if (!t) return p;
  const time = slot?.t && parseHHMM(slot.t) ? slot.t : suggestTime(t);
  const s: Slot = { ...slot, t: time, a: slot?.a ?? 'jouer' };
  return withTemplate(p, id, (tpl) => ({ label: tpl.label, slots: [...tpl.slots, s] }));
}

/** Indice (après tri) du créneau à l'heure t, ou -1. */
export function slotIndexAt(p: Planning, id: string, t: string): number {
  return p.templates[id]?.slots.findIndex((s) => s.t === t) ?? -1;
}

export function removeSlot(p: Planning, id: string, index: number): Planning {
  const t = p.templates[id];
  if (!t || index < 0 || index >= t.slots.length) return p;
  return withTemplate(p, id, (tpl) => ({ label: tpl.label, slots: tpl.slots.filter((_, i) => i !== index) }));
}

/**
 * Durée de chaque créneau (en minutes, dans l'ordre trié) : jusqu'au suivant,
 * et pour le dernier jusqu'au premier du lendemain (en supposant le même modèle).
 */
export function slotDurations(tpl: Template): number[] {
  const mins = sortSlots(tpl.slots).map((s) => minutesOf(s.t));
  return mins.map((m, i) => {
    const next = mins[i + 1];
    if (next !== undefined) return next - m;
    return (mins[0] as number) + 1440 - m;
  });
}

// ---------------------------------------------------------------------------
// Modèles de journée

/** Identifiant lisible et unique tiré d'un libellé (« Jour de piscine » → « jour-de-piscine »). */
export function newTemplateId(p: Planning, label: string): string {
  const base =
    label
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 24) || 'modele';
  if (!p.templates[base]) return base;
  for (let n = 2; ; n++) {
    const id = `${base}-${n}`;
    if (!p.templates[id]) return id;
  }
}

/** Crée un modèle `id` (copie indépendante de `fromId` si donné, sinon une journée minimale). */
export function createTemplate(p: Planning, id: string, label: string, fromId?: string): Planning {
  if (p.templates[id]) return p;
  const src = fromId ? p.templates[fromId] : undefined;
  const slots = src
    ? src.slots.map(cloneSlot)
    : [
        { t: '07:30', a: 'reveil' as const },
        { t: '20:30', a: 'dormir' as const },
      ];
  return { ...p, templates: { ...p.templates, [id]: { label: label.trim() || id, slots: sortSlots(slots) } } };
}

export function renameTemplate(p: Planning, id: string, label: string): Planning {
  const t = p.templates[id];
  if (!t) return p;
  return { ...p, templates: { ...p.templates, [id]: { label: label.slice(0, 40), slots: t.slots } } };
}

/** Remplace les créneaux de `toId` par une copie indépendante de ceux de `fromId` (le libellé reste). */
export function copyTemplate(p: Planning, fromId: string, toId: string): Planning {
  const from = p.templates[fromId];
  const to = p.templates[toId];
  if (!from || !to || fromId === toId) return p;
  return { ...p, templates: { ...p.templates, [toId]: { label: to.label, slots: sortSlots(from.slots.map(cloneSlot)) } } };
}

/** Où un modèle est-il utilisé ? */
export function templateUsage(p: Planning, id: string): { days: DayKey[]; exceptions: number } {
  return {
    days: WEEK_ORDER.filter((d) => p.week[d] === id),
    exceptions: p.exceptions.filter((e) => e.template === id).length,
  };
}

/** Supprime un modèle inutilisé (sinon le planning est rendu tel quel). */
export function deleteTemplate(p: Planning, id: string): Planning {
  if (!p.templates[id]) return p;
  const u = templateUsage(p, id);
  if (u.days.length > 0 || u.exceptions > 0) return p;
  const templates = { ...p.templates };
  delete templates[id];
  return { ...p, templates };
}

/** Le modèle existe-t-il dans le planning d'origine ? */
export function hasDefaultTemplate(id: string): boolean {
  return Boolean(defaultPlanning().templates[id]);
}

/** Remet les créneaux d'origine d'un modèle par défaut (« Rétablir »). */
export function restoreDefaultTemplate(p: Planning, id: string): Planning {
  const d = defaultPlanning().templates[id];
  const cur = p.templates[id];
  if (!d) return p;
  return {
    ...p,
    templates: { ...p.templates, [id]: { label: cur?.label ?? d.label, slots: sortSlots(d.slots.map(cloneSlot)) } },
  };
}

// ---------------------------------------------------------------------------
// Semaine

export function assignDay(p: Planning, day: DayKey, id: string): Planning {
  if (!p.templates[id] || p.week[day] === id) return p;
  return { ...p, week: { ...p.week, [day]: id } };
}

// ---------------------------------------------------------------------------
// Exceptions (vacances, jours sans école)

/** Ajoute une exception (en tête : la plus récente l'emporte en cas de chevauchement). */
export function addException(p: Planning, ex: DateException): Planning {
  if (!DATE_RE.test(ex.from) || !DATE_RE.test(ex.to) || !p.templates[ex.template]) return p;
  const [from, to] = ex.from <= ex.to ? [ex.from, ex.to] : [ex.to, ex.from];
  const label = ex.label?.trim();
  const clean: DateException = { from, to, template: ex.template, ...(label ? { label } : {}) };
  return { ...p, exceptions: [clean, ...p.exceptions.map((e) => ({ ...e }))] };
}

export function removeException(p: Planning, index: number): Planning {
  if (index < 0 || index >= p.exceptions.length) return p;
  return { ...p, exceptions: p.exceptions.filter((_, i) => i !== index) };
}

/** Retire les exceptions entièrement passées (fin avant aujourd'hui). */
export function removePastExceptions(p: Planning, today: Date): Planning {
  const key = ymd(today);
  const kept = p.exceptions.filter((e) => e.to >= key);
  return kept.length === p.exceptions.length ? p : { ...p, exceptions: kept };
}

// ---------------------------------------------------------------------------
// Sorties (courses, docteur, vacances…)

/** Ce qui empêche d'ajouter cette sortie, ou null. */
export function sortieError(de: string, a: string, now: Date): string | null {
  const d = parseLocal(de);
  const r = parseLocal(a);
  if (!d || !r) return 'Choisissez les dates et les heures.';
  if (r.getTime() <= d.getTime()) return 'Le retour doit être après le départ.';
  if (r.getTime() <= now.getTime()) return 'Cette sortie est déjà passée.';
  return null;
}

/** Ajoute une sortie, rangée par date. Celles finies depuis plus d'un mois sont oubliées au passage. */
export function addSortie(p: Planning, s: Omit<Sortie, 'id'>, now: Date): Planning {
  const all = p.sorties ?? [];
  let n = 1;
  while (all.some((x) => x.id === `s${n}`)) n++;
  const clean = parseSorties([{ ...s, id: `s${n}` }])[0];
  if (!clean) return p;
  const limite = `${ymd(addDays(now, -31))}T00:00`;
  const sorties = [...all.filter((x) => x.a >= limite), clean].sort((x, y) => x.de.localeCompare(y.de)).slice(-SORTIES_MAX);
  return { ...p, sorties };
}

export function removeSortie(p: Planning, id: string): Planning {
  return { ...p, sorties: (p.sorties ?? []).filter((s) => s.id !== id) };
}

/** Le modèle contient-il un créneau « école » ? */
export function templateHasSchool(t: Template | undefined): boolean {
  return Boolean(t?.slots.some((s) => s.a === 'ecole'));
}

/** Modèle qui s'applique à ce jour (exceptions d'abord, même règle que resolve.templateIdFor). */
export function templateIdOn(p: Planning, day: Date): string {
  return templateIdFor(p, day);
}

/** Ce jour-là, les enfants vont-ils à l'école (d'après le planning, exceptions comprises) ? */
export function isSchoolDay(p: Planning, day: Date): boolean {
  return templateHasSchool(p.templates[templateIdFor(p, day)]);
}

/** Modèle à utiliser pour « Aujourd'hui pas d'école » : Vacances, sinon Mercredi/samedi, sinon un modèle sans école. */
export function noSchoolTemplate(p: Planning): string | null {
  const ok = (id: string): boolean => Boolean(p.templates[id]) && !templateHasSchool(p.templates[id]);
  for (const id of ['vacances', 'maison']) if (ok(id)) return id;
  return Object.keys(p.templates).find(ok) ?? null;
}

/** Exception « pas d'école » d'aujourd'hui, si elle existe (indice dans p.exceptions), sinon -1. */
export function noSchoolIndex(p: Planning, today: Date): number {
  const key = ymd(today);
  return p.exceptions.findIndex((e) => e.from === key && e.to === key && e.label === NO_SCHOOL_LABEL);
}

/** « Aujourd'hui pas d'école » : exception d'un jour (date locale YYYY-MM-DD), prioritaire. */
export function noSchoolToday(p: Planning, today: Date, templateId?: string): Planning {
  const tpl = templateId && p.templates[templateId] ? templateId : noSchoolTemplate(p);
  if (!tpl) return p;
  const key = ymd(today);
  const existing = noSchoolIndex(p, today);
  const base = existing >= 0 ? removeException(p, existing) : p;
  return addException(base, { from: key, to: key, template: tpl, label: NO_SCHOOL_LABEL });
}

/** Les deux plages se recouvrent-elles ? */
export function overlaps(a: DateException, b: DateException): boolean {
  return a.from <= b.to && b.from <= a.to;
}

// ---------------------------------------------------------------------------
// Validation globale

export interface PlanningIssues {
  /** Problèmes de chaque modèle (validateTemplate). */
  templates: Record<string, Issue[]>;
  /** Semaine et exceptions. */
  general: Issue[];
  errorCount: number;
  warningCount: number;
}

export function validatePlanning(p: Planning): PlanningIssues {
  const templates: Record<string, Issue[]> = {};
  for (const [id, tpl] of Object.entries(p.templates)) templates[id] = validateTemplate(id, tpl);
  const general: Issue[] = [];
  for (const d of WEEK_ORDER) {
    if (!p.templates[p.week[d]]) general.push({ level: 'erreur', message: `${DAY_LABELS[d]} : choisissez un modèle de journée.` });
  }
  p.exceptions.forEach((e, i) => {
    const name = e.label ? `«\u00a0${e.label}\u00a0»` : `L’exception du ${e.from}`;
    if (!DATE_RE.test(e.from) || !DATE_RE.test(e.to)) general.push({ level: 'erreur', message: `${name} : date illisible.` });
    else if (e.from > e.to) general.push({ level: 'erreur', message: `${name} : la date de fin est avant la date de début.` });
    if (!p.templates[e.template]) general.push({ level: 'erreur', message: `${name} : modèle de journée introuvable.` });
    for (let j = 0; j < i; j++) {
      const o = p.exceptions[j] as DateException;
      if (overlaps(e, o)) {
        general.push({
          level: 'attention',
          message: `${name} chevauche ${o.label ? `«\u00a0${o.label}\u00a0»` : 'une autre exception'} : la plus récente l’emporte.`,
        });
        break;
      }
    }
  });
  const all = [...Object.values(templates).flat(), ...general];
  return {
    templates,
    general,
    errorCount: all.filter((i) => i.level === 'erreur').length,
    warningCount: all.filter((i) => i.level === 'attention').length,
  };
}

/** Indices (triés) des créneaux en conflit (même heure ou moins de 5 min d'écart). */
export function conflictingSlots(tpl: Template): Set<number> {
  const out = new Set<number>();
  const mins = tpl.slots.map((s) => minutesOf(s.t));
  for (let i = 0; i < mins.length; i++)
    for (let j = i + 1; j < mins.length; j++)
      if (Math.abs((mins[i] as number) - (mins[j] as number)) < 5) {
        out.add(i);
        out.add(j);
      }
  return out;
}
