import type { ActivityDef, ActivityId } from './types';
import { ACTIVITY_IDS } from './types';

/**
 * Registre unique des activités : partagé par la 3D, l'interface et la voix.
 * Couleurs = jeu unique retenu dans docs/conception.md §1.
 */
const DEFS: ActivityDef[] = [
  {
    id: 'reveil', mot: 'Réveil', groupe: 'le réveil', couleur: '#FFC94A',
    zone: 'maison', piece: 'chambre', ancre: 'ch.lit_assis', plan: 'CHAMBRE_LIT', tenue: 'pyjama', fps: 24,
    phrase: 'Bonjour ! C’est l’heure de se réveiller.', annonce: true, choisissable: true,
  },
  {
    id: 'petit_dej', mot: 'Petit-déj', groupe: 'le petit-déjeuner', couleur: '#F2A65A',
    zone: 'maison', piece: 'cuisine', ancre: 'cui.chaise', plan: 'CUISINE_TABLE', tenue: 'keep', fps: 24,
    phrase: 'C’est l’heure du petit-déjeuner. Bon appétit !', rappel: 'on prend le petit-déjeuner',
    annonce: true, choisissable: true,
  },
  {
    id: 'habiller', mot: 'Habits', groupe: 's’habiller', couleur: '#5B8DD6',
    zone: 'maison', piece: 'chambre', ancre: 'ch.armoire', plan: 'CHAMBRE_ARMOIRE', tenue: 'jour', fps: 24,
    phrase: 'C’est l’heure de s’habiller, comme {nom} !', rappel: 'on s’habille', annonce: true, choisissable: true,
  },
  {
    id: 'ecole', mot: 'École', groupe: 'l’école', couleur: '#E8574B',
    zone: 'ecole', piece: 'ecole_classe', ancre: 'eco.pupitre', plan: 'ECOLE_CLASSE', tenue: 'jour', fps: 24,
    phrase: 'C’est l’heure de partir à l’école. Le cartable… et un gros bisou !', rappel: 'on part à l’école',
    annonce: true, choisissable: true,
  },
  {
    id: 'cantine', mot: 'Cantine', groupe: 'la cantine', couleur: '#F28C38',
    zone: 'ecole', piece: 'ecole_cantine', ancre: 'eco.cantine', plan: 'ECOLE_CANTINE', tenue: 'keep', fps: 24,
    phrase: 'C’est l’heure de la cantine.', annonce: false, choisissable: true,
  },
  {
    id: 'gouter', mot: 'Goûter', groupe: 'le goûter', couleur: '#C98B5B',
    zone: 'maison', piece: 'cuisine', ancre: 'cui.chaise', plan: 'CUISINE_TABLE', tenue: 'keep', fps: 24,
    phrase: 'C’est l’heure du goûter ! On se lave les mains d’abord.', rappel: 'c’est le goûter',
    annonce: true, choisissable: true,
  },
  {
    id: 'jouer', mot: 'Jouer', groupe: 'jouer', couleur: '#5FB3A9',
    zone: 'maison', piece: 'salon', ancre: 'sal.tapis', plan: 'SALON_TAPIS', tenue: 'keep', fps: 24,
    phrase: 'C’est l’heure de jouer !', rappel: 'on joue', annonce: true, choisissable: true,
  },
  {
    id: 'jouer_dehors', mot: 'Dehors', groupe: 'jouer dehors', couleur: '#7DBA62',
    zone: 'jardin', piece: 'jardin', ancre: 'jar.balancoire', plan: 'JARDIN_BALANCOIRE', tenue: 'keep', fps: 24,
    phrase: 'On va jouer dehors !', rappel: 'on va dehors', annonce: true, choisissable: true,
  },
  {
    id: 'lire', mot: 'Lire', groupe: 'la lecture', couleur: '#B07FD6',
    zone: 'maison', piece: 'salon', ancre: 'sal.fauteuil', plan: 'SALON_FAUTEUIL', tenue: 'keep', fps: 20,
    phrase: 'C’est l’heure de lire. {nom} a choisi un livre. Et toi ?', rappel: 'c’est l’heure de lire',
    annonce: true, choisissable: true,
  },
  {
    id: 'dejeuner', mot: 'Déjeuner', groupe: 'le déjeuner', couleur: '#F2B84B',
    zone: 'maison', piece: 'cuisine', ancre: 'cui.chaise', plan: 'CUISINE_TABLE', tenue: 'keep', fps: 24,
    phrase: 'À table ! C’est l’heure du déjeuner.', rappel: 'on passe à table', annonce: true, choisissable: true,
  },
  {
    id: 'diner', mot: 'Dîner', groupe: 'le dîner', couleur: '#E8794B',
    zone: 'maison', piece: 'cuisine', ancre: 'cui.chaise', plan: 'CUISINE_TABLE', tenue: 'keep', fps: 24,
    phrase: 'À table ! C’est l’heure du dîner.', rappel: 'on passe à table', annonce: true, choisissable: true,
  },
  {
    id: 'pyjama', mot: 'Pyjama', groupe: 'le pyjama', couleur: '#8FB0E0',
    zone: 'maison', piece: 'chambre', ancre: 'ch.armoire', plan: 'CHAMBRE_ARMOIRE', tenue: 'pyjama', fps: 24,
    phrase: 'C’est l’heure de mettre son pyjama.', rappel: 'on met son pyjama', annonce: true, choisissable: true,
  },
  {
    id: 'dents', mot: 'Dents', groupe: 'les dents', couleur: '#4FC3D9',
    zone: 'maison', piece: 'sdb', ancre: 'sdb.lavabo', plan: 'SDB_LAVABO', tenue: 'keep', fps: 24,
    phrase: 'C’est l’heure de se brosser les dents. En haut, en bas, partout !', rappel: 'on se brosse les dents',
    annonce: true, choisissable: true,
  },
  {
    id: 'histoire', mot: 'Histoire', groupe: 'l’histoire', couleur: '#9C7FD6',
    zone: 'maison', piece: 'chambre', ancre: 'ch.lit_assis', plan: 'CHAMBRE_LIT', tenue: 'pyjama', fps: 20,
    phrase: 'C’est l’heure de l’histoire. On se glisse sous la couette.', rappel: 'c’est l’histoire',
    annonce: true, choisissable: true,
  },
  {
    id: 'dormir', mot: 'Dodo', groupe: 'le dodo', couleur: '#2E3A78',
    zone: 'maison', piece: 'chambre', ancre: 'ch.dodo', plan: 'NUIT', tenue: 'pyjama', fps: 10,
    phrase: 'Bonne nuit ! {nom} fait dodo. Fais de beaux rêves.', rappel: 'au lit !', annonce: true, choisissable: true,
  },
  {
    id: 'eglise', mot: 'Église', groupe: 'l’église', couleur: '#D9A84E',
    zone: 'eglise', piece: 'eglise', ancre: 'egl.banc', plan: 'EGLISE', tenue: 'dimanche', fps: 20,
    phrase: 'C’est l’heure d’aller à l’église. On met ses belles chaussures.', rappel: 'on part à l’église',
    annonce: true, choisissable: true,
  },
  {
    id: 'temps_libre', mot: 'Temps libre', groupe: 'le temps libre', couleur: '#C9C2B8',
    zone: 'maison', piece: 'salon', ancre: 'sal.tapis', plan: 'SALON_TAPIS', tenue: 'keep', fps: 20,
    phrase: 'C’est un moment calme.', annonce: true, choisissable: true,
  },
  {
    id: 'bain', mot: 'Bain', groupe: 'le bain', couleur: '#F4A7B9',
    zone: 'maison', piece: 'sdb', ancre: 'sdb.bain', plan: 'SDB_BAIN', tenue: 'bain', fps: 24,
    phrase: 'C’est l’heure du bain !', rappel: 'c’est le bain', annonce: true, optionnelle: true, choisissable: true,
  },
  {
    id: 'sieste', mot: 'Sieste', groupe: 'la sieste', couleur: '#6F7FC0',
    zone: 'maison', piece: 'chambre', ancre: 'ch.dodo', plan: 'SIESTE', tenue: 'keep', fps: 20,
    phrase: 'C’est l’heure de la sieste. Chut…', rappel: 'c’est la sieste', annonce: true, optionnelle: true,
    choisissable: true,
  },
  {
    // Datée, jamais dans un modèle de journée : voir core/activities/sorties.ts (mots, couleurs, phrases).
    id: 'sortie', mot: 'Sortie', groupe: 'la sortie', couleur: '#9A7BC8',
    zone: 'sortie', piece: 'route', ancre: 'rte.arret', plan: 'ROUTE_ARRET', tenue: 'jour', fps: 24,
    phrase: 'C’est l’heure de partir !', rappel: 'on part', annonce: true, choisissable: false,
  },
];

const BY_ID = new Map<ActivityId, ActivityDef>(DEFS.map((d) => [d.id, d]));

export function isActivityId(x: unknown): x is ActivityId {
  return typeof x === 'string' && (ACTIVITY_IDS as readonly string[]).includes(x);
}

/** Toujours une définition : une activité inconnue retombe sur « temps libre ». */
export function activity(id: ActivityId | string): ActivityDef {
  return BY_ID.get(id as ActivityId) ?? (BY_ID.get('temps_libre') as ActivityDef);
}

export function allActivities(): readonly ActivityDef[] {
  return DEFS;
}

/** Remplace {nom} par le nom du lapin. */
export function fillName(text: string, nom: string): string {
  return text.replaceAll('{nom}', nom);
}
