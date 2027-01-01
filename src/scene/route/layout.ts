/**
 * Plan de la SORTIE (données pures, sans three) : la place de la voiture à la maison, l'allée qu'elle
 * suit, et le bout de route où se passe toute sortie, quel que soit le lieu.
 *
 * Le bout de route est posé en mer, derrière l'île : depuis son plan on ne voit que la route, les collines
 * et le ciel. La voiture n'y avance pas, c'est le paysage qui défile. Repère local : +z = l'avant.
 */
import { anchorToWorld, toWorld, type LocalAnchor, type Site, type V3 } from '../village/layout';

export const ROUTE_SITE: Readonly<Site> = { pos: [0, 0, -40], rotY: -0.7 };

/** Allée devant la maison, à gauche : la voiture part vers nous et revient par l'arrière. */
export const ALLEE = { x: -10.9, arrivee: -8.6, place: -2.2, depart: 4.2 } as const;

/** Assise du conducteur (repère de la voiture). */
export const SIEGE: V3 = [0, 0.42, -0.06];
/** Hauteur du saut pour passer par-dessus la portière. */
export const SAUT = 0.5;

/** Où il descend à la maison : à côté de la portière, côté porte d'entrée. */
export const PORTIERE: V3 = [ALLEE.x + 1.05, 0, ALLEE.place];

/** De l'entrée (ancre ent.porte) à la portière. */
export const P_VOITURE: readonly V3[] = [
  [-5.5, 0, -0.3],
  [-6.75, 0, -0.3],
  [-8.2, 0, -0.9],
  PORTIERE,
];

const LOCAL: Readonly<Record<string, LocalAnchor>> = {
  'rte.volant': { pos: SIEGE, rotY: 0, room: 'route', posture: 'sit' },
  /** La nuit, même siège, voiture arrêtée : il dort. */
  'rte.dodo': { pos: SIEGE, rotY: 0, room: 'route', posture: 'sit' },
  /** Arrivé : debout à côté de la voiture, face à nous. */
  'rte.arret': { pos: [1.9, 0, -0.45], rotY: 0.75, room: 'route', posture: 'stand' },
};

export const ROUTE_ANCHORS: Readonly<Record<string, LocalAnchor>> = Object.fromEntries(
  Object.entries(LOCAL).map(([k, a]) => [k, anchorToWorld(ROUTE_SITE, a)]),
);
/** D'où il monte en voiture, sur la route. */
export const ROUTE_PORTIERE: V3 = toWorld(ROUTE_SITE, [1.1, 0, 0]);

const [sx, , sz] = ROUTE_SITE.pos;
export const ROUTE_SHOTS: Readonly<Record<string, { center: V3; w: number; h: number; yaw: number; pitch: number }>> = {
  ROUTE_VOITURE: { center: [sx, 1.45, sz], w: 3.3, h: 3.15, yaw: 0, pitch: 8 },
  ROUTE_ARRET: { center: [sx + 0.55, 1.45, sz], w: 4.1, h: 3.15, yaw: 0, pitch: 8 },
  /** Départ et retour devant la maison. */
  ROUTE_MAISON: { center: [-9.9, 1.4, -1.6], w: 4.6, h: 3.6, yaw: 8, pitch: 12 },
};
