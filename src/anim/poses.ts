import type { Posture } from '../scene/contracts';
import { composePose } from './compile';
import type { Pose } from './types';

/**
 * Bibliothèque de poses (décalages par rapport au repos ; voir docs/api-animation.md).
 *
 * CONVENTION DE PLACEMENT (identique à core/nav/layout.ts) :
 *  - `stand`, `sitFloor` : root au sol ;
 *  - `sit`, `stool`, `sitBed` : root posé SUR la surface (assise de chaise à 0,55, marchepied, matelas) :
 *    les fesses du lapin touchent y = 0 du repère de root ;
 *  - `lieBack` : root est INCLINÉ par l'ancre (root.rotation.x = rotX, ex. −1,0 dans le lit) et placé
 *    de sorte que le centre de la tête tombe sur l'oreiller (lyingRoot). La pose elle-même ne couche
 *    pas le corps : elle allonge les jambes, pose les pattes sur la couette, étale les oreilles et
 *    tourne le visage vers la caméra. Utiliser `placeAtAnchor` (anim/place.ts).
 *
 * Repères utiles (lapin héros, échelle 1) :
 *  - bras : r.x < 0 → bras vers l'avant ; armL r.z > 0 / armR r.z < 0 → bras écarté puis levé
 *    (≈ +2,4 = bras au-dessus de la tête) ; avant-bras r.x < 0 → coude plié vers l'avant ;
 *  - jambes : r.x < 0 → jambe vers l'avant (−1,4 ≈ horizontale) ; legL r.z > 0 → écartée ;
 *  - tête : r.x > 0 → menton baissé ; r.y > 0 → regarde vers sa gauche (+x) ; r.z > 0 → penchée vers sa droite ;
 *  - oreilles : earX1 r.x < 0 → en arrière ; earL1 r.z < 0 / earR1 r.z > 0 → écartées ;
 *    earX2 r.x > 0 → pointe pliée vers l'avant.
 */

/** Fusion additive de poses (alias lisible de composePose). */
export function pose(...parts: (Pose | undefined)[]): Pose {
  return composePose(...parts);
}

const stand: Pose = {};

/** Assis sur une chaise (root sur l'assise) : jambes vers l'avant, coussinets vers la caméra. */
const sit: Pose = {
  hips: { r: [-0.06, 0, 0], p: [0, 0.005, -0.02] },
  chest: { r: [0.07, 0, 0] },
  legL: { r: [-1.32, 0, 0.16], p: [0.01, 0.03, 0.12] },
  legR: { r: [-1.32, 0, -0.16], p: [-0.01, 0.03, 0.12] },
  footL: { r: [-0.1, 0, 0.05] },
  footR: { r: [-0.1, 0, -0.05] },
  armL: { r: [-0.45, 0, -0.12] },
  armR: { r: [-0.45, 0, 0.12] },
  forearmL: { r: [-0.35, 0, 0] },
  forearmR: { r: [-0.35, 0, 0] },
  tail: { r: [0.4, 0, 0] },
};

/** Assis à table (root sur l'assise) : jambes qui pendent sous la table (les pieds ne la traversent pas). */
const sitTable: Pose = {
  hips: { r: [-0.02, 0, 0], p: [0, 0.005, -0.02] },
  chest: { r: [0.09, 0, 0] },
  legL: { r: [-0.8, 0, 0.12], p: [0.01, 0.02, 0.1] },
  legR: { r: [-0.8, 0, -0.12], p: [-0.01, 0.02, 0.1] },
  footL: { r: [0.35, 0, 0] },
  footR: { r: [0.35, 0, 0] },
  armL: { r: [-0.55, 0, -0.1] },
  armR: { r: [-0.55, 0, 0.1] },
  forearmL: { r: [-0.5, 0, 0] },
  forearmR: { r: [-0.5, 0, 0] },
  tail: { r: [0.4, 0, 0] },
};

/** Assis par terre (root au sol) : jambes allongées devant, pattes sur les genoux. */
const sitFloor: Pose = {
  hips: { r: [-0.1, 0, 0], p: [0, -0.012, 0] },
  body: { s: [1.03, 0.96, 1.03] },
  chest: { r: [0.08, 0, 0] },
  legL: { r: [-1.45, 0, 0.22], p: [0.01, -0.07, 0.1] },
  legR: { r: [-1.45, 0, -0.22], p: [-0.01, -0.07, 0.1] },
  footL: { r: [0.1, 0, 0.1] },
  footR: { r: [0.1, 0, -0.1] },
  armL: { r: [-0.55, 0, -0.08] },
  armR: { r: [-0.55, 0, 0.08] },
  forearmL: { r: [-0.25, 0, 0] },
  forearmR: { r: [-0.25, 0, 0] },
  tail: { r: [0.5, 0, 0] },
};

/** Assis dans le lit contre l'oreiller (root sur le matelas, ancre rotX ≈ −0,15) : jambes sous la couette. */
const sitBed: Pose = {
  hips: { r: [-0.04, 0, 0], p: [0, -0.01, 0] },
  chest: { r: [0.1, 0, 0] },
  head: { r: [0.06, 0, 0] },
  legL: { r: [-1.5, 0, 0.12], p: [0, -0.07, 0.1] },
  legR: { r: [-1.5, 0, -0.12], p: [0, -0.07, 0.1] },
  footL: { r: [0.15, 0, 0] },
  footR: { r: [0.15, 0, 0] },
  armL: { r: [-0.7, 0, -0.25] },
  armR: { r: [-0.7, 0, 0.25] },
  forearmL: { r: [-0.55, 0, 0] },
  forearmR: { r: [-0.55, 0, 0] },
};

/**
 * Couché sur le dos (root incliné par l'ancre, rotX ≈ −1,0) : jambes tendues, pattes sur la couette,
 * oreilles étalées sur l'oreiller, visage tourné vers la caméra (~35°), yeux fermés.
 */
const lieBack: Pose = {
  chest: { r: [0.04, 0, 0] },
  neck: { r: [0.18, 0, 0] },
  head: { r: [0.42, 0.12, 0.1] },
  legL: { r: [-0.12, 0, 0.06] },
  legR: { r: [-0.12, 0, -0.06] },
  footL: { r: [-0.75, 0, 0.1] },
  footR: { r: [-0.75, 0, -0.1] },
  armL: { r: [-0.75, 0, -0.32] },
  armR: { r: [-0.75, 0, 0.32] },
  forearmL: { r: [-0.6, 0, 0] },
  forearmR: { r: [-0.6, 0, 0] },
  earL1: { r: [-0.9, 0, -0.6] },
  earR1: { r: [-0.9, 0, 0.6] },
  earL2: { r: [-0.35, 0, 0] },
  earR2: { r: [0.05, 0, 0] },
  tail: { s: [0.85, 0.85, 0.85] },
  face: { eyes: 'closed', mouth: 'smile' },
};

/** Debout sur le marchepied (root sur le marchepied) : légèrement penché vers le lavabo. */
const stool: Pose = {
  chest: { r: [0.06, 0, 0] },
  head: { r: [0.04, 0, 0] },
};

/** Coucou de la patte droite (le va-et-vient est un oscillateur du clip `wave`). */
const wave: Pose = {
  chest: { r: [0, 0.08, 0.05] },
  head: { r: [-0.04, 0.06, 0.14] },
  armR: { r: [-0.5, 0, -1.35], p: [0, 0.03, 0.03] },
  forearmR: { r: [0, 0, -1.0] },
  armL: { r: [0, 0, 0.12] },
  earL1: { r: [0, 0, 0.08] },
  face: { eyes: 'happy', mouth: 'open' },
};

/** Grand bâillement : tête en arrière, bras qui s'ouvrent, bouche grande ouverte. */
const yawn: Pose = {
  chest: { r: [-0.14, 0, 0] },
  neck: { r: [-0.08, 0, 0] },
  head: { r: [-0.25, 0, 0.06] },
  armL: { r: [-0.35, 0, 0.75] },
  armR: { r: [-0.35, 0, -0.75] },
  forearmL: { r: [-1.1, 0, 0] },
  forearmR: { r: [-1.1, 0, 0] },
  earL1: { r: [-0.25, 0, -0.1] },
  earR1: { r: [-0.25, 0, 0.1] },
  face: { eyes: 'closed', mouth: 'yawn' },
};

/** Grand étirement : bras au-dessus de la tête, dos cambré, corps allongé. */
const stretch: Pose = {
  hips: { p: [0, 0.02, 0] },
  body: { s: [0.96, 1.07, 0.96] },
  chest: { r: [-0.16, 0, 0], p: [0, 0.015, 0] },
  head: { r: [-0.16, 0, 0] },
  armL: { r: [-0.15, 0, 1.75], p: [0, 0.035, 0] },
  armR: { r: [-0.15, 0, -1.75], p: [0, 0.035, 0] },
  forearmL: { r: [0, 0, 0.55] },
  forearmR: { r: [0, 0, -0.55] },
  earL1: { r: [0.15, 0, 0.12] },
  earR1: { r: [0.15, 0, -0.12] },
  footL: { r: [0.35, 0, 0] },
  footR: { r: [0.35, 0, 0] },
  face: { eyes: 'happy', mouth: 'open' },
};

/** Joie : bras ouverts, tête penchée, yeux ∩. */
const happy: Pose = {
  hips: { p: [0, 0.01, 0] },
  chest: { r: [-0.05, 0, 0] },
  head: { r: [-0.06, 0, 0.16] },
  armL: { r: [-0.35, 0, 0.85] },
  armR: { r: [-0.35, 0, -0.85] },
  forearmL: { r: [-0.4, 0, 0] },
  forearmR: { r: [-0.4, 0, 0] },
  earL1: { r: [0.08, 0, 0.1] },
  earR1: { r: [0.08, 0, -0.1] },
  tail: { r: [0.2, 0.3, 0] },
  face: { eyes: 'happy', mouth: 'open' },
};

/** Patte droite à la bouche (manger, brosser) : l'épaule avance un peu (tricherie invisible dans le corps rond). */
const pawToMouthR: Pose = {
  chest: { r: [0.08, -0.06, 0] },
  armR: { r: [-1.25, 0.25, 0.55], p: [0.05, 0.03, 0.07] },
  forearmR: { r: [-1.25, 0, 0] },
};

export const POSES = {
  stand,
  sit,
  sitTable,
  sitFloor,
  sitBed,
  lieBack,
  stool,
  wave,
  yawn,
  stretch,
  happy,
  pawToMouthR,
} as const satisfies Record<string, Pose>;

export type PoseName = keyof typeof POSES;

/** Pose de base d'une posture d'ancre. */
export function postureBase(p: Posture): Pose {
  return POSES[p];
}
