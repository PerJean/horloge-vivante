/**
 * Calendrier externe : transforme des événements de calendrier en sorties. Fonctions pures.
 * Un calendrier de famille contient aussi des réunions et des anniversaires à ne pas oublier : par défaut,
 * seuls les titres qui nomment une sortie connue sont repris, et le reste est listé avec la raison.
 */
import { ficheSortie, MOT_SORTIE_MAX, type GenreSortie } from '../activities/sorties';
import { addDays, formatHHMM, nightsBetween, ymd } from '../time/civil';
import type { Sortie } from './types';
import { SORTIES_MAX } from './validate';

export interface Evenement {
  titre: string;
  de: Date;
  /** Fin, exclue. Pour une journée entière : minuit du lendemain. */
  a: Date;
  journee: boolean;
}

export type Raison = 'titre' | 'journee' | 'scolaire';
export interface Ignore {
  titre: string;
  de: Date;
  raison: Raison;
}

/** Titres reconnus (en minuscules, sans accents), du plus précis au plus général. Le mot absent = celui du genre. */
const REGLES: readonly (readonly [RegExp, GenreSortie, string?])[] = [
  [/\banniv/, 'anniversaire'],
  [/\b(papi|papy|papou|mamie|mamy|mamou|grands?[- ]?(parents?|pere|mere))\b/, 'grands_parents'],
  [/\b(dentiste|orthodontiste)\b/, 'docteur', 'Dentiste'],
  [/\b(docteur|dr|medecin|pediatre|hopital|orl|ophtalmo\w*|orthophoniste|vaccins?|kine\w*)\b/, 'docteur'],
  [/\b(courses|supermarche|hypermarche)\b/, 'courses'],
  [/\b(au|le) marche\b/, 'courses', 'Marché'],
  [/\b(piscine|natation)\b/, 'sport', 'Piscine'],
  [/\b(foot|football)\b/, 'sport', 'Foot'],
  [/\bjudo\b/, 'sport', 'Judo'],
  [/\bdanse\b/, 'sport', 'Danse'],
  [/\btennis\b/, 'sport', 'Tennis'],
  [/\b(sport|gym|gymnastique|rugby|basket|hand|handball|escalade|equitation|poney|karate)\b/, 'sport'],
  [/\bzoo\b/, 'promenade', 'Zoo'],
  [/\b(promenade|balade|parc|foret|randonnee|pique[- ]?nique)\b/, 'promenade'],
  [/\b(vacances|week[- ]?end|camping|voyage|plage|a la mer|ski)\b/, 'vacances'],
];

/** Ces « vacances » ne disent pas qu'on part : c'est l'école qui est fermée. */
const SCOLAIRE = /\bscolaires?\b|\bzone [abc]\b|\bferie|\bvacances (de (la )?|d'|d’)(toussaint|noel|hiver|printemps|paques|fevrier|ete)\b/;

/** Une journée entière n'a pas d'heure : on part le matin, on rentre le soir. */
const DEPART = '09:00';
const RETOUR = '18:00';

const plat = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function reconnaitre(titre: string): { genre: GenreSortie; mot?: string } | null {
  const t = plat(titre);
  for (const [re, genre, mot] of REGLES) if (re.test(t)) return { genre, ...(mot ? { mot } : {}) };
  return null;
}

/** Titre raccourci pour la pancarte, sans couper un mot si possible. */
export function motDe(titre: string): string {
  const t = titre.replace(/\s+/g, ' ').trim();
  if (t.length <= MOT_SORTIE_MAX) return t;
  const coupe = t.slice(0, MOT_SORTIE_MAX + 1);
  const i = coupe.lastIndexOf(' ');
  return (i >= 4 ? coupe.slice(0, i) : t.slice(0, MOT_SORTIE_MAX)).trim();
}

/** Trie les événements : ceux qui deviennent des sorties, et les autres. `tout` reprend aussi les titres inconnus. */
export function sortiesDuCalendrier(evts: readonly Evenement[], tout: boolean): { sorties: Sortie[]; ignores: Ignore[] } {
  const sorties = new Map<string, Sortie>();
  const ignores: Ignore[] = [];
  for (const e of [...evts].sort((x, y) => x.de.getTime() - y.de.getTime())) {
    if (e.a.getTime() <= e.de.getTime()) continue;
    const r = reconnaitre(e.titre);
    const jette = (raison: Raison): void => void ignores.push({ titre: e.titre, de: e.de, raison });
    if (!r && !tout) {
      jette('titre');
      continue;
    }
    const genre = r?.genre ?? 'autre';
    let de = `${ymd(e.de)}T${formatHHMM(e.de)}`;
    let a = `${ymd(e.a)}T${formatHHMM(e.a)}`;
    if (e.journee) {
      if (SCOLAIRE.test(plat(e.titre))) {
        jette('scolaire');
        continue;
      }
      // « Anniversaire de… », un jour de fête : un repère, pas un départ. Seul un vrai séjour se passe d'heures.
      if (genre !== 'vacances' && (genre === 'anniversaire' || nightsBetween(e.de, e.a) < 2)) {
        jette('journee');
        continue;
      }
      de = `${ymd(e.de)}T${DEPART}`;
      a = `${ymd(addDays(e.a, -1))}T${RETOUR}`;
    }
    if (a <= de) continue;
    const mot = r ? r.mot : motDe(e.titre);
    // L'identifiant ne dépend que de l'événement : relire le calendrier ne relance pas le trajet en cours.
    const id = `cal:${de}:${a}:${genre}:${mot ?? ''}`;
    if (!sorties.has(id)) sorties.set(id, { id, genre, ...(mot && mot !== ficheSortie(genre).mot ? { mot } : {}), de, a });
  }
  return { sorties: [...sorties.values()].slice(0, SORTIES_MAX), ignores };
}
