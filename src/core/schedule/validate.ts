import { isActivityId } from '../activities/registry';
import { isGenreSortie, MOT_SORTIE_MAX } from '../activities/sorties';
import { SLOT_OUTFIT_IDS } from '../activities/types';
import { minutesOf, parseHHMM, parseLocal } from '../time/civil';
import { defaultConfig } from './defaults';
import type { Config, Planning, Slot, Sortie, Template } from './types';
import { DAY_KEYS } from './types';

export interface Issue {
  level: 'erreur' | 'attention';
  message: string;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isObj(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}

export function validateTemplate(id: string, tpl: Template): Issue[] {
  const issues: Issue[] = [];
  const name = tpl.label || id;
  if (tpl.slots.length < 1) issues.push({ level: 'erreur', message: `« ${name} » n’a aucune activité.` });
  if (tpl.slots.length > 30) issues.push({ level: 'erreur', message: `« ${name} » a plus de 30 activités.` });
  const times = tpl.slots.map((s) => minutesOf(s.t)).sort((a, b) => a - b);
  for (let i = 1; i < times.length; i++) {
    const d = (times[i] as number) - (times[i - 1] as number);
    if (d === 0) issues.push({ level: 'erreur', message: `« ${name} » : deux activités à la même heure.` });
    else if (d < 5) issues.push({ level: 'erreur', message: `« ${name} » : il faut au moins 5 minutes entre deux activités.` });
  }
  if (!tpl.slots.some((s) => s.a === 'dormir'))
    issues.push({ level: 'attention', message: `« ${name} » ne contient pas « Dodo » : la nuit ne tombera pas.` });
  if (tpl.slots.some((s) => minutesOf(s.t) >= 120 && minutesOf(s.t) < 180))
    issues.push({
      level: 'attention',
      message: `« ${name} » : une activité entre 2 h et 3 h peut être décalée au changement d’heure.`,
    });
  return issues;
}

function parseSlot(x: unknown): Slot | null {
  if (!isObj(x)) return null;
  if (typeof x.t !== 'string' || !parseHHMM(x.t)) return null;
  // Une sortie a une date : elle n'a pas sa place dans un modèle de journée.
  if (!isActivityId(x.a) || x.a === 'sortie') return null;
  const s: Slot = { t: x.t, a: x.a };
  if (typeof x.annonce === 'boolean') s.annonce = x.annonce;
  if (typeof x.rappel === 'boolean') s.rappel = x.rappel;
  if (typeof x.tenue === 'string' && (SLOT_OUTFIT_IDS as readonly string[]).includes(x.tenue))
    s.tenue = x.tenue as Slot['tenue'];
  if (typeof x.variante === 'string') s.variante = x.variante;
  return s;
}

/** Nombre maximal de sorties enregistrées. */
export const SORTIES_MAX = 200;

/** Lit des sorties inconnues : celles qui sont illisibles sont ignorées. */
export function parseSorties(x: unknown): Sortie[] {
  if (!Array.isArray(x)) return [];
  const out: Sortie[] = [];
  const ids = new Set<string>();
  for (const e of x) {
    if (!isObj(e) || typeof e.id !== 'string' || !e.id || ids.has(e.id)) continue;
    if (!isGenreSortie(e.genre) || typeof e.de !== 'string' || typeof e.a !== 'string') continue;
    if (!parseLocal(e.de) || !parseLocal(e.a) || e.de >= e.a) continue;
    const mot = typeof e.mot === 'string' ? e.mot.replace(/\s+/g, ' ').trim().slice(0, MOT_SORTIE_MAX) : '';
    ids.add(e.id);
    out.push({ id: e.id, genre: e.genre, ...(mot ? { mot } : {}), de: e.de, a: e.a });
    if (out.length >= SORTIES_MAX) break;
  }
  return out;
}

/** Lit un planning inconnu (JSON importé, localStorage). Renvoie null s'il est inutilisable. */
export function parsePlanning(x: unknown, issues: Issue[]): Planning | null {
  if (!isObj(x) || !isObj(x.week) || !isObj(x.templates)) {
    issues.push({ level: 'erreur', message: 'Le planning est illisible.' });
    return null;
  }
  const templates: Record<string, Template> = {};
  for (const [id, raw] of Object.entries(x.templates)) {
    if (!isObj(raw) || !Array.isArray(raw.slots)) continue;
    const slots = raw.slots.map(parseSlot).filter((s): s is Slot => s !== null);
    templates[id] = { label: typeof raw.label === 'string' ? raw.label : id, slots };
  }
  const week = {} as Planning['week'];
  for (const k of DAY_KEYS) {
    const v = x.week[k];
    if (typeof v !== 'string' || !templates[v]) {
      issues.push({ level: 'erreur', message: `Le jour « ${k} » n’a pas de modèle de journée valide.` });
      return null;
    }
    week[k] = v;
  }
  const exceptions: Planning['exceptions'] = [];
  if (Array.isArray(x.exceptions)) {
    for (const e of x.exceptions) {
      if (!isObj(e)) continue;
      if (typeof e.from !== 'string' || typeof e.to !== 'string' || typeof e.template !== 'string') continue;
      if (!DATE_RE.test(e.from) || !DATE_RE.test(e.to) || e.from > e.to || !templates[e.template]) continue;
      exceptions.push({
        from: e.from,
        to: e.to,
        template: e.template,
        ...(typeof e.label === 'string' ? { label: e.label } : {}),
      });
    }
  }
  const sorties = parseSorties(x.sorties);
  const planning: Planning = { week, templates, exceptions, ...(sorties.length ? { sorties } : {}) };
  for (const [id, tpl] of Object.entries(templates)) issues.push(...validateTemplate(id, tpl));
  if (issues.some((i) => i.level === 'erreur')) return null;
  return planning;
}

function num(x: unknown, min: number, max: number, dflt: number): number {
  return typeof x === 'number' && Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : dflt;
}
function bool(x: unknown, dflt: boolean): boolean {
  return typeof x === 'boolean' ? x : dflt;
}

/** Lit une configuration inconnue. Les champs manquants prennent leur valeur par défaut. */
export function parseConfig(x: unknown): { config: Config | null; issues: Issue[] } {
  const issues: Issue[] = [];
  if (!isObj(x)) return { config: null, issues: [{ level: 'erreur', message: 'Configuration illisible.' }] };
  const d = defaultConfig();
  const planning = parsePlanning(x.planning, issues);
  if (!planning) return { config: null, issues };
  const v = isObj(x.voice) ? x.voice : {};
  const disp = isObj(x.display) ? x.display : {};
  const name = typeof x.bunnyName === 'string' && x.bunnyName.trim() ? x.bunnyName.trim().slice(0, 12) : d.bunnyName;
  const quality = disp.quality === 'eco' || disp.quality === 'belle' ? disp.quality : 'auto';
  const config: Config = {
    schema: 1,
    bunnyName: name,
    planning,
    voice: {
      enabled: bool(v.enabled, d.voice.enabled),
      volume: num(v.volume, 0, 1, d.voice.volume),
      voiceURI: typeof v.voiceURI === 'string' ? v.voiceURI : null,
      rate: num(v.rate, 0.8, 1.1, d.voice.rate),
      reminder5min: bool(v.reminder5min, d.voice.reminder5min),
      announceWake: bool(v.announceWake, d.voice.announceWake),
    },
    display: {
      nightDim: num(disp.nightDim, 0, 0.8, d.display.nightDim),
      showDigital: bool(disp.showDigital, d.display.showDigital),
      showMinuteNumbers: bool(disp.showMinuteNumbers, d.display.showMinuteNumbers),
      quality,
    },
    updatedAt: typeof x.updatedAt === 'string' ? x.updatedAt : d.updatedAt,
  };
  return { config, issues };
}
