import { POSES, pose } from '../poses';
import type { ClipDef, Pose } from '../types';

/**
 * Manger à la cuillère, assis à table (ancre `cui.chaise`, posture `sit`, root sur l'assise).
 * Cuillère dans la main droite ; le bol est un objet de la maison posé sur la table, devant le lapin.
 * Cycle de 6 s : plonge la cuillère, la porte à la bouche (bouche ouverte), mâche (bouche « chew »),
 * yeux ∩ de contentement, pieds qui se balancent sous la table.
 *
 * Événements : `plonge` (la cuillère entre dans le bol), `bouchee` (la cuillère est dans la bouche).
 */

/** Patte gauche posée sur le bord de la table. */
const leftPawOnTable: Pose = { armL: { r: [-0.55, 0, -0.1] }, forearmL: { r: [-0.5, 0, 0] } };

// Angles réglés numériquement (bout de la cuillère dans le bol, puis à la bouche ; voir docs/api-animation.md).
const rest = pose(leftPawOnTable, { armR: { r: [-0.2, 0.6, -0.1] }, forearmR: { r: [0.1, 0.6, 0] } });
/** Cuillère dans le bol (posé sur la table, devant la patte droite). */
const dip = pose(leftPawOnTable, {
  head: { r: [0.18, 0, 0] },
  armR: { r: [-0.12, 1.58, -0.55], p: [0.03, -0.01, 0.04] },
  forearmR: { r: [0.05, 1.63, 0] },
});
/** La cuillère remonte, pleine. */
const scoop = pose(leftPawOnTable, {
  head: { r: [0.12, 0, 0] },
  armR: { r: [-0.44, -0.3, 0.52], p: [0.02, 0, 0] },
  forearmR: { r: [0.77, 0.09, 0] },
});
/** Cuillère à la bouche : la patte, devant le menton, vise la bouche. */
const mouth = pose(leftPawOnTable, {
  armR: { r: [-1.1, -0.25, 0.58], p: [0.02, 0.01, 0.05] },
  forearmR: { r: [0.56, 0.68, 0] },
});

/** Cuillère tenue dans la patte droite (prise réglée avec les poses ci-dessus). */
export const SPOON_PROP = { name: 'cuillere', socket: 'handR', rot: [0.96, 1.61, 1.54] } as const satisfies NonNullable<ClipDef['props']>[number];

/** Poses de la cuillère (pour les autres clips de repas : la cuillère reste dans la patte). */
export const SPOON_POSES = { rest, dip, scoop, mouth, leftPawOnTable } as const;

export const eatSpoon: ClipDef = {
  name: 'eatSpoon',
  duration: 6,
  loop: true,
  base: POSES.sitTable,
  keys: [
    { t: 0, pose: rest },
    { t: 0.9, pose: dip },
    { t: 1.3, pose: scoop, ease: 'outQuad' },
    { t: 2.1, pose: mouth, ease: 'inOutCubic' },
    { t: 2.45, pose: pose(mouth, { head: { r: [0.04, 0, 0] } }) },
    { t: 3.1, pose: pose(rest, { head: { r: [0.03, 0.05, 0.05] } }) },
    { t: 5.2, pose: pose(rest, { head: { r: [0.02, -0.04, -0.04] } }) },
  ],
  osc: [
    // Pieds qui se balancent sous la table.
    { joint: 'legL', ch: 'r', axis: 0, amp: 0.12, freq: 0.8 },
    { joint: 'legR', ch: 'r', axis: 0, amp: 0.12, freq: 0.8, phase: Math.PI },
    // Petit hochement en mâchant.
    { joint: 'head', ch: 'r', axis: 0, amp: 0.03, freq: 1.6, from: 2.6, to: 5.4, fade: 0.3 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'chew' },
    { t: 0.6, mouth: 'smile' },
    { t: 1.75, mouth: 'open' },
    { t: 2.4, mouth: 'chew' },
    { t: 3.0, eyes: 'happy' },
    { t: 4.3, eyes: 'open' },
  ],
  events: [
    { t: 1.2, name: 'plonge' },
    { t: 2.3, name: 'bouchee' },
  ],
  exitAt: [0],
  props: [SPOON_PROP],
};
