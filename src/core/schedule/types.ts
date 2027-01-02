import type { GenreSortie } from '../activities/sorties';
import type { ActivityId, SlotOutfitId } from '../activities/types';

export const DAY_KEYS = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'] as const; // index = Date.getDay()
export type DayKey = (typeof DAY_KEYS)[number];

/** « HH:MM » sur 24 h. */
export type HHMM = string;

export interface Slot {
  t: HHMM;
  a: ActivityId;
  /** false = pas d'annonce vocale pour ce créneau. Défaut : celui de l'activité. */
  annonce?: boolean;
  /** false = pas de rappel 5 min avant. Défaut : true si l'activité en a un. */
  rappel?: boolean;
  /** Tenue mise par ce créneau (ex. « dimanche » pour s'habiller le dimanche). */
  tenue?: SlotOutfitId;
  /** Variante de mise en scène (ex. « famille » pour le déjeuner du dimanche). */
  variante?: string;
}

export interface Template {
  label: string;
  slots: Slot[];
}

export interface DateException {
  from: string; // YYYY-MM-DD inclus
  to: string; // YYYY-MM-DD inclus
  template: string;
  label?: string;
}

/** Une sortie datée (courses, docteur, vacances…) : elle passe devant le modèle de journée. */
export interface Sortie {
  id: string;
  genre: GenreSortie;
  /** Mot choisi par le parent, à la place de celui du genre. */
  mot?: string;
  /** Départ et retour, heure locale : YYYY-MM-DDTHH:MM. */
  de: string;
  a: string;
}

/** Activité commencée avant l'heure par un appui long sur la bulle (jamais enregistrée dans le planning). */
export interface Avance {
  /** Instant de l'appui, et début prévu de l'activité avancée (ms). */
  de: number;
  vers: number;
  a: ActivityId;
  /** Annulable jusqu'à cet instant (ms). */
  jusqua: number;
  /** Retour anticipé de la sortie qui porte cet identifiant et devait finir à `vers`. */
  rentre?: string;
}

export interface Planning {
  week: Record<DayKey, string>;
  templates: Record<string, Template>;
  exceptions: DateException[];
  sorties?: Sortie[];
  /** Ajoutées à la volée par App.ts, comme les sorties du calendrier. */
  avances?: Avance[];
}

export type Quality = 'auto' | 'eco' | 'belle';

export interface Config {
  schema: 1;
  bunnyName: string;
  planning: Planning;
  voice: {
    enabled: boolean;
    volume: number; // 0..1
    voiceURI: string | null;
    rate: number; // 0.8..1.1
    reminder5min: boolean;
    announceWake: boolean;
  };
  display: {
    nightDim: number; // 0..0.8
    showDigital: boolean;
    showMinuteNumbers: boolean;
    quality: Quality;
  };
  updatedAt: string;
}

/** Une occurrence concrète d'un créneau, datée. */
export interface Occurrence {
  activity: ActivityId;
  start: Date;
  slot: Slot;
  template: string;
  /** Minuit du jour auquel appartient le créneau. */
  day: Date;
  /** Rang du créneau dans son modèle (−1 pour une sortie). */
  index: number;
  /** Sortie en cours (activité `sortie`). */
  sortie?: Sortie;
}

export interface Resolved {
  current: Occurrence;
  next: Occurrence;
  /** Fin du créneau courant = début du suivant. */
  end: Date;
  /** 0 ≤ progress < 1, calculé en millisecondes absolues. */
  progress: number;
  remainingMs: number;
  /** En sortie, à l'heure où il dormirait à la maison. */
  nuit?: boolean;
}
