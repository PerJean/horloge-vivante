/** Identifiants d'activité : stables, utilisés dans le planning sauvegardé. */
export const ACTIVITY_IDS = [
  'reveil',
  'petit_dej',
  'habiller',
  'ecole',
  'cantine',
  'gouter',
  'jouer',
  'jouer_dehors',
  'lire',
  'dejeuner',
  'diner',
  'pyjama',
  'dents',
  'histoire',
  'dormir',
  'eglise',
  'temps_libre',
  'bain',
  'sieste',
  'sortie',
] as const;
export type ActivityId = (typeof ACTIVITY_IDS)[number];

/** Tenues qu'un créneau peut fixer : elles restent jusqu'à la suivante. */
export const SLOT_OUTFIT_IDS = ['pyjama', 'jour', 'dimanche'] as const;
export type SlotOutfitId = (typeof SLOT_OUTFIT_IDS)[number];
/** Toutes les tenues. `bain` (sans habits) ne dure que le temps du bain. */
export const OUTFIT_IDS = [...SLOT_OUTFIT_IDS, 'bain'] as const;
export type OutfitId = (typeof OUTFIT_IDS)[number];

/** Grandes zones du petit monde : changer de zone = trajet dehors. */
export type Zone = 'maison' | 'jardin' | 'ecole' | 'eglise' | 'sortie';

export type RoomId =
  | 'entree'
  | 'cuisine'
  | 'salon'
  | 'sdb'
  | 'chambre'
  | 'jardin'
  | 'ecole_classe'
  | 'ecole_cantine'
  | 'ecole_cour'
  | 'eglise'
  | 'route';

export interface ActivityDef {
  id: ActivityId;
  /** Mot très court pour l'enfant (badge, bulle). */
  mot: string;
  /** Groupe nominal pour les phrases : « Ensuite : le dîner ». */
  groupe: string;
  /** Couleur de l'activité (cadran, bulle, badge). */
  couleur: string;
  zone: Zone;
  piece: RoomId;
  /** Ancre (position du lapin) dans la scène. */
  ancre: string;
  /** Plan de caméra. */
  plan: string;
  /** Tenue imposée par l'activité, ou 'keep' pour garder la tenue courante. */
  tenue: OutfitId | 'keep';
  /** Plafond d'images par seconde pendant la boucle. */
  fps: number;
  /** Annonce vocale (avec {nom}). */
  phrase: string;
  /** Rappel 5 min avant : complète « Dans cinq minutes, … ». Absent = pas de rappel. */
  rappel?: string;
  /** Annoncée par défaut (la cantine ne l'est pas). */
  annonce: boolean;
  /** Activité facultative (désactivée dans le planning par défaut). */
  optionnelle?: boolean;
  /** Visible dans l'éditeur parent. */
  choisissable: boolean;
}
