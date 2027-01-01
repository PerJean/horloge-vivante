/**
 * Lecture des calendriers de Home Assistant (API REST, lecture seule).
 * https://developers.home-assistant.io/docs/api/rest/
 * L'adresse du site doit être autorisée dans Home Assistant (Réglages > Système > Réseau > Serveur HTTP).
 */
import type { Evenement } from '../core/schedule/calendrier';
import { parseLocal } from '../core/time/civil';

export interface CalendrierHA {
  id: string;
  nom: string;
}

/** Erreur dont le message s'affiche tel quel aux parents. */
export class ErreurCalendrier extends Error {}

const DELAI_MS = 15_000;

/** « maison.exemple.fr/ » → « https://maison.exemple.fr ». Null si l'adresse est inutilisable depuis un site en https. */
export function adresseHA(saisie: string): string | null {
  const s = saisie.trim();
  if (!s) return null;
  try {
    const u = new URL(/^[a-z]+:\/\//i.test(s) ? s : `https://${s}`);
    return u.protocol === 'https:' && !u.username ? u.origin : null;
  } catch {
    return null;
  }
}

async function lire(base: string, cle: string, chemin: string): Promise<unknown> {
  const stop = new AbortController();
  const minuteur = setTimeout(() => stop.abort(), DELAI_MS);
  try {
    let r: Response;
    try {
      r = await fetch(`${base}${chemin}`, { headers: { Authorization: `Bearer ${cle}` }, signal: stop.signal, cache: 'no-store', credentials: 'omit' });
    } catch {
      throw new ErreurCalendrier('Home Assistant ne répond pas. Vérifiez l’adresse, et que ce site y est autorisé.');
    }
    if (r.status === 401 || r.status === 403) throw new ErreurCalendrier('Home Assistant refuse la clé d’accès.');
    if (r.status === 404) throw new ErreurCalendrier('Calendrier introuvable dans Home Assistant.');
    if (!r.ok) throw new ErreurCalendrier(`Home Assistant a répondu par une erreur (${r.status}).`);
    try {
      return await r.json();
    } catch {
      throw new ErreurCalendrier('La réponse reçue n’est pas celle de Home Assistant.');
    }
  } finally {
    clearTimeout(minuteur);
  }
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

export async function listerCalendriers(base: string, cle: string): Promise<CalendrierHA[]> {
  const x = await lire(base, cle, '/api/calendars');
  if (!Array.isArray(x)) throw new ErreurCalendrier('La réponse reçue n’est pas celle de Home Assistant.');
  return x.flatMap((c) =>
    isObj(c) && typeof c.entity_id === 'string' ? [{ id: c.entity_id, nom: typeof c.name === 'string' && c.name ? c.name : c.entity_id }] : [],
  );
}

/** `{ dateTime: "…+01:00" }`, ou `{ date: "AAAA-MM-JJ" }` pour une journée entière. */
function borne(x: unknown): { d: Date; journee: boolean } | null {
  if (!isObj(x)) return null;
  if (typeof x.dateTime === 'string') {
    const d = new Date(x.dateTime);
    return Number.isNaN(d.getTime()) ? null : { d, journee: false };
  }
  const d = typeof x.date === 'string' ? parseLocal(`${x.date}T00:00`) : null;
  return d ? { d, journee: true } : null;
}

export function parseEvenements(x: unknown): Evenement[] {
  if (!Array.isArray(x)) throw new ErreurCalendrier('La réponse reçue n’est pas celle de Home Assistant.');
  return x.flatMap((e) => {
    if (!isObj(e)) return [];
    const de = borne(e.start);
    const a = borne(e.end);
    if (!de || !a) return [];
    return [{ titre: typeof e.summary === 'string' ? e.summary.trim() : '', de: de.d, a: a.d, journee: de.journee }];
  });
}

export async function lireEvenements(base: string, cle: string, id: string, de: Date, a: Date): Promise<Evenement[]> {
  const q = new URLSearchParams({ start: de.toISOString(), end: a.toISOString() });
  return parseEvenements(await lire(base, cle, `/api/calendars/${encodeURIComponent(id)}?${q.toString()}`));
}
