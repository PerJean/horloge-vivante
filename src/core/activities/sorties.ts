import type { Occurrence } from '../schedule/types';
import { activity } from './registry';
import type { ActivityId } from './types';

/**
 * Les SORTIES : des activités datées, hors de la maison, dont le lieu n'est pas modélisé. Une seule
 * activité (`sortie`) et un seul décor (la voiture et sa pancarte) ; le genre choisit le dessin, le mot
 * et les phrases. Le parent peut remplacer le mot (« Chez Mamie »).
 */

/** Genres de sortie : enregistrés sur la tablette, ne jamais renommer. */
export const GENRES_SORTIE = [
  'courses',
  'docteur',
  'grands_parents',
  'anniversaire',
  'sport',
  'promenade',
  'vacances',
  'autre',
] as const;
export type GenreSortie = (typeof GENRES_SORTIE)[number];

export function isGenreSortie(x: unknown): x is GenreSortie {
  return typeof x === 'string' && (GENRES_SORTIE as readonly string[]).includes(x);
}

/** Longueur maximale du mot choisi par le parent (il doit tenir dans la bulle et le badge). */
export const MOT_SORTIE_MAX = 16;

interface FicheSortie {
  mot: string;
  groupe: string;
  couleur: string;
  phrase: string;
  rappel: string;
}

const FICHES: Record<GenreSortie, FicheSortie> = {
  courses: {
    mot: 'Courses', groupe: 'les courses', couleur: '#3FA66B',
    phrase: 'C’est l’heure de partir faire les courses !', rappel: 'on part faire les courses',
  },
  docteur: {
    mot: 'Docteur', groupe: 'le docteur', couleur: '#4A90C2',
    phrase: 'C’est l’heure de partir chez le docteur.', rappel: 'on part chez le docteur',
  },
  grands_parents: {
    mot: 'Papi Mamie', groupe: 'chez papi et mamie', couleur: '#D9778F',
    phrase: 'C’est l’heure de partir chez papi et mamie !', rappel: 'on part chez papi et mamie',
  },
  anniversaire: {
    mot: 'Anniversaire', groupe: 'l’anniversaire', couleur: '#E06FB0',
    phrase: 'C’est l’heure de partir à l’anniversaire !', rappel: 'on part à l’anniversaire',
  },
  sport: {
    mot: 'Sport', groupe: 'le sport', couleur: '#F0803C',
    phrase: 'C’est l’heure de partir au sport !', rappel: 'on part au sport',
  },
  promenade: {
    mot: 'Promenade', groupe: 'la promenade', couleur: '#8BB84A',
    phrase: 'C’est l’heure de partir en promenade !', rappel: 'on part en promenade',
  },
  vacances: {
    mot: 'Vacances', groupe: 'les vacances', couleur: '#2FB5C4',
    phrase: 'C’est l’heure de partir en vacances !', rappel: 'on part en vacances',
  },
  autre: {
    mot: 'Sortie', groupe: 'la sortie', couleur: '#9A7BC8',
    phrase: 'C’est l’heure de partir !', rappel: 'on part',
  },
};

export function ficheSortie(genre: GenreSortie): Readonly<FicheSortie> {
  return FICHES[genre];
}

/** Identifiant du dessin d'un genre (src/ui/icons.ts). */
export type PictoId = ActivityId | `sortie_${GenreSortie}`;
export const pictoSortie = (genre: GenreSortie): PictoId => `sortie_${genre}`;

/** Ce que l'interface et la voix montrent d'un créneau, sortie ou activité ordinaire. */
export interface Fiche {
  picto: PictoId;
  mot: string;
  groupe: string;
  couleur: string;
  phrase: string;
  rappel?: string;
  annonce: boolean;
}

export function ficheOf(o: Pick<Occurrence, 'activity' | 'sortie'>): Fiche {
  const a = activity(o.activity);
  if (!o.sortie) {
    return { picto: a.id, mot: a.mot, groupe: a.groupe, couleur: a.couleur, phrase: a.phrase, rappel: a.rappel, annonce: a.annonce };
  }
  const f = FICHES[o.sortie.genre];
  const mot = o.sortie.mot;
  return {
    picto: pictoSortie(o.sortie.genre),
    couleur: f.couleur,
    annonce: true,
    // Le mot du parent remplace aussi la phrase : on ne sait pas l'accorder, on le dit tel quel.
    ...(mot
      ? { mot, groupe: mot, phrase: `C’est l’heure de partir ! ${mot}.`, rappel: `on part : ${mot}` }
      : { mot: f.mot, groupe: f.groupe, phrase: f.phrase, rappel: f.rappel }),
  };
}
