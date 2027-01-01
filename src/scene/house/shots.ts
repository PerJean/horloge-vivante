import type { Shot } from '../contracts';

/**
 * Plans de caméra de la maison et du jardin (docs/conception.md §4), réglés en regardant les captures
 * avec une capsule de 1,15 u posée à l'ancre.
 *   center : centre du rectangle cadré ; w × h : taille du rectangle (u) ;
 *   yaw : degrés autour de y (0 = de face, + = caméra décalée vers +x) ; pitch : degrés vers le bas.
 */
const SHOTS = {
  /** Toute la maison (plan d'ensemble). */
  MAISON: { center: [0, 4.3, 0.6], w: 15.6, h: 10.4, yaw: 0, pitch: 8 },
  ENTREE: { center: [-4.8, 1.25, -0.4], w: 3.0, h: 2.7, yaw: 12, pitch: 8 },
  CUISINE: { center: [-1.0, 1.25, -0.5], w: 5.2, h: 2.9, yaw: 0, pitch: 10 },
  CUISINE_TABLE: { center: [-0.2, 1.1, -0.6], w: 3.0, h: 2.2, yaw: 0, pitch: 16 },
  CUISINE_SEUL: { center: [-0.2, 1.15, -0.8], w: 2.3, h: 1.75, yaw: 0, pitch: 14 },
  SALON: { center: [3.8, 1.25, -0.5], w: 4.4, h: 2.9, yaw: -6, pitch: 10 },
  SALON_TAPIS: { center: [3.2, 0.7, 0.2], w: 2.6, h: 1.8, yaw: 0, pitch: 22 },
  SALON_FAUTEUIL: { center: [4.6, 0.95, -0.95], w: 2.4, h: 1.7, yaw: -10, pitch: 12 },
  SDB: { center: [-4.1, 4.05, -0.5], w: 3.9, h: 2.7, yaw: 14, pitch: 10 },
  SDB_LAVABO: { center: [-5.25, 3.85, -0.9], w: 1.9, h: 1.45, yaw: 30, pitch: 8 },
  SDB_BAIN: { center: [-3.57, 3.785, -1.4], w: 2.27, h: 1.69, yaw: 6, pitch: 12 },
  CHAMBRE: { center: [1.9, 4.1, -0.4], w: 8.2, h: 2.9, yaw: 0, pitch: 10 },
  CHAMBRE_ARMOIRE: { center: [-0.6, 3.88, -0.9], w: 3.6, h: 2.3, yaw: 4, pitch: 9 },
  CHAMBRE_LIT: { center: [4.2, 3.9, -1.0], w: 3.2, h: 2.3, yaw: 0, pitch: 10 },
  NUIT: { center: [4.25, 3.98, -1.2], w: 2.7, h: 2.1, yaw: 0, pitch: 11 },
  /** La sieste : son visage, le doudou et toute la fenêtre aux rideaux tirés. */
  SIESTE: { center: [4.3, 4.12, -1.3], w: 1.75, h: 1.6, yaw: 0, pitch: 12 },
  JARDIN: { center: [10.3, 1.3, 0], w: 8.5, h: 4.6, yaw: -12, pitch: 10 },
  JARDIN_BALANCOIRE: { center: [9.0, 1.2, -1.4], w: 3.0, h: 2.4, yaw: -8, pitch: 6 },
  JARDIN_POTAGER: { center: [12.25, 0.72, 0.1], w: 2.6, h: 1.75, yaw: -6, pitch: 15 },
  JARDIN_SABLE: { center: [8.2, 0.65, 1.35], w: 2.8, h: 1.9, yaw: -6, pitch: 18 },
  /** Plan large d'introduction : l'île, l'école à gauche, l'église à droite. */
  WIDE_ILE: { center: [1.5, 3, -4], w: 66, h: 24, yaw: 0, pitch: 18 },
} satisfies Record<string, Shot>;

export type HouseShotId = keyof typeof SHOTS;
export const HOUSE_SHOTS: Readonly<Record<HouseShotId, Shot>> = SHOTS;
