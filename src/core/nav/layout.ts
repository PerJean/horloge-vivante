import type { RoomId, Zone } from '../activities/types';

/**
 * Plan de la maison et graphe de déplacement (données PURES, sans three).
 * Repère : y vers le haut, façade ouverte vers +z, 1 u ≈ hauteur du lapin. Voir docs/conception.md §4.
 *
 * Rez-de-chaussée (sol y 0) : ENTRÉE x −5,95→−3,65 · CUISINE −3,55→1,55 · SALON 1,65→5,95.
 * Étage (sol y 2,8) : SALLE DE BAIN −5,95→−2,25 · CHAMBRE −2,15→5,95. Mur du fond intérieur z −1,95.
 * Jardin x 6,3→14,2.
 */

export type V3 = [number, number, number];
export type Posture = 'stand' | 'sit' | 'sitFloor' | 'sitBed' | 'lieBack' | 'stool';
export type EdgeType = 'walk' | 'door' | 'coulisse' | 'chemin';

/** Hauteurs des sols. */
export const FLOOR_Y = { rdc: 0, etage: 2.8, grenier: 5.6 } as const;

export interface Box3 {
  min: V3;
  max: V3;
}

/** Volumes intérieurs des pièces (pour les tests et le choix de la pièce active). */
export const ROOM_BOUNDS: Readonly<Record<'entree' | 'cuisine' | 'salon' | 'sdb' | 'chambre' | 'jardin', Box3>> = {
  entree: { min: [-5.95, 0, -1.95], max: [-3.65, 2.6, 2.0] },
  cuisine: { min: [-3.55, 0, -1.95], max: [1.55, 2.6, 2.0] },
  salon: { min: [1.65, 0, -1.95], max: [5.95, 2.6, 2.0] },
  sdb: { min: [-5.95, 2.8, -1.95], max: [-2.25, 5.4, 2.0] },
  chambre: { min: [-2.15, 2.8, -1.95], max: [5.95, 5.4, 2.0] },
  jardin: { min: [6.3, 0, -4.0], max: [14.2, 4.0, 3.5] },
};

export interface NavNode {
  id: string;
  pos: V3;
  room: RoomId;
  zone: Zone;
}

export interface NavEdge {
  a: string;
  b: string;
  type: EdgeType;
}

const n = (id: string, x: number, y: number, z: number, room: RoomId, zone: Zone = 'maison'): NavNode => ({
  id,
  pos: [x, y, z],
  room,
  zone,
});

/** Nœuds (≤ 40) : un centre par pièce, des portes, des points de contournement, l'amorce des chemins. */
export const NAV_NODES: readonly NavNode[] = [
  // Entrée
  n('ent_c', -4.8, 0, 0.25, 'entree'),
  n('ent_porte', -5.5, 0, -0.3, 'entree'),
  n('p_ent_cui', -3.6, 0, -0.15, 'entree'),
  // Cuisine (la table ronde est contournée par l'avant : z ≥ 0,7)
  n('cui_c', -1.9, 0, 0.7, 'cuisine'),
  n('cui_g', -1.9, 0, -0.95, 'cuisine'),
  n('cui_derriere', -0.8, 0, -1.05, 'cuisine'),
  n('cui_tour', 0.9, 0, 0.6, 'cuisine'),
  n('cui_chaise_d', 0.4, 0, -1.2, 'cuisine'),
  n('cui_dr', 1.3, 0, -0.45, 'cuisine'),
  n('coul_cui', 0.7, 0, -1.55, 'cuisine'),
  // Salon
  n('p_cui_sal', 1.6, 0, 0.1, 'salon'),
  n('sal_c', 3.4, 0, 0.55, 'salon'),
  n('sal_f', 4.2, 0, -0.5, 'salon'),
  n('p_pf_in', 5.6, 0, -0.6, 'salon'),
  // Jardin
  n('p_pf_out', 6.75, 0, -0.6, 'jardin', 'jardin'),
  n('jar_c', 9.6, 0, 0.6, 'jardin', 'jardin'),
  n('jar_bal', 9.0, 0, -0.75, 'jardin', 'jardin'),
  n('jar_bac', 8.2, 0, 0.45, 'jardin', 'jardin'),
  n('jar_pot', 11.2, 0, -0.15, 'jardin', 'jardin'),
  n('jar_pot_d', 13.75, 0, -0.4, 'jardin', 'jardin'),
  n('jar_portillon_in', 13.75, 0, 0.5, 'jardin', 'jardin'),
  n('jar_avant', 9.6, 0, 2.6, 'jardin', 'jardin'),
  n('jar_portillon_out', 14.8, 0, 0.5, 'jardin', 'jardin'),
  // Devant la maison (porte d'entrée → jardin)
  n('ext_porte', -6.75, 0, -0.3, 'jardin', 'jardin'),
  n('ext_avant_g', -7.0, 0, 2.8, 'jardin', 'jardin'),
  n('ext_avant_d', 7.0, 0, 2.8, 'jardin', 'jardin'),
  // Chemin de l'école (à gauche) et de l'église (à droite)
  n('eco_1', -8.2, 0, 1.0, 'jardin', 'jardin'),
  n('eco_2', -12, 0, 1.8, 'jardin', 'jardin'),
  n('eco_3', -16, 0, 0.6, 'jardin', 'jardin'),
  n('eco_portail', -19.5, 0, -1.1, 'ecole_cour', 'ecole'),
  n('egl_1', 18, 0, -1, 'jardin', 'jardin'),
  n('egl_2', 23, 0, -4, 'jardin', 'jardin'),
  n('egl_parvis', 28.2, 0, -6.6, 'eglise', 'eglise'),
  // Étage
  n('coul_ch', 1.0, 2.8, -1.55, 'chambre'),
  n('ch_c', 1.6, 2.8, 0.15, 'chambre'),
  n('ch_lit', 3.3, 2.8, -0.45, 'chambre'),
  n('ch_arm', -1.2, 2.8, -0.7, 'chambre'),
  n('p_sdb_ch', -2.2, 2.8, 0.15, 'chambre'),
  n('sdb_c', -4.0, 2.8, 0.25, 'sdb'),
  n('sdb_lav', -4.75, 2.8, -0.45, 'sdb'),
];

const e = (a: string, b: string, type: EdgeType = 'walk'): NavEdge => ({ a, b, type });

export const NAV_EDGES: readonly NavEdge[] = [
  e('ent_c', 'ent_porte'),
  e('ent_porte', 'ext_porte', 'door'),
  e('ent_c', 'p_ent_cui', 'door'),
  e('p_ent_cui', 'cui_c', 'door'),
  e('cui_c', 'cui_g'),
  e('cui_g', 'cui_derriere'),
  e('cui_c', 'cui_tour'),
  e('cui_tour', 'cui_dr'),
  e('cui_dr', 'coul_cui'),
  e('coul_cui', 'cui_chaise_d'),
  e('cui_tour', 'p_cui_sal', 'door'),
  e('cui_dr', 'p_cui_sal', 'door'),
  e('p_cui_sal', 'sal_c', 'door'),
  e('sal_c', 'sal_f'),
  e('sal_f', 'p_pf_in'),
  e('sal_c', 'p_pf_in'),
  e('p_pf_in', 'p_pf_out', 'door'),
  e('p_pf_out', 'jar_c'),
  e('p_pf_out', 'jar_bal'),
  e('p_pf_out', 'jar_bac'),
  e('jar_c', 'jar_bal'),
  e('jar_c', 'jar_bac'),
  e('jar_c', 'jar_pot'),
  // Le potager (x 11,3→13,3, z 0,2→1,4) se contourne par l'arrière.
  e('jar_pot', 'jar_pot_d'),
  e('jar_pot_d', 'jar_portillon_in'),
  e('jar_portillon_in', 'jar_portillon_out', 'door'),
  e('jar_portillon_out', 'egl_1', 'chemin'),
  e('egl_1', 'egl_2', 'chemin'),
  e('egl_2', 'egl_parvis', 'chemin'),
  e('ext_porte', 'eco_1', 'chemin'),
  e('eco_1', 'eco_2', 'chemin'),
  e('eco_2', 'eco_3', 'chemin'),
  e('eco_3', 'eco_portail', 'chemin'),
  e('ext_porte', 'ext_avant_g', 'chemin'),
  e('ext_avant_g', 'ext_avant_d', 'chemin'),
  // Le bac à sable (x 7,6→8,8, z 0,8→2,0) se contourne par l'avant.
  e('ext_avant_d', 'jar_avant', 'chemin'),
  e('jar_avant', 'jar_c'),
  // Porte de « coulisse » : on entre dans le mur du fond en bas, on ressort en haut (≈ 1,5 s)
  e('coul_cui', 'coul_ch', 'coulisse'),
  e('coul_ch', 'ch_c'),
  e('ch_c', 'ch_lit'),
  e('ch_c', 'ch_arm'),
  e('ch_c', 'p_sdb_ch', 'door'),
  e('ch_arm', 'p_sdb_ch'),
  e('p_sdb_ch', 'sdb_c', 'door'),
  e('sdb_c', 'sdb_lav'),
];

/** Coût d'une arête de coulisse (en « unités de marche ») : 1,5 s à 1 u/s, plus l'ouverture de porte. */
export const COULISSE_COST = 3;

export type AnchorId =
  | 'ch.lit_assis'
  | 'ch.dodo'
  | 'ch.bord_lit'
  | 'ch.armoire'
  | 'ch.miroir'
  | 'ch.cachette'
  | 'cui.chaise'
  | 'cui.evier'
  | 'sal.tapis'
  | 'sal.fauteuil'
  | 'sal.porte'
  | 'sdb.lavabo'
  | 'sdb.bain'
  | 'sdb.bord_bain'
  | 'ent.patere'
  | 'ent.porte'
  | 'jar.balancoire'
  | 'jar.potager'
  | 'jar.bac_sable';

/** Point d'approche d'une ancre : nœud du graphe + point au sol d'où le lapin monte sur l'assise. */
export interface Approach {
  node: string;
  standPos: V3;
}

/**
 * Ancre du lapin.
 * CONVENTION : `pos` = position de `root` pendant l'activité.
 *  - stand / sitFloor : root au sol (y du sol, du tapis ou du sable) ;
 *  - sit / stool / sitBed : root posé SUR la surface d'assise (y = dessus de l'assise, du marchepied, du matelas) ;
 *    `seatHeight` = hauteur de cette surface au-dessus du sol de la pièce ;
 *  - lieBack : root calculé à partir du centre de la tête `headPos` et de l'inclinaison `rotX`
 *    (tête à HEAD_HEIGHT = 0,84 au-dessus de root quand il est debout).
 * `approaches` : points d'arrivée possibles (findPath prend le moins coûteux) ; la montée sur l'assise
 * (de `standPos` à `pos`) est faite par le clip d'entrée.
 */
export interface AnchorDef {
  pos: V3;
  rotY: number;
  room: RoomId;
  posture: Posture;
  /** Hauteur de l'assise au-dessus du sol de la pièce (0 debout ou assis par terre). */
  seatHeight: number;
  approaches: readonly Approach[];
  /** Plan de caméra conseillé. */
  shot: string;
  /** Inclinaison du corps autour de x (adossé, couché). */
  rotX?: number;
  /** Centre de la tête (ancres couchées). */
  headPos?: V3;
  /**
   * Orientation par rapport à la caméra de son plan : face (±60°), profil (miroir, porte)
   * ou ¾ dos (évier, ≤ 5 s, tête tournée vers la caméra).
   */
  facing: 'camera' | 'profil' | 'dos34';
  /** Objet du décor auquel attacher root (balançoire : le siège bouge). */
  parent?: string;
  /** Hauteur du saut pour y monter et en descendre, s'il faut passer par-dessus un rebord. */
  leap?: number;
}

/** Hauteur du centre de la tête au-dessus de root (lapin debout). */
export const HEAD_HEIGHT = 0.84;

/** Position de root d'un lapin couché, à partir du centre de sa tête et de l'inclinaison du corps. */
export function lyingRoot(head: V3, rotX: number): V3 {
  // Rotation autour de x du vecteur (0, HEAD_HEIGHT, 0) : (0, h·cos a, h·sin a)
  return [head[0], head[1] - HEAD_HEIGHT * Math.cos(rotX), head[2] - HEAD_HEIGHT * Math.sin(rotX)];
}

const DODO_HEAD: V3 = [4.3, 3.68, -1.55];
const DODO_ROTX = -1.0;
const BORD_LIT: Approach = { node: 'ch_lit', standPos: [3.4, 2.8, -0.5] };
const at = (node: string, x: number, y: number, z: number): Approach => ({ node, standPos: [x, y, z] });

export const ANCHOR_DEFS: Readonly<Record<AnchorId, AnchorDef>> = {
  'ch.dodo': {
    pos: lyingRoot(DODO_HEAD, DODO_ROTX), rotY: 0, room: 'chambre', posture: 'lieBack', seatHeight: 0.55,
    approaches: [BORD_LIT], shot: 'NUIT', rotX: DODO_ROTX, headPos: DODO_HEAD, facing: 'camera',
  },
  'ch.lit_assis': {
    pos: [4.3, 3.36, -1.4], rotY: 0, room: 'chambre', posture: 'sitBed', seatHeight: 0.56,
    approaches: [BORD_LIT], shot: 'CHAMBRE_LIT', rotX: -0.15, facing: 'camera',
  },
  'ch.bord_lit': {
    pos: [3.4, 2.8, -0.5], rotY: 0, room: 'chambre', posture: 'stand', seatHeight: 0,
    approaches: [BORD_LIT], shot: 'CHAMBRE_LIT', facing: 'camera',
  },
  'ch.armoire': {
    pos: [-1.2, 2.8, -1.0], rotY: 0, room: 'chambre', posture: 'stand', seatHeight: 0,
    approaches: [at('ch_arm', -1.2, 2.8, -1.0)], shot: 'CHAMBRE_ARMOIRE', facing: 'camera',
  },
  'ch.miroir': {
    pos: [-0.1, 2.8, -0.9], rotY: 2.3, room: 'chambre', posture: 'stand', seatHeight: 0,
    approaches: [at('ch_arm', -0.1, 2.8, -0.9)], shot: 'CHAMBRE_ARMOIRE', facing: 'profil',
  },
  'ch.cachette': {
    pos: [-0.75, 2.8, -1.4], rotY: 0, room: 'chambre', posture: 'stand', seatHeight: 0,
    approaches: [at('ch_arm', -0.75, 2.8, -1.4)], shot: 'CHAMBRE_ARMOIRE', facing: 'camera',
  },
  'cui.chaise': {
    pos: [-0.2, 0.55, -1.35], rotY: 0, room: 'cuisine', posture: 'sit', seatHeight: 0.55,
    // On grimpe sur la chaise par le côté gauche (depuis l'évier) ou droit (depuis la coulisse).
    approaches: [at('cui_derriere', -0.66, 0, -1.3), at('cui_chaise_d', 0.26, 0, -1.3)],
    shot: 'CUISINE_TABLE', facing: 'camera',
  },
  'cui.evier': {
    pos: [-1.8, 0, -1.0], rotY: -2.4, room: 'cuisine', posture: 'stand', seatHeight: 0,
    approaches: [at('cui_g', -1.8, 0, -1.0)], shot: 'CUISINE_TABLE', facing: 'dos34',
  },
  'sal.tapis': {
    pos: [3.2, 0.02, 0.15], rotY: 0, room: 'salon', posture: 'sitFloor', seatHeight: 0.02,
    approaches: [at('sal_c', 3.2, 0, 0.15)], shot: 'SALON_TAPIS', facing: 'camera',
  },
  'sal.fauteuil': {
    pos: [4.7, 0.42, -1.1], rotY: -0.45, room: 'salon', posture: 'sit', seatHeight: 0.42,
    approaches: [at('sal_f', 4.3, 0, -0.55)], shot: 'SALON_FAUTEUIL', facing: 'camera',
  },
  'sal.porte': {
    // Près de la porte-fenêtre du jardin (et pas derrière la plante) : il y met et retire son bonnet d'hiver.
    pos: [4.85, 0, -0.2], rotY: 0, room: 'salon', posture: 'stand', seatHeight: 0,
    approaches: [at('sal_f', 4.85, 0, -0.2), at('p_pf_in', 4.85, 0, -0.2)], shot: 'SALON_TAPIS', facing: 'camera',
  },
  'sdb.lavabo': {
    // Sur le marchepied (dessus à 0,25), tourné vers le lavabo du mur gauche mais de ¾ vers la caméra.
    pos: [-5.2, 3.05, -0.9], rotY: -0.55, room: 'sdb', posture: 'stool', seatHeight: 0.25,
    approaches: [at('sdb_lav', -4.75, 2.8, -0.6)], shot: 'SDB_LAVABO', facing: 'camera',
  },
  'sdb.bain': {
    // Assis dans l'eau jusqu'au ventre, face à la caméra (baignoire : BAIGNOIRE dans house/rooms/sdb.ts).
    pos: [-3.55, 3.13, -1.52], rotY: 0, room: 'sdb', posture: 'sit', seatHeight: 0.33,
    approaches: [at('sdb_c', -3.55, 2.8, -0.75)], shot: 'SDB_BAIN', facing: 'camera', leap: 0.58,
  },
  'sdb.bord_bain': {
    pos: [-3.55, 2.8, -0.75], rotY: 0, room: 'sdb', posture: 'stand', seatHeight: 0,
    approaches: [at('sdb_c', -3.55, 2.8, -0.75)], shot: 'SDB_BAIN', facing: 'camera',
  },
  'ent.patere': {
    pos: [-4.8, 0, -1.35], rotY: 0, room: 'entree', posture: 'stand', seatHeight: 0,
    approaches: [at('ent_c', -4.8, 0, -1.35)], shot: 'ENTREE', facing: 'camera',
  },
  'ent.porte': {
    pos: [-5.5, 0, -0.3], rotY: -Math.PI / 2, room: 'entree', posture: 'stand', seatHeight: 0,
    approaches: [at('ent_porte', -5.5, 0, -0.3)], shot: 'ENTREE', facing: 'profil',
  },
  'jar.balancoire': {
    // Assise du siège à y 0,45 sous le pivot (9,0 ; 2,0 ; −1,6) : attacher root à parts.balancoire_siege.
    pos: [9.0, 0.45, -1.6], rotY: 0, room: 'jardin', posture: 'sit', seatHeight: 0.45,
    approaches: [at('jar_bal', 9.0, 0, -0.95)], shot: 'JARDIN_BALANCOIRE', facing: 'camera', parent: 'balancoire_siege',
  },
  'jar.potager': {
    pos: [12.3, 0, -0.1], rotY: 0, room: 'jardin', posture: 'stand', seatHeight: 0,
    approaches: [at('jar_pot', 12.3, 0, -0.1)], shot: 'JARDIN', facing: 'camera',
  },
  'jar.bac_sable': {
    pos: [8.2, 0.1, 1.4], rotY: 0, room: 'jardin', posture: 'sitFloor', seatHeight: 0.1,
    approaches: [at('jar_bac', 8.2, 0, 0.6)], shot: 'JARDIN', facing: 'camera',
  },
};

export const ANCHOR_IDS = Object.keys(ANCHOR_DEFS) as AnchorId[];

/** Chemin de l'école (porte d'entrée → portail de l'école) et de l'église (porte-fenêtre → parvis). */
export const P_ECOLE: readonly V3[] = [
  [-6.4, 0, -0.3],
  [-8.2, 0, 1.0],
  [-12, 0, 1.8],
  [-16, 0, 0.6],
  [-19.5, 0, -1.1],
];
export const P_EGLISE: readonly V3[] = [
  [6.6, 0, -0.6],
  [9.6, 0, -0.25],
  [11.2, 0, -0.55],
  [13.4, 0, -0.45],
  [14.2, 0, 0.5],
  [18, 0, -1],
  [23, 0, -4],
  [28.2, 0, -6.6],
];

/** Emplacements réservés (laissés libres) pour l'école et l'église. */
export const SITES = {
  ecole: { pos: [-25, 0, -6] as V3, rotY: 0.35, radius: 7 },
  eglise: { pos: [24, 0, -8] as V3, rotY: -0.35, radius: 7 },
} as const;

/** Pièce contenant un point (null hors de la maison et du jardin). */
export function roomAt(p: V3): keyof typeof ROOM_BOUNDS | null {
  for (const [id, b] of Object.entries(ROOM_BOUNDS) as [keyof typeof ROOM_BOUNDS, Box3][]) {
    if (
      p[0] >= b.min[0] - 1e-6 && p[0] <= b.max[0] + 1e-6 &&
      p[1] >= b.min[1] - 1e-6 && p[1] <= b.max[1] + 1e-6 &&
      p[2] >= b.min[2] - 1e-6 && p[2] <= b.max[2] + 1e-6
    ) return id;
  }
  return null;
}
