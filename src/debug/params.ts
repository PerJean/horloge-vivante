import { isActivityId } from '../core/activities/registry';
import type { ActivityId } from '../core/activities/types';
import { addDays, atTime, startOfDay } from '../core/time/civil';
import type { DayKey, Quality, Sortie } from '../core/schedule/types';
import { parseSorties } from '../core/schedule/validate';
import { DAY_KEYS } from '../core/schedule/types';

/**
 * Paramètres d'URL de debug et de test, par exemple :
 *   ?at=2027-01-11T20:05&snap=1&freeze=1&seed=1&voice=0&noOverlay=1
 *   ?t=07:58&day=dim&speed=60
 */
export interface DebugParams {
  /** Date simulée de départ (déjà résolue depuis at / t / day). */
  start: Date | null;
  speed: number;
  activity: ActivityId | null;
  snap: boolean;
  freeze: boolean;
  clipTime: number | null;
  seed: number | null;
  voice: boolean;
  fps: number | null;
  dpr: number | null;
  quality: Quality | null;
  debug: boolean;
  test: boolean;
  noOverlay: boolean;
  noIntro: boolean;
  camera: string | null;
  dev: string | null;
  parent: boolean;
  /** Sortie simulée, non enregistrée : ?sortie=docteur,2027-01-11T14:00,2027-01-11T16:00[,mot]. */
  sortie: Sortie | null;
}

function num(v: string | null): number | null {
  if (v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function parseSortie(v: string | null): Sortie | null {
  const [genre, de, a, mot] = (v ?? '').split(',');
  return parseSorties([{ id: 'url', genre, de, a, mot }])[0] ?? null;
}

export function parseParams(search: string, today: Date = new Date()): DebugParams {
  const q = new URLSearchParams(search);
  let start: Date | null = null;
  const at = q.get('at');
  if (at) {
    // « 2027-01-11T20:05 » est lu en heure locale.
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(at);
    if (m) {
      start = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] ?? 0), Number(m[5] ?? 0), Number(m[6] ?? 0));
    } else {
      const d = new Date(at);
      if (!Number.isNaN(d.getTime())) start = d;
    }
  }
  const t = q.get('t');
  const day = q.get('day') as DayKey | null;
  if (!start && (t || day)) {
    let base = startOfDay(today);
    if (day && (DAY_KEYS as readonly string[]).includes(day)) {
      const target = DAY_KEYS.indexOf(day);
      base = addDays(base, (target - base.getDay() + 7) % 7);
    }
    start = atTime(base, t && /^\d{2}:\d{2}$/.test(t) ? t : `${String(today.getHours()).padStart(2, '0')}:${String(today.getMinutes()).padStart(2, '0')}`);
  }
  const act = q.get('activity');
  const quality = q.get('quality');
  return {
    start,
    speed: num(q.get('speed')) ?? 1,
    activity: act && isActivityId(act) ? act : null,
    snap: q.get('snap') === '1',
    freeze: q.get('freeze') === '1',
    clipTime: num(q.get('clipTime')),
    seed: num(q.get('seed')),
    voice: q.get('voice') !== '0',
    fps: num(q.get('fps')),
    dpr: num(q.get('dpr')),
    quality: quality === 'eco' || quality === 'belle' || quality === 'auto' ? quality : null,
    debug: q.get('debug') === '1',
    test: q.get('test') === '1',
    noOverlay: q.get('noOverlay') === '1',
    noIntro: q.get('noIntro') === '1' || q.get('test') === '1',
    camera: q.get('camera'),
    dev: q.get('dev'),
    parent: q.get('parent') === '1',
    sortie: parseSortie(q.get('sortie')),
  };
}
