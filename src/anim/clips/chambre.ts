import { POSES, pose } from '../poses';
import type { V3 } from '../../scene/contracts';
import type { ClipDef, DriveContext, Pose } from '../types';
import { yawn } from './generic';

/**
 * Clips de la chambre (réveil, habits, pyjama, histoire, dodo).
 * Importer les clips génériques depuis './generic' (pas depuis './index' : import circulaire).
 *
 * Gestes nets et un peu exagérés (lisibles à 3 m). Les angles des pattes ont été réglés
 * numériquement (patte sur la joue, sur les yeux, vers le réveil) puis à l'œil sur les captures.
 * Les instants clés utiles à la mise en scène (scene/stages/chambre.ts) sont exportés : CH_T.
 */

// ───────────────────────────── Instants partagés avec la mise en scène ─────────────────────────────

/** Instants (s, dans le clip) que la mise en scène synchronise avec le décor. */
export const CH_T = {
  /** reveil_sonne : le réveil sonne de `ringFrom` à `boop` (la patte l'éteint). */
  ringFrom: 0.3,
  boop: 4.0,
  /** armoire_ouvre : les portes s'ouvrent entre ces deux instants. */
  doorsOpenFrom: 1.25,
  doorsOpenTo: 1.85,
  /** armoire_ferme : les portes se ferment entre ces deux instants. */
  doorsCloseFrom: 0.85,
  doorsCloseTo: 1.25,
  /** tada : réception du saut (étincelles). */
  tada: 1.0,
  /** doudou_trouve : il cesse de brandir le doudou et le serre contre lui (changement de prise). */
  doudouHug: 2.35,
  /** parent_lit : la patte tourne la page entre ces deux instants (clip de 8 s). */
  pageFrom: 6.9,
  pageTo: 7.8,
  /** parent_bisou : le livre se referme entre ces deux instants, puis le bisou. */
  bookCloseFrom: 0.1,
  bookCloseTo: 0.7,
  bisou: 1.7,
} as const;

// ───────────────────────────── Poses communes ─────────────────────────────

/** Pattes sur les joues (assis dans le lit) : « kawaii ». */
const cheeksBed: Pose = {
  armL: { r: [-1.2, 0.13, 0], p: [-0.02, 0.05, 0.04] },
  forearmL: { r: [-0.18, 0.39, 0] },
  armR: { r: [-1.2, -0.13, 0], p: [0.02, 0.05, 0.04] },
  forearmR: { r: [-0.18, -0.39, 0] },
};

/** Oreilles qui tombent (sommeil, fatigue). */
const earsDroop: Pose = {
  earL1: { r: [-0.18, 0, -0.12] },
  earR1: { r: [-0.18, 0, 0.12] },
  earL2: { r: [0.5, 0, 0] },
  earR2: { r: [0.5, 0, 0] },
};

/** Oreilles dressées (surprise, joie). */
const earsUp: Pose = {
  earL1: { r: [0.14, 0, 0.08] },
  earR1: { r: [0.14, 0, -0.08] },
  earL2: { r: [-0.12, 0, 0] },
  earR2: { r: [-0.12, 0, 0] },
};

// ───────────────────────────── RÉVEIL (assis dans le lit, base sitBed) ─────────────────────────────

/** Il somnole encore, assis contre l'oreiller : tête qui penche, oreilles molles. */
const doze: Pose = pose(earsDroop, {
  chest: { r: [0.1, 0, 0.04] },
  head: { r: [0.24, 0.12, -0.2] },
  armL: { r: [0.25, 0, 0.1] },
  armR: { r: [0.25, 0, -0.1] },
});

/** Sursaut : le dos se redresse, les bras s'ouvrent, les oreilles se dressent. */
const startle: Pose = pose(earsUp, {
  hips: { p: [0, 0.05, 0] },
  body: { s: [0.96, 1.06, 0.96] },
  chest: { r: [-0.12, 0, 0] },
  head: { r: [-0.14, 0, 0] },
  armL: { r: [0.1, 0, 1.1] },
  armR: { r: [0.1, 0, -1.1] },
  forearmL: { r: [-0.2, 0, 0] },
  forearmR: { r: [-0.2, 0, 0] },
});

/** Il glisse vers le bord du lit et tend la patte droite vers le réveil (sur la table de chevet). */
const leanClock: Pose = {
  hips: { p: [-0.3, 0, 0], r: [0, 0, 0.25] },
  chest: { r: [0, -0.2, 0.45] },
  head: { r: [0, -0.3, 0.1] },
  armR: { r: [-0.32, 0, -1.86], p: [-0.03, 0, 0] },
  forearmR: { r: [0.16, -1.87, 0] },
  armL: { r: [-0.2, 0, 0.7] },
  earL1: { r: [0.1, 0, 0.1] },
};

/** « Bip » : la patte appuie sur le réveil. */
const boopClock: Pose = pose(leanClock, { armR: { r: [0, 0, 0.14] }, head: { r: [0.06, 0, 0] } });

/** Le réveil sonne : il somnole, sursaute, se penche et l'éteint d'un « bip ». */
export const reveil_sonne: ClipDef = {
  name: 'reveil_sonne',
  duration: 7,
  loop: false,
  base: POSES.sitBed,
  keys: [
    { t: 0, pose: doze },
    { t: 1.6, pose: pose(doze, { head: { r: [0.04, 0, -0.04] } }) },
    { t: 1.85, pose: startle, ease: 'outBack' },
    { t: 2.5, pose: pose(startle, { head: { r: [0.04, -0.1, 0.06] } }) },
    { t: 3.5, pose: leanClock, ease: 'inOutCubic' },
    { t: CH_T.boop, pose: boopClock, ease: 'outQuad' },
    { t: 4.5, pose: leanClock },
    { t: 5.5, pose: { head: { r: [0.04, 0.08, 0.12] }, chest: { r: [0.04, 0, 0] } }, ease: 'inOutCubic' },
    { t: 7, pose: {} },
  ],
  osc: [
    // Tête qui dodeline en somnolant.
    { joint: 'head', ch: 'r', axis: 0, amp: 0.05, freq: 0.6, from: 0, to: 1.6, fade: 0.3 },
    // Tremblement de surprise.
    { joint: 'chest', ch: 'r', axis: 2, amp: 0.04, freq: 7, from: 1.85, to: 2.5, fade: 0.1 },
  ],
  faceKeys: [
    { t: 0, eyes: 'closed', mouth: 'smile' },
    { t: 1.8, eyes: 'wide', mouth: 'o' },
    { t: 2.7, eyes: 'open', mouth: 'o' },
    { t: 3.3, eyes: 'half', mouth: 'neutral' },
    { t: CH_T.boop, eyes: 'happy', mouth: 'smile' },
    { t: 5.2, eyes: 'half', mouth: 'smile' },
  ],
  events: [
    { t: 1.85, name: 'oreilles' },
    { t: CH_T.boop + 0.05, name: 'joie' },
  ],
  exitAt: [7],
  layers: { breath: 'awake', sway: false },
};

/** Il se frotte les yeux des deux pattes (petits ronds), tête baissée. */
export const frotte_yeux: ClipDef = {
  name: 'frotte_yeux',
  duration: 3.2,
  loop: false,
  base: POSES.sitBed,
  keys: [
    { t: 0, pose: {} },
    {
      t: 0.5,
      pose: pose(earsDroop, {
        chest: { r: [0.06, 0, 0] },
        head: { r: [0.16, 0, 0] },
        armL: { r: [-1.02, -0.39, -0.22], p: [-0.04, 0.09, 0.08] },
        forearmL: { r: [0.19, -0.24, 0] },
        armR: { r: [-1.02, 0.39, 0.22], p: [0.04, 0.09, 0.08] },
        forearmR: { r: [0.19, 0.24, 0] },
      }),
    },
    {
      t: 2.5,
      pose: pose(earsDroop, {
        chest: { r: [0.06, 0, 0] },
        head: { r: [0.14, 0, 0.06] },
        armL: { r: [-1.02, -0.39, -0.22], p: [-0.04, 0.09, 0.08] },
        forearmL: { r: [0.19, -0.24, 0] },
        armR: { r: [-1.02, 0.39, 0.22], p: [0.04, 0.09, 0.08] },
        forearmR: { r: [0.19, 0.24, 0] },
      }),
    },
    { t: 3.2, pose: {} },
  ],
  osc: [
    // Petits ronds des poings sur les yeux.
    { joint: 'armL', ch: 'r', axis: 2, amp: 0.14, freq: 2.6, from: 0.5, to: 2.5, fade: 0.2 },
    { joint: 'armL', ch: 'r', axis: 0, amp: 0.1, freq: 2.6, phase: Math.PI / 2, from: 0.5, to: 2.5, fade: 0.2 },
    { joint: 'armR', ch: 'r', axis: 2, amp: -0.14, freq: 2.6, from: 0.5, to: 2.5, fade: 0.2 },
    { joint: 'armR', ch: 'r', axis: 0, amp: 0.1, freq: 2.6, phase: Math.PI / 2, from: 0.5, to: 2.5, fade: 0.2 },
    { joint: 'head', ch: 'r', axis: 2, amp: 0.05, freq: 1.3, from: 0.5, to: 2.5, fade: 0.2 },
  ],
  faceKeys: [
    { t: 0, eyes: 'half', mouth: 'neutral' },
    { t: 0.4, eyes: 'closed', mouth: 'o' },
    { t: 2.7, eyes: 'half', mouth: 'smile' },
    { t: 3.0, eyes: 'open', mouth: 'smile' },
  ],
  exitAt: [3.2],
  layers: { breath: 'awake', sway: false },
};

/**
 * Bras tendus tout en haut (assis dans le lit). Les décalages compensent la pose de base sitBed
 * (bras r.x −0,7, avant-bras −0,55) pour que les bras montent bien droits au-dessus de la tête.
 */
const STRETCH_UP: Pose = pose(earsUp, {
  hips: { p: [0, 0.035, 0] },
  body: { s: [0.94, 1.09, 0.94] },
  chest: { r: [-0.2, 0, 0], p: [0, 0.02, 0] },
  neck: { r: [-0.06, 0, 0] },
  head: { r: [-0.2, 0, 0] },
  armL: { r: [0.6, 0, 2.75], p: [0, 0.04, 0] },
  armR: { r: [0.6, 0, -2.75], p: [0, 0.04, 0] },
  forearmL: { r: [0.55, 0, 0.15] },
  forearmR: { r: [0.55, 0, -0.15] },
});

/** Grand étirement dans le lit : il se ramasse, s'étire tout en haut en tremblotant, puis « ahhh ». Les rideaux s'ouvrent. */
export const etire_lit: ClipDef = {
  name: 'etire_lit',
  duration: 3.6,
  loop: false,
  base: POSES.sitBed,
  keys: [
    { t: 0, pose: {} },
    // Il se ramasse (anticipation), poings sous le menton.
    { t: 0.45, pose: pose(earsDroop, { chest: { r: [0.14, 0, 0] }, head: { r: [0.12, 0, 0] }, body: { s: [1.04, 0.95, 1.04] }, armL: { r: [-0.4, 0, -0.1] }, armR: { r: [-0.4, 0, 0.1] }, forearmL: { r: [-0.6, 0, 0] }, forearmR: { r: [-0.6, 0, 0] } }) },
    { t: 1.1, pose: STRETCH_UP, ease: 'outBack' },
    { t: 2.3, pose: pose(STRETCH_UP, { chest: { r: [-0.04, 0, 0.05] }, head: { r: [-0.04, 0, 0.06] } }) },
    // Les bras retombent sur les côtés : « ahhh ».
    { t: 2.85, pose: pose(earsUp, { armL: { r: [0.1, 0, 1.0] }, armR: { r: [0.1, 0, -1.0] }, head: { r: [-0.05, 0, 0.1] } }), ease: 'inOutCubic' },
    { t: 3.6, pose: {} },
  ],
  osc: [
    // Tremblote d'effort tout en haut.
    { joint: 'armL', ch: 'r', axis: 2, amp: 0.05, freq: 7, from: 1.15, to: 2.3, fade: 0.15 },
    { joint: 'armR', ch: 'r', axis: 2, amp: -0.05, freq: 7, from: 1.15, to: 2.3, fade: 0.15 },
    { joint: 'chest', ch: 'r', axis: 2, amp: 0.025, freq: 3.5, from: 1.15, to: 2.3, fade: 0.15 },
  ],
  faceKeys: [
    { t: 0, eyes: 'half', mouth: 'neutral' },
    { t: 0.4, eyes: 'closed', mouth: 'neutral' },
    { t: 1.0, eyes: 'closed', mouth: 'open' },
    { t: 2.6, eyes: 'happy', mouth: 'smile' },
  ],
  events: [
    { t: 1.1, name: 'oreilles' },
    { t: 2.9, name: 'joie' },
  ],
  exitAt: [3.6],
  layers: { breath: 'awake', sway: false },
};

/** Grand bâillement dans le lit. */
export const baille_lit: ClipDef = { ...yawn, name: 'baille_lit', base: POSES.sitBed };

/** Pattes sur les joues, il sourit à la caméra en dodelinant : bonjour ! */
export const sourire_matin: ClipDef = {
  name: 'sourire_matin',
  duration: 3.4,
  loop: false,
  base: POSES.sitBed,
  keys: [
    { t: 0, pose: {} },
    { t: 0.45, pose: pose(cheeksBed, earsUp, { head: { r: [-0.06, 0, 0.12] } }), ease: 'outBack' },
    { t: 2.7, pose: pose(cheeksBed, earsUp, { head: { r: [-0.06, 0, -0.12] } }) },
    { t: 3.4, pose: {} },
  ],
  osc: [
    { joint: 'head', ch: 'r', axis: 2, amp: 0.14, freq: 0.9, from: 0.45, to: 2.7, fade: 0.25 },
    { joint: 'chest', ch: 'r', axis: 2, amp: 0.05, freq: 0.9, from: 0.45, to: 2.7, fade: 0.25 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 0.35, eyes: 'happy', mouth: 'open' },
    { t: 3.0, eyes: 'open', mouth: 'smile' },
  ],
  events: [
    { t: 0.5, name: 'joie' },
    { t: 1.6, name: 'joie' },
  ],
  exitAt: [3.4],
  layers: { breath: 'awake', sway: false },
};

/** Réveillé, assis dans le lit : regarde la fenêtre, la caméra, se trémousse ; un petit bâillement. */
export const reveil_eveille: ClipDef = {
  name: 'reveil_eveille',
  duration: 16,
  loop: true,
  base: POSES.sitBed,
  keys: [
    { t: 0, pose: {} },
    { t: 1.2, pose: { head: { r: [-0.22, 0.42, 0.04] }, chest: { r: [0, 0.08, 0] } } },
    { t: 3.4, pose: { head: { r: [-0.24, 0.46, 0.08] }, chest: { r: [0, 0.08, 0] } } },
    { t: 4.4, pose: pose(earsUp, { head: { r: [0, 0, 0.16] } }) },
    { t: 6.6, pose: pose(earsUp, { head: { r: [0, 0, -0.14] }, armL: { r: [0, 0, 0.35] }, armR: { r: [0, 0, -0.35] } }) },
    { t: 8.4, pose: { head: { r: [0.04, -0.4, -0.06] }, chest: { r: [0, -0.08, 0] } } },
    { t: 10, pose: { head: { r: [0.06, -0.42, -0.08] }, chest: { r: [0, -0.08, 0] } } },
    { t: 11, pose: {} },
    { t: 12.2, pose: pose(POSES.yawn, { armL: { r: [0.2, 0, -0.3] }, armR: { r: [0.2, 0, 0.3] } }) },
    { t: 13.4, pose: pose(POSES.yawn, { armL: { r: [0.2, 0, -0.3] }, armR: { r: [0.2, 0, 0.3] }, head: { r: [0, 0, -0.06] } }) },
    { t: 14.4, pose: {} },
  ],
  osc: [
    // Il se trémousse de bonne humeur.
    { joint: 'chest', ch: 'r', axis: 2, amp: 0.07, freq: 1.6, from: 4.6, to: 7.4, fade: 0.3 },
    { joint: 'hips', ch: 'p', axis: 1, amp: 0.01, freq: 3.2, from: 4.6, to: 7.4, fade: 0.3 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 4.4, eyes: 'happy', mouth: 'open' },
    { t: 7.6, eyes: 'open', mouth: 'smile' },
    { t: 11.6, eyes: 'half', mouth: 'o' },
    { t: 12.2, eyes: 'closed', mouth: 'yawn' },
    { t: 13.6, eyes: 'half', mouth: 'o' },
    { t: 14.4, eyes: 'open', mouth: 'smile' },
  ],
  events: [
    { t: 4.6, name: 'joie' },
    { t: 13.6, name: 'oreilles' },
  ],
  exitAt: [0, 8.4],
  layers: { breath: 'awake' },
};

// ───────────────────────────── ARMOIRE (habits, pyjama ; debout) ─────────────────────────────

/** Cap du corps tourné vers l'armoire (¾ dos, côté miroir). */
const TO_WARDROBE = 2.8;
/** Cap du corps tourné vers le miroir (¾ face). */
const TO_MIRROR = 0.85;

/** Tourné vers l'armoire, les pattes levées vers les poignées. */
const reachDoors: Pose = {
  hips: { r: [0, TO_WARDROBE, 0], p: [0, 0.02, 0] },
  chest: { r: [0.1, 0, 0] },
  head: { r: [-0.2, 0, 0] },
  armL: { r: [-2.0, 0, 0.3] },
  armR: { r: [-2.0, 0, -0.3] },
  forearmL: { r: [-0.3, 0, 0] },
  forearmR: { r: [-0.3, 0, 0] },
  footL: { r: [0.3, 0, 0] },
  footR: { r: [0.3, 0, 0] },
};

/** Il tire : léger recul, sur la pointe des pieds. */
const pullDoors: Pose = pose(reachDoors, { hips: { p: [0, 0.01, 0.05] }, chest: { r: [-0.12, 0, 0] } });

/** Portes grandes ouvertes : les bras s'écartent en grand. */
const flingDoors: Pose = pose(earsUp, {
  hips: { r: [0, TO_WARDROBE, 0], p: [0, 0, 0.03] },
  chest: { r: [-0.1, 0, 0] },
  head: { r: [-0.12, 0, 0] },
  armL: { r: [-0.6, 0, 1.5] },
  armR: { r: [-0.6, 0, -1.5] },
  forearmL: { r: [-0.2, 0, 0] },
  forearmR: { r: [-0.2, 0, 0] },
});

/** Penché dans l'armoire (pour fouiller). */
const inside: Pose = {
  hips: { r: [0, TO_WARDROBE + 0.1, 0] },
  chest: { r: [0.35, 0, 0] },
  neck: { r: [0.1, 0, 0] },
  head: { r: [0.15, 0, 0] },
  armL: { r: [-1.3, 0, 0.3] },
  armR: { r: [-1.3, 0, -0.3] },
  forearmL: { r: [-0.4, 0, 0] },
  forearmR: { r: [-0.4, 0, 0] },
  tail: { r: [0.25, 0, 0] },
};

/** Il regarde par-dessus son épaule (vers la caméra) : « lequel ? ». */
const overShoulder: Pose = pose(inside, {
  chest: { r: [-0.25, -0.5, 0] },
  neck: { r: [-0.1, -0.5, 0] },
  head: { r: [-0.2, -0.8, 0.12] },
  armL: { r: [0.6, 0, 0] },
  armR: { r: [0.6, 0, 0] },
});

/** Fier, tourné vers le miroir, poings sur les hanches. */
const proud: Pose = pose(earsUp, {
  hips: { r: [0, TO_MIRROR, 0] },
  chest: { r: [-0.08, 0, 0] },
  head: { r: [-0.1, 0.3, 0.1] },
  armL: { r: [0.15, 0, 0.75] },
  armR: { r: [0.15, 0, -0.75] },
  forearmL: { r: [-0.3, 0, -1.3] },
  forearmR: { r: [-0.3, 0, 1.3] },
});

/** Ouvre l'armoire : se retourne d'un bond, attrape les poignées, tire, ouvre grand. */
export const armoire_ouvre: ClipDef = {
  name: 'armoire_ouvre',
  duration: 2.6,
  loop: false,
  keys: [
    { t: 0, pose: {} },
    { t: 0.22, pose: { hips: { p: [0, -0.03, 0] }, body: { s: [1.05, 0.94, 1.05] } } },
    { t: 0.45, pose: { hips: { r: [0, TO_WARDROBE * 0.55, 0], p: [0, 0.08, 0] } }, ease: 'outQuad' },
    { t: 0.7, pose: { hips: { r: [0, TO_WARDROBE, 0], p: [0, -0.02, 0] }, body: { s: [1.04, 0.95, 1.04] } }, ease: 'inQuad' },
    { t: 1.0, pose: reachDoors },
    { t: CH_T.doorsOpenFrom, pose: pullDoors },
    { t: 1.6, pose: flingDoors, ease: 'outBack' },
    { t: 2.1, pose: flingDoors },
    { t: 2.6, pose: inside },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 0.3, eyes: 'happy', mouth: 'open' },
    { t: 1.0, eyes: 'open', mouth: 'o' },
    { t: 1.6, eyes: 'wide', mouth: 'open' },
  ],
  events: [{ t: 1.6, name: 'oreilles' }],
  exitAt: [2.6],
  layers: { breath: 'awake', sway: false },
};

/** Fouille dans l'armoire (les pattes s'agitent, la queue frétille), puis regarde la caméra. */
export const armoire_fouille: ClipDef = {
  name: 'armoire_fouille',
  duration: 6,
  loop: true,
  keys: [
    { t: 0, pose: inside },
    { t: 3.4, pose: inside },
    { t: 3.9, pose: overShoulder, ease: 'outBack' },
    { t: 5.2, pose: overShoulder },
    { t: 5.7, pose: inside },
  ],
  osc: [
    // Les pattes fouillent à tour de rôle.
    { joint: 'armL', ch: 'r', axis: 0, amp: 0.55, freq: 2.2, from: 0, to: 3.5, fade: 0.2 },
    { joint: 'armR', ch: 'r', axis: 0, amp: 0.55, freq: 2.2, phase: Math.PI, from: 0, to: 3.5, fade: 0.2 },
    { joint: 'chest', ch: 'r', axis: 2, amp: 0.07, freq: 2.2, from: 0, to: 3.5, fade: 0.2 },
    { joint: 'hips', ch: 'p', axis: 1, amp: 0.012, freq: 4.4, from: 0, to: 3.5, fade: 0.2 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'neutral' },
    { t: 3.8, eyes: 'wide', mouth: 'o' },
    { t: 4.5, eyes: 'happy', mouth: 'smile' },
    { t: 5.4, eyes: 'open', mouth: 'neutral' },
  ],
  events: [
    { t: 0.8, name: 'joie' },
    { t: 2.6, name: 'joie' },
  ],
  exitAt: [0],
  layers: { breath: 'awake', sway: false, look: false },
};

/** Cap du corps tourné vers nous (un rien vers le miroir) pour le « ta-da ». */
const TO_FRONT = 0.3;

/** « Ta-da ! » : bras en grand V, poitrine en avant, oreilles dressées, tête penchée. */
const vTada: Pose = pose(earsUp, {
  hips: { r: [0, TO_FRONT, 0] },
  chest: { r: [-0.14, 0, 0] },
  head: { r: [-0.12, 0, 0.18] },
  armL: { r: [-0.15, 0, 2.05] },
  armR: { r: [-0.15, 0, -2.05] },
  forearmL: { r: [0, 0, 0.2] },
  forearmR: { r: [0, 0, -0.2] },
  tail: { r: [0.3, 0.2, 0] },
});

/** « Ta-da ! » : accroupi dans l'armoire, saut tournant, réception face à nous en grand V, puis fier vers le miroir. */
export const tada: ClipDef = {
  name: 'tada',
  duration: 3.4,
  loop: false,
  keys: [
    { t: 0, pose: inside },
    {
      t: 0.35,
      pose: {
        hips: { r: [0, TO_WARDROBE, 0], p: [0, -0.05, 0] },
        body: { s: [1.08, 0.9, 1.08] },
        chest: { r: [0.22, 0, 0] },
        armL: { r: [0.45, 0, 0.15] },
        armR: { r: [0.45, 0, -0.15] },
      },
    },
    {
      t: 0.72,
      pose: {
        hips: { r: [0, 1.4, 0], p: [0, 0.2, 0] },
        body: { s: [0.94, 1.09, 0.94] },
        armL: { r: [0, 0, 1.7] },
        armR: { r: [0, 0, -1.7] },
        legL: { r: [-0.35, 0, 0] },
        legR: { r: [-0.35, 0, 0] },
      },
      ease: 'outQuad',
    },
    {
      t: CH_T.tada,
      pose: pose(vTada, { hips: { p: [0, -0.03, 0] }, body: { s: [1.08, 0.91, 1.08] }, head: { r: [0.1, 0, -0.18] } }),
      ease: 'inQuad',
    },
    { t: 1.3, pose: vTada, ease: 'outBack' },
    { t: 2.5, pose: pose(vTada, { head: { r: [0, 0, -0.3] }, hips: { p: [0, 0.01, 0] } }) },
    { t: 3.4, pose: proud },
  ],
  osc: [
    // Il se trémousse de fierté, bras en l'air.
    { joint: 'chest', ch: 'r', axis: 2, amp: 0.06, freq: 2.4, from: 1.35, to: 2.5, fade: 0.15 },
    { joint: 'hips', ch: 'p', axis: 1, amp: 0.012, freq: 4.8, from: 1.35, to: 2.5, fade: 0.15 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'neutral' },
    { t: 0.3, eyes: 'closed', mouth: 'neutral' },
    { t: 0.68, eyes: 'happy', mouth: 'open' },
    { t: 3.0, eyes: 'happy', mouth: 'smile' },
  ],
  events: [
    { t: CH_T.tada, name: 'joie' },
    { t: CH_T.tada + 0.05, name: 'oreilles' },
  ],
  exitAt: [3.4],
  layers: { breath: 'awake', sway: false, look: false },
};

/** Un tour complet sur lui-même (radians). */
const TURN = Math.PI * 2;

/** Patte gauche levée vers le miroir (coucou à son reflet), penché vers lui. */
const waveMirror: Pose = pose(earsUp, {
  hips: { r: [0, TO_MIRROR, 0.06] },
  chest: { r: [0, 0.15, 0.08] },
  head: { r: [-0.06, 0.5, -0.1] },
  armL: { r: [-0.5, 0, 1.4], p: [0, 0.03, 0.03] },
  forearmL: { r: [0, 0, 1.0] },
  armR: { r: [0.15, 0, -0.75] },
  forearmR: { r: [-0.3, 0, 1.3] },
});

/** Il lisse son haut des deux pattes, tête baissée (cap `yaw`). */
const smoothTop = (yaw: number, k: number): Pose => ({
  hips: { r: [0, yaw, 0] },
  chest: { r: [0.12, 0, 0] },
  head: { r: [0.3, 0.1, 0] },
  armL: { r: [-0.75 + 0.3 * k, 0, -0.1] },
  armR: { r: [-0.75 + 0.3 * k, 0, 0.1] },
  forearmL: { r: [-0.6 + 0.1 * k, 0, 0] },
  forearmR: { r: [-0.6 + 0.1 * k, 0, 0] },
});

/** Bras ouverts pour tourner sur lui-même. */
const spinArms: Pose = { armL: { r: [0, 0, 1.25] }, armR: { r: [0, 0, -1.25] }, forearmL: { r: [0, 0, 0.3] }, forearmR: { r: [0, 0, -0.3] } };

/**
 * Devant le miroir (boucle de 12 s) : fier, coucou à son reflet, un tour sur lui-même pour montrer sa
 * tenue, il lisse son haut, fier encore, et un tour dans l'autre sens.
 */
export const miroir_admire: ClipDef = {
  name: 'miroir_admire',
  duration: 12,
  loop: true,
  keys: [
    { t: 0, pose: proud },
    { t: 0.6, pose: waveMirror, ease: 'outBack' },
    { t: 2.0, pose: pose(waveMirror, { head: { r: [0, 0, 0.2] } }) },
    { t: 2.6, pose: pose(proud, { hips: { r: [0, TO_FRONT - TO_MIRROR, 0] } }) },
    // Un tour sur lui-même (sens direct), petit saut.
    { t: 2.9, pose: pose(spinArms, { hips: { r: [0, TO_FRONT, 0], p: [0, -0.03, 0] }, body: { s: [1.05, 0.94, 1.05] } }) },
    { t: 3.45, pose: pose(spinArms, earsUp, { hips: { r: [0, TO_FRONT + TURN / 2, 0], p: [0, 0.13, 0] }, body: { s: [0.96, 1.06, 0.96] } }) },
    { t: 4.0, pose: pose(spinArms, { hips: { r: [0, TO_FRONT + TURN, 0], p: [0, -0.02, 0] }, body: { s: [1.06, 0.93, 1.06] } }) },
    { t: 4.4, pose: pose(vTada, { hips: { r: [0, TURN, 0] } }), ease: 'outBack' },
    { t: 5.0, pose: pose(vTada, { hips: { r: [0, TURN, 0] }, head: { r: [0, 0, -0.3] } }) },
    // Il lisse son haut.
    { t: 5.5, pose: smoothTop(TO_FRONT + TURN, 0) },
    { t: 6.9, pose: smoothTop(TO_FRONT + TURN, 1) },
    { t: 7.5, pose: pose(proud, { hips: { r: [0, TURN, 0] }, head: { r: [-0.04, 0, 0.18] } }), ease: 'outBack' },
    { t: 8.6, pose: pose(proud, { hips: { r: [0, TURN + TO_FRONT - TO_MIRROR, 0] } }) },
    // Un tour dans l'autre sens.
    { t: 8.9, pose: pose(spinArms, { hips: { r: [0, TO_FRONT + TURN, 0], p: [0, -0.03, 0] }, body: { s: [1.05, 0.94, 1.05] } }) },
    { t: 9.45, pose: pose(spinArms, earsUp, { hips: { r: [0, TO_FRONT + TURN / 2, 0], p: [0, 0.13, 0] }, body: { s: [0.96, 1.06, 0.96] } }) },
    { t: 10.0, pose: pose(spinArms, { hips: { r: [0, TO_FRONT, 0], p: [0, -0.02, 0] }, body: { s: [1.06, 0.93, 1.06] } }) },
    { t: 10.5, pose: pose(proud, { hips: { r: [0, TO_FRONT - TO_MIRROR, 0] }, head: { r: [-0.04, 0, -0.16] } }), ease: 'outBack' },
    { t: 12, pose: proud },
  ],
  osc: [
    // Coucou au reflet.
    { joint: 'forearmL', ch: 'r', axis: 2, amp: 0.4, freq: 2.6, from: 0.7, to: 2.0, fade: 0.15 },
    // Fier : il se dandine.
    { joint: 'hips', ch: 'p', axis: 1, amp: 0.012, freq: 2, from: 7.6, to: 8.6, fade: 0.2 },
    { joint: 'hips', ch: 'r', axis: 2, amp: 0.05, freq: 2, from: 7.6, to: 8.6, fade: 0.2 },
    { joint: 'armL', ch: 'r', axis: 0, amp: 0.12, freq: 1.4, from: 5.5, to: 6.9, fade: 0.2 },
    { joint: 'armR', ch: 'r', axis: 0, amp: 0.12, freq: 1.4, from: 5.5, to: 6.9, fade: 0.2 },
  ],
  faceKeys: [
    { t: 0, eyes: 'happy', mouth: 'smile' },
    { t: 0.6, eyes: 'open', mouth: 'open' },
    { t: 2.2, eyes: 'happy', mouth: 'smile' },
    { t: 3.2, eyes: 'happy', mouth: 'open' },
    { t: 5.4, eyes: 'open', mouth: 'smile' },
    { t: 7.5, eyes: 'happy', mouth: 'open' },
    { t: 8.4, eyes: 'happy', mouth: 'smile' },
    { t: 9.2, eyes: 'happy', mouth: 'open' },
    { t: 11, eyes: 'happy', mouth: 'smile' },
  ],
  events: [
    { t: 0.7, name: 'joie' },
    { t: 4.1, name: 'joie' },
    { t: 7.5, name: 'joie' },
    { t: 10.1, name: 'oreilles' },
  ],
  exitAt: [0],
  layers: { breath: 'awake', sway: false, look: false },
};

/** Pousse les portes de l'armoire (clac !), se retourne vers la caméra, petit hochement content. */
function makeClose(name: string, holdDoudou: boolean): ClipDef {
  const push: Pose = {
    hips: { r: [0, TO_WARDROBE, 0], p: [0, 0, -0.02] },
    chest: { r: [0.15, 0, 0] },
    armL: { r: [-1.5, 0, 0.1] },
    forearmL: { r: [-0.5, 0, 0] },
    ...(holdDoudou ? {} : { armR: { r: [-1.5, 0, -0.1] }, forearmR: { r: [-0.5, 0, 0] } }),
  };
  const pushed: Pose = pose(push, {
    hips: { p: [0, 0, -0.05] },
    forearmL: { r: [0.45, 0, 0] },
    ...(holdDoudou ? {} : { forearmR: { r: [0.45, 0, 0] } }),
  });
  const hug = holdDoudou ? HUG : {};
  return {
    name,
    duration: 2.8,
    loop: false,
    keys: [
      { t: 0, pose: holdDoudou ? pose(HUG, { hips: { r: [0, 0.3, 0] } }) : proud },
      { t: 0.55, pose: pose(push, hug) },
      { t: CH_T.doorsCloseFrom, pose: pose(push, hug) },
      { t: 1.05, pose: pose(pushed, hug), ease: 'outQuad' },
      { t: 1.45, pose: pose(pushed, hug) },
      { t: 1.8, pose: pose(hug, { hips: { r: [0, 1.2, 0], p: [0, 0.07, 0] } }), ease: 'outQuad' },
      { t: 2.1, pose: pose(hug, { hips: { p: [0, -0.02, 0] }, body: { s: [1.04, 0.95, 1.04] } }), ease: 'inQuad' },
      { t: 2.45, pose: pose(hug, { head: { r: [0.16, 0, 0.08] } }) },
      { t: 2.8, pose: hug },
    ],
    faceKeys: [
      { t: 0, eyes: 'open', mouth: 'smile' },
      { t: 0.9, eyes: 'closed', mouth: 'neutral' },
      { t: 1.3, eyes: 'open', mouth: 'smile' },
      { t: 2.2, eyes: 'happy', mouth: 'smile' },
    ],
    events: [{ t: 1.05, name: 'oreilles' }],
    exitAt: [2.8],
    layers: { breath: 'awake', sway: false, look: false },
    ...(holdDoudou ? { props: [DOUDOU_HUG] } : {}),
  };
}

// ───────────────────────────── PYJAMA (doudou) ─────────────────────────────

/**
 * Le doudou serré contre le ventre, bien en dessous du museau (réglé numériquement) : patte droite
 * qui l'entoure par le haut, patte gauche par le bas, tête penchée dessus.
 */
const HUG: Pose = {
  chest: { r: [0.06, 0, 0] },
  head: { r: [0.14, 0, 0.16] },
  armR: { r: [-0.85, 0, 0.67], p: [0.01, -0.01, 0.06] },
  forearmR: { r: [0, 0, 0] },
  armL: { r: [-1.0, -0.22, -0.67], p: [-0.01, -0.01, 0.06] },
  forearmL: { r: [-0.12, -0.06, 0] },
};

/**
 * Doudou (carotte : origine au milieu, fanes vers +y, visage vers +z) dans la patte droite.
 * BRANDI : tenu par le milieu, pour le montrer bien haut. CÂLIN : placé contre le ventre, en
 * travers, le visage vers nous (repère de la main pour la pose HUG).
 */
export const DOUDOU_BRANDI = { name: 'doudou', socket: 'handR' as const, pos: [0.0, 0.0, 0.04] as V3, rot: [-1.2, 0, 0] as V3 };
export const DOUDOU_HUG = { name: 'doudou', socket: 'handR' as const, pos: [0.144, -0.053, 0.017] as V3, rot: [0.627, -0.186, 0.5] as V3 };

export const armoire_ferme: ClipDef = makeClose('armoire_ferme', false);
export const armoire_ferme_doudou: ClipDef = makeClose('armoire_ferme_doudou', true);

/** Il trouve son doudou au fond de l'armoire, le brandit en se retournant, puis le serre contre lui. */
export const doudou_trouve: ClipDef = {
  name: 'doudou_trouve',
  duration: 3.6,
  loop: false,
  keys: [
    { t: 0, pose: inside },
    { t: 0.5, pose: pose(inside, { armR: { r: [-0.8, 0, -0.3] }, chest: { r: [-0.2, 0, 0] } }) },
    {
      t: 0.95,
      pose: { hips: { r: [0, 0.8, 0], p: [0, 0.12, 0] }, armR: { r: [-0.3, 0, -2.3] }, armL: { r: [0, 0, 0.9] } },
      ease: 'outQuad',
    },
    {
      t: 1.25,
      pose: pose(earsUp, { hips: { p: [0, -0.02, 0] }, body: { s: [1.05, 0.94, 1.05] }, armR: { r: [-0.3, 0, -2.4] }, armL: { r: [0, 0, 1.0] } }),
      ease: 'inQuad',
    },
    { t: 2.1, pose: pose(earsUp, { head: { r: [-0.1, -0.2, 0.1] }, armR: { r: [-0.3, 0, -2.4] }, armL: { r: [0, 0, 1.1] } }) },
    { t: 2.7, pose: HUG, ease: 'inOutCubic' },
    { t: 3.6, pose: pose(HUG, { head: { r: [0.06, 0, -0.12] } }) },
  ],
  osc: [{ joint: 'forearmR', ch: 'r', axis: 2, amp: 0.25, freq: 3, from: 1.3, to: 2.1, fade: 0.1 }],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'neutral' },
    { t: 0.5, eyes: 'wide', mouth: 'o' },
    { t: 0.95, eyes: 'happy', mouth: 'open' },
    { t: 2.8, eyes: 'happy', mouth: 'smile' },
  ],
  events: [
    { t: 1.2, name: 'joie' },
    { t: 1.25, name: 'oreilles' },
  ],
  exitAt: [3.6],
  layers: { breath: 'awake', sway: false, look: false },
  // Brandi d'abord ; la scène le cale contre le ventre à CH_T.doudouHug.
  props: [DOUDOU_BRANDI],
};

/** Grand bâillement-étirement en pyjama, face à nous : bras au ciel, petit frisson, oreilles secouées. */
export const baille_pyjama: ClipDef = {
  name: 'baille_pyjama',
  duration: 3.2,
  loop: false,
  keys: [
    { t: 0, pose: {} },
    { t: 0.35, pose: { hips: { p: [0, -0.02, 0] }, body: { s: [1.03, 0.96, 1.03] }, armL: { r: [-0.3, 0, 0.3] }, armR: { r: [-0.3, 0, -0.3] } } },
    {
      t: 1.05,
      pose: pose(POSES.stretch, { neck: { r: [-0.08, 0, 0] }, head: { r: [-0.3, 0, 0.06] }, earL1: { r: [-0.1, 0, 0.12] }, earR1: { r: [-0.1, 0, -0.12] } }),
      ease: 'outBack',
    },
    { t: 1.9, pose: pose(POSES.stretch, { chest: { r: [-0.04, 0, 0] }, head: { r: [-0.26, 0, -0.06] }, body: { s: [0.99, 1.02, 0.99] } }) },
    { t: 2.35, pose: { hips: { p: [0, -0.015, 0] }, body: { s: [1.04, 0.95, 1.04] }, head: { r: [0.1, 0, 0] } }, ease: 'inQuad' },
    { t: 3.2, pose: {} },
  ],
  osc: [
    { joint: 'chest', ch: 'r', axis: 2, amp: 0.05, freq: 1.4, from: 1.1, to: 1.9, fade: 0.2 },
    // Petit frisson de fin d'étirement.
    { joint: 'body', ch: 'r', axis: 2, amp: 0.04, freq: 7, from: 2.3, to: 2.8, fade: 0.1 },
  ],
  faceKeys: [
    { t: 0, eyes: 'half', mouth: 'o' },
    { t: 0.6, eyes: 'closed', mouth: 'yawn' },
    { t: 2.0, eyes: 'half', mouth: 'o' },
    { t: 2.5, eyes: 'happy', mouth: 'smile' },
  ],
  events: [{ t: 2.35, name: 'oreilles' }],
  exitAt: [3.2],
  layers: { breath: 'awake', sway: false, look: false },
};

/** Il ajuste son bonnet de nuit des deux pattes, face à nous, en penchant la tête (fier de son bonnet). */
export const bonnet_ajuste: ClipDef = {
  name: 'bonnet_ajuste',
  duration: 2.6,
  loop: false,
  keys: [
    { t: 0, pose: {} },
    {
      t: 0.6,
      pose: {
        head: { r: [0.1, 0, -0.18] },
        armL: { r: [-0.68, -0.83, 2.0], p: [0, 0.08, 0] },
        forearmL: { r: [0.13, -0.06, 0] },
        armR: { r: [-0.75, 1.13, -2.0], p: [0, 0.08, 0] },
        forearmR: { r: [0.19, 0.25, 0] },
      },
      ease: 'outBack',
    },
    {
      t: 1.8,
      pose: {
        head: { r: [0.14, 0, 0.12] },
        armL: { r: [-0.68, -0.83, 1.9], p: [0, 0.06, 0] },
        forearmL: { r: [0.13, -0.06, 0] },
        armR: { r: [-0.75, 1.13, -1.9], p: [0, 0.06, 0] },
        forearmR: { r: [0.19, 0.25, 0] },
      },
    },
    { t: 2.6, pose: {} },
  ],
  osc: [{ joint: 'head', ch: 'r', axis: 2, amp: 0.06, freq: 2.2, from: 0.6, to: 1.8, fade: 0.15 }],
  faceKeys: [
    { t: 0, eyes: 'half', mouth: 'smile' },
    { t: 0.5, eyes: 'closed', mouth: 'smile' },
    { t: 1.9, eyes: 'happy', mouth: 'smile' },
  ],
  events: [{ t: 0.7, name: 'oreilles' }],
  exitAt: [2.6],
  layers: { breath: 'awake', sway: false, look: false },
};

/** Câlin au doudou : se balance doucement, yeux mi-clos, petit bâillement. Boucle longue. */
export const calin_doudou: ClipDef = {
  name: 'calin_doudou',
  duration: 12,
  loop: true,
  keys: [
    { t: 0, pose: HUG },
    { t: 3, pose: pose(HUG, { head: { r: [0.04, 0.1, -0.2] } }) },
    { t: 6, pose: pose(HUG, { head: { r: [0.06, -0.05, 0.08] } }) },
    { t: 8.4, pose: pose(HUG, { chest: { r: [-0.12, 0, 0] }, head: { r: [-0.22, 0, 0.04] } }) },
    { t: 9.6, pose: pose(HUG, { chest: { r: [-0.1, 0, 0] }, head: { r: [-0.2, 0, 0] } }) },
    { t: 10.6, pose: HUG },
  ],
  osc: [
    // Balancement de câlin.
    { joint: 'hips', ch: 'r', axis: 2, amp: 0.06, freq: 0.5 },
    { joint: 'chest', ch: 'r', axis: 2, amp: 0.04, freq: 0.5, phase: 0.6 },
  ],
  faceKeys: [
    { t: 0, eyes: 'happy', mouth: 'smile' },
    { t: 3.5, eyes: 'half', mouth: 'smile' },
    { t: 8.0, eyes: 'half', mouth: 'o' },
    { t: 8.4, eyes: 'closed', mouth: 'yawn' },
    { t: 9.8, eyes: 'half', mouth: 'o' },
    { t: 10.6, eyes: 'happy', mouth: 'smile' },
  ],
  events: [
    { t: 0.5, name: 'joie' },
    { t: 10.0, name: 'oreilles' },
  ],
  exitAt: [0, 6],
  layers: { breath: 'awake', sway: false },
  props: [DOUDOU_HUG],
};

// ───────────────────────────── HISTOIRE ─────────────────────────────

const smooth = (a: number, b: number, x: number): number => {
  const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a);
  return t * t * (3 - 2 * t);
};
/** Enveloppe en cloche sur [a, b] (0 hors de l'intervalle). */
const bell = (a: number, b: number, x: number): number => (x <= a || x >= b ? 0 : Math.sin((Math.PI * (x - a)) / (b - a)));

/**
 * Le lapin écoute l'histoire, assis dans le lit (base sitBed). Tout dépend de la progression du créneau :
 *  - éveillé : il regarde le livre (à sa gauche), penche la tête, rit doucement deux fois par cycle ;
 *  - vers la moitié : bâillements, paupières lourdes, tête qui tombe puis se relève d'un coup ;
 *  - à la fin : yeux fermés, tête penchée sur l'oreiller, oreilles molles, sourire.
 */
export const histoire_ecoute: ClipDef = {
  name: 'histoire_ecoute',
  duration: 24,
  loop: true,
  base: POSES.sitBed,
  keys: [
    { t: 0, pose: {} },
    { t: 8, pose: { chest: { r: [0, 0.04, 0] } } },
    { t: 16, pose: { chest: { r: [0, -0.02, 0] } } },
  ],
  faceKeys: [{ t: 0, eyes: 'open', mouth: 'smile' }],
  exitAt: [0, 12],
  layers: { breath: 'awake', sway: false },
  drive(ctx: DriveContext) {
    const p = ctx.progress;
    const t = ctx.t;
    const P = ctx.pose;
    // Somnolence : 0 (éveillé) → 1 (endormi).
    const s = smooth(0.3, 0.9, p);
    const awake = 1 - smooth(0.45, 0.75, p);
    // Écoute : le regard suit le livre (couche « look », cible posée par la mise en scène) ; la tête
    // se penche, curieuse, et le buste s'oriente un peu vers le parent.
    P.addR('head', 0.02, 0, -0.12 * (1 - s));
    P.addR('chest', 0, 0.1 * (1 - s), 0);
    // Rire doux (patte devant la bouche) quand le parent lève les yeux et raconte (parent_lit, 3 → 4,6 s
    // de chaque boucle de 8 s ; ce clip dure 24 s = 3 boucles, lancées ensemble) : deux fois sur trois.
    const g = awake * (bell(3.3, 5.0, t) + bell(19.3, 21.0, t));
    if (g > 0.01) {
      const b = Math.sin(t * Math.PI * 2 * 5);
      P.addP('hips', 0, 0.012 * g * (0.5 + 0.5 * b), 0);
      P.addR('chest', -0.06 * g, 0, 0.04 * g * b);
      P.addR('head', -0.12 * g, 0, 0.1 * g);
      P.addR('armR', -0.55 * g, -0.2 * g, -0.1 * g);
      P.addR('forearmR', -0.9 * g, 0, 0);
      if (g > 0.25) P.setFace('happy', 'open');
    }
    // Bâillement (au milieu de l'histoire).
    const yw = bell(0.25, 0.55, p) * 1.6 + bell(0.55, 0.85, p);
    const y = Math.min(1, yw) * bell(11, 13.6, t);
    if (y > 0.01) {
      P.addR('chest', -0.14 * y, 0, 0);
      P.addR('head', -0.26 * y, 0, 0.05 * y);
      P.addR('armL', -0.3 * y, 0, 0.6 * y);
      P.addR('armR', -0.3 * y, 0, -0.6 * y);
      P.addR('forearmL', -0.9 * y, 0, 0);
      P.addR('forearmR', -0.9 * y, 0, 0);
      if (y > 0.3) P.setFace('closed', 'yawn');
    }
    // Il pique du nez puis se redresse d'un coup (entre la moitié et la fin).
    const m = bell(0.5, 0.9, p);
    if (m > 0.01) {
      const ph = (t % 8) / 8;
      const drop = ph < 0.85 ? ph / 0.85 : 1 - (ph - 0.85) / 0.15;
      P.addR('head', 0.3 * m * drop * drop, 0, 0.06 * m * drop);
    }
    // Endormissement : tête qui tombe sur le côté, oreilles molles, bras relâchés.
    P.addR('head', 0.22 * s, -0.1 * s, 0.32 * s);
    P.addR('neck', 0.08 * s, 0, 0.08 * s);
    P.addR('chest', 0.06 * s, 0, 0.05 * s);
    P.addR('earL2', 0.6 * s, 0, 0);
    P.addR('earR2', 0.6 * s, 0, 0);
    P.addR('earL1', -0.15 * s, 0, -0.12 * s);
    P.addR('earR1', -0.15 * s, 0, 0.12 * s);
    P.addR('armL', 0.3 * s, 0, 0);
    P.addR('armR', 0.3 * s, 0, 0);
    // Paupières.
    ctx.eyeOpenness = 1 - 0.55 * smooth(0.25, 0.75, p);
    if (p >= 0.86) P.setFace('closed', 'smile');
    else if (p >= 0.62 && y < 0.3 && g < 0.25) P.setFace('half', 'smile');
  },
};

/**
 * Parent assis dans le fauteuil (base sit). Il tient le livre d'images OUVERT devant lui, pages tournées
 * vers le lapin et vers nous (comme une maîtresse qui montre les images) : la mise en scène attache le
 * livre au buste (scene/stages/chambre.ts BOOK_SHOW) et les deux pattes en tiennent les bords (angles
 * réglés numériquement : la patte droite au bord gauche du livre, la gauche au bord droit ; l'épaule
 * avance un peu, invisible dans le corps rond). Il lit en jetant un œil par-dessus la page, lève la tête
 * pour raconter, et tourne la page de la patte gauche.
 */
const HOLD_BOOK: Pose = {
  chest: { r: [0.02, -0.12, 0] },
  armR: { r: [-0.36, 0.05, 0.52], p: [-0.03, 0.02, 0.08] },
  forearmR: { r: [-0.25, 0, 0] },
  armL: { r: [-0.36, -0.16, -0.5], p: [0.03, 0.02, 0.08] },
  forearmL: { r: [-0.28, 0, 0] },
};

/** Il lit : tête penchée sur le livre, un peu tournée vers le lapin. */
const readPose: Pose = pose(HOLD_BOOK, { neck: { r: [0.06, -0.08, 0] }, head: { r: [0.26, -0.3, 0.08] } });

/** Il lève les yeux vers le lapin et raconte, la patte gauche en l'air (« et alors… »). */
const tellPose: Pose = pose(HOLD_BOOK, {
  neck: { r: [0, -0.15, 0] },
  head: { r: [-0.08, -0.6, -0.14] },
  armL: { r: [0.26, 0.16, 1.33], p: [-0.03, -0.02, -0.06] },
  forearmL: { r: [-0.02, 0, 0.7] },
});

/** Patte gauche sur le coin haut droit de la page (elle va la tourner). */
const pinchPose: Pose = pose(readPose, {
  armL: { r: [-0.44, -0.34, 0.1] },
  forearmL: { r: [-0.4, -0.3, 0] },
});

/** La patte gauche accompagne la feuille au-dessus de la reliure ; la tête suit. */
const flickPose: Pose = pose(readPose, {
  armL: { r: [-0.84, 0.16, -0.47] },
  forearmL: { r: [0.53, 0, 0] },
  head: { r: [-0.06, 0.1, 0] },
});

export const parent_lit: ClipDef = {
  name: 'parent_lit',
  duration: 8,
  loop: true,
  base: POSES.sit,
  keys: [
    { t: 0, pose: readPose },
    { t: 2.5, pose: pose(readPose, { head: { r: [0.04, 0.06, -0.06] } }) },
    { t: 3.0, pose: tellPose, ease: 'outBack' },
    { t: 4.5, pose: pose(tellPose, { head: { r: [0.02, 0.04, 0.16] }, forearmL: { r: [0, 0, -0.3] } }) },
    { t: 5.1, pose: readPose },
    { t: 6.3, pose: readPose },
    { t: CH_T.pageFrom, pose: pinchPose },
    { t: 7.35, pose: flickPose, ease: 'outQuad' },
    { t: CH_T.pageTo, pose: pose(flickPose, { armL: { r: [0.1, 0.1, -0.1] } }) },
    { t: 8, pose: readPose },
  ],
  osc: [
    // Petits hochements de tête en lisant.
    { joint: 'head', ch: 'r', axis: 0, amp: 0.035, freq: 1.3, from: 0.2, to: 2.5, fade: 0.3 },
    { joint: 'head', ch: 'r', axis: 0, amp: 0.035, freq: 1.3, from: 5.2, to: 6.8, fade: 0.3 },
    // La patte qui raconte s'agite doucement.
    { joint: 'forearmL', ch: 'r', axis: 2, amp: 0.25, freq: 1.6, from: 3.1, to: 4.6, fade: 0.2 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'open' },
    { t: 0.3, mouth: 'smile' },
    { t: 0.55, mouth: 'o' },
    { t: 0.85, mouth: 'smile' },
    { t: 1.2, mouth: 'open' },
    { t: 1.5, mouth: 'neutral' },
    { t: 1.9, mouth: 'open' },
    { t: 2.2, mouth: 'smile' },
    { t: 3.0, eyes: 'wide', mouth: 'o' },
    { t: 3.5, eyes: 'happy', mouth: 'open' },
    { t: 3.9, mouth: 'smile' },
    { t: 4.2, mouth: 'open' },
    { t: 4.8, eyes: 'open', mouth: 'smile' },
    { t: 5.4, mouth: 'open' },
    { t: 5.8, mouth: 'smile' },
    { t: 6.2, mouth: 'open' },
    { t: 6.6, mouth: 'smile' },
    { t: 7.2, eyes: 'happy' },
    { t: 7.8, eyes: 'open' },
  ],
  events: [{ t: 3.05, name: 'oreilles' }],
  exitAt: [0],
  layers: { breath: 'awake', sway: true, look: false },
};

/** Le parent veille, adossé, tête penchée tendrement vers le lapin (le livre fermé sur les genoux). */
const PARENT_WATCH: Pose = {
  chest: { r: [-0.04, -0.1, 0] },
  neck: { r: [0, -0.12, 0] },
  head: { r: [0.12, -0.5, -0.18] },
  armL: { r: [-0.25, 0, -0.18] },
  forearmL: { r: [-0.5, 0, 0] },
  armR: { r: [-0.5, 0, 0.2] },
  forearmR: { r: [-0.3, 0, 0] },
};

/**
 * Le bisou (réglé numériquement pour Maman et Papa, parent assis cap −0,6) : il pivote vers le lit, glisse
 * au bord du fauteuil, se penche et pose le museau sur la joue du lapin endormi, côté fauteuil, joue contre
 * joue : on voit les deux visages (celui du parent de trois quarts, celui du lapin presque entier).
 */
const KISS: Pose = {
  hips: { r: [0.23, -1.1, 0.12], p: [-0.23, 0, -0.12] },
  chest: { r: [0.4, 0, -0.04] },
  head: { r: [-0.18, 0.33, -0.33] },
  armL: { r: [-0.3, 0, -0.1] },
  forearmL: { r: [-0.4, 0, 0] },
  armR: { r: [-0.35, 0, 0.12] },
  forearmR: { r: [-0.3, 0, 0] },
};

/** À mi-chemin du bisou : tourné vers le lit, pas encore penché. */
const KISS_APPROACH: Pose = {
  hips: { r: [0.08, -0.7, 0.04], p: [-0.1, 0, -0.05] },
  chest: { r: [0.15, 0, -0.02] },
  head: { r: [0.0, 0.1, -0.15] },
  armL: { r: [-0.3, 0, -0.1] },
  forearmL: { r: [-0.45, 0, 0] },
  armR: { r: [-0.35, 0, 0.12] },
  forearmR: { r: [-0.3, 0, 0] },
};

/** Le parent referme le livre, se penche et fait un bisou, puis se rassoit et veille. */
export const parent_bisou: ClipDef = {
  name: 'parent_bisou',
  duration: 5,
  loop: false,
  base: POSES.sit,
  keys: [
    { t: 0, pose: readPose },
    // Il referme le livre (la mise en scène le ferme entre 0,1 et 0,7 s) et le pose sur ses genoux.
    { t: 0.7, pose: pose(PARENT_WATCH, { head: { r: [0.1, 0.1, 0.1] } }) },
    { t: 1.15, pose: KISS_APPROACH },
    { t: CH_T.bisou, pose: KISS, ease: 'inOutCubic' },
    // Il reste un instant joue contre joue, en se balançant à peine.
    { t: 2.9, pose: pose(KISS, { head: { r: [0.03, 0, 0.04] } }) },
    { t: 4.0, pose: pose(PARENT_WATCH, { head: { r: [0.06, -0.1, 0] } }), ease: 'inOutCubic' },
    { t: 5, pose: PARENT_WATCH },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 0.6, eyes: 'happy', mouth: 'smile' },
    { t: 1.3, eyes: 'closed', mouth: 'o' },
    { t: 3.0, eyes: 'happy', mouth: 'smile' },
  ],
  exitAt: [5],
  layers: { breath: 'awake', sway: false, look: false },
};

export const parent_veille: ClipDef = {
  name: 'parent_veille',
  duration: 8,
  loop: true,
  base: POSES.sit,
  keys: [
    { t: 0, pose: PARENT_WATCH },
    { t: 4, pose: pose(PARENT_WATCH, { head: { r: [0.04, 0.06, 0.12] }, chest: { r: [0.02, 0, 0.02] } }) },
  ],
  faceKeys: [
    { t: 0, eyes: 'happy', mouth: 'smile' },
    { t: 3.0, eyes: 'half', mouth: 'smile' },
    { t: 5.0, eyes: 'happy', mouth: 'smile' },
  ],
  exitAt: [0],
  layers: { breath: 'awake', sway: true, look: false },
};

// ───────────────────────────── DODO (couché, base lieBack) ─────────────────────────────

const SLEEP_LAYERS = { breath: 'sleep', blink: false, look: false, sway: false, ears: 0.35, nose: true } as const;

/** Couché sur le côté (roulé vers sa gauche), pattes sous la joue, visage tourné vers nous. */
const onSide: Pose = {
  hips: { r: [0, 0.5, 0] },
  chest: { r: [0.06, 0, 0] },
  neck: { r: [0, -0.22, 0] },
  head: { r: [0.02, -0.2, 0.14] },
  armL: { r: [-0.3, 0, 0.1] },
  armR: { r: [-0.45, 0, 0.35] },
  forearmR: { r: [-0.5, 0, 0] },
  legL: { r: [-0.55, 0, 0.1] },
  legR: { r: [-0.4, 0, -0.04] },
  earL1: { r: [0, 0, 0.12] },
};

/** Sur le dos : respiration de sommeil, une oreille qui remue, sourire de rêve. */
export const dodo_dos: ClipDef = {
  name: 'dodo_dos',
  duration: 14,
  loop: true,
  base: POSES.lieBack,
  keys: [
    { t: 0, pose: {} },
    { t: 5, pose: { head: { r: [0.02, 0.04, 0.03] }, armL: { r: [0.05, 0, 0] } } },
    { t: 10, pose: { head: { r: [-0.01, -0.02, -0.02] }, armR: { r: [0.05, 0, 0] } } },
  ],
  osc: [
    // Une oreille remue (rêve).
    { joint: 'earL2', ch: 'r', axis: 0, amp: 0.22, freq: 2.5, from: 3.0, to: 4.2, fade: 0.25 },
    { joint: 'earR1', ch: 'r', axis: 2, amp: 0.08, freq: 2, from: 9.0, to: 10.0, fade: 0.3 },
  ],
  faceKeys: [
    { t: 0, eyes: 'closed', mouth: 'smile' },
    { t: 6.5, eyes: 'happy', mouth: 'smile' },
    { t: 8.5, eyes: 'closed', mouth: 'smile' },
  ],
  exitAt: [0, 7],
  layers: SLEEP_LAYERS,
};

/** Se retourne doucement sur le côté (aucun geste brusque). */
export const dodo_vers_cote: ClipDef = {
  name: 'dodo_vers_cote',
  duration: 3.4,
  loop: false,
  base: POSES.lieBack,
  keys: [
    { t: 0, pose: {} },
    { t: 1.2, pose: pose(onSide, { hips: { r: [0, -0.2, 0] }, head: { r: [0.06, 0, 0] } }), ease: 'inOutSine' },
    { t: 3.4, pose: onSide, ease: 'inOutSine' },
  ],
  faceKeys: [{ t: 0, eyes: 'closed', mouth: 'smile' }, { t: 1.0, mouth: 'neutral' }, { t: 2.8, mouth: 'smile' }],
  events: [{ t: 2.4, name: 'oreilles' }],
  exitAt: [3.4],
  layers: SLEEP_LAYERS,
};

/** Sur le côté : sourire de rêve, oreille qui remue. */
export const dodo_cote: ClipDef = {
  name: 'dodo_cote',
  duration: 14,
  loop: true,
  base: POSES.lieBack,
  keys: [
    { t: 0, pose: onSide },
    { t: 7, pose: pose(onSide, { head: { r: [0.03, 0.03, 0.03] } }) },
  ],
  osc: [{ joint: 'earR2', ch: 'r', axis: 0, amp: 0.22, freq: 2.5, from: 4.0, to: 5.2, fade: 0.25 }],
  faceKeys: [
    { t: 0, eyes: 'closed', mouth: 'smile' },
    { t: 8, eyes: 'happy', mouth: 'smile' },
    { t: 10.5, eyes: 'closed', mouth: 'smile' },
  ],
  exitAt: [0, 7],
  layers: SLEEP_LAYERS,
};

/** Revient doucement sur le dos. */
export const dodo_vers_dos: ClipDef = {
  name: 'dodo_vers_dos',
  duration: 3.4,
  loop: false,
  base: POSES.lieBack,
  keys: [
    { t: 0, pose: onSide },
    { t: 1.6, pose: pose(onSide, { hips: { r: [0, -0.3, 0] }, head: { r: [0.06, 0, 0] } }), ease: 'inOutSine' },
    { t: 3.4, pose: {}, ease: 'inOutSine' },
  ],
  faceKeys: [{ t: 0, eyes: 'closed', mouth: 'smile' }, { t: 1.2, mouth: 'neutral' }, { t: 3.0, mouth: 'smile' }],
  exitAt: [3.4],
  layers: SLEEP_LAYERS,
};

// ───────────────────────────── SIESTE (couché, ancre ch.dodo ; en plein jour) ─────────────────────────────

/** Instants (s, dans le clip) que la mise en scène synchronise avec les rideaux et le doudou. */
export const SIESTE_T = {
  /** sieste_installe : les rideaux se ferment ; la patte prend le doudou et le ramène contre la joue. */
  fermeFrom: 0.6,
  fermeTo: 2.8,
  prendFrom: 5.9,
  prendTo: 6.9,
  /** … et la couette remonte sur lui quand il s'enfonce dans l'oreiller. */
  bordeFrom: 9,
  bordeTo: 10.8,
  /** sieste_dort : il roule sur le côté (le doudou passe entre ses bras), puis revient sur le dos. */
  coteFrom: 16,
  coteTo: 19.4,
  dosFrom: 44,
  dosTo: 47.4,
  /** sieste_reveille : il repose le doudou à côté de lui, puis les rideaux s'ouvrent quand il s'étire. */
  poseFrom: 3.5,
  poseTo: 4.7,
  ouvreFrom: 5.5,
  ouvreTo: 7.7,
  ahh: 7.9,
} as const;

/**
 * Doudou pendant la sieste (repère du buste ; mêmes angles que Euler XYZ) : debout contre sa joue quand il
 * est sur le dos, entre ses deux bras quand il est sur le côté ; son petit visage est toujours vers nous.
 */
export const DOUDOU_JOUE = { pos: [0.355, 0.11, 0.259] as V3, rot: [0.68, -0.25, 0.3] as V3 };
export const DOUDOU_BRAS = { pos: [0.175, 0.123, 0.419] as V3, rot: [0.843, -0.577, 0.771] as V3 };

/** La posture couchée, sans son visage endormi : ici les expressions viennent des clips. */
const sansVisage = ({ face: _, ...corps }: Pose): Pose => corps;
/** Oreilles plus étalées que la nuit : elles ne rentrent ni dans la tête de lit, ni dans l'appui de la fenêtre. */
const COUCHE: Pose = pose(sansVisage(POSES.lieBack), { earL1: { r: [0.3, 0, -0.38] }, earR1: { r: [0.27, 0, 0.37] } });

/**
 * La sieste se passe toute sur l'ancre ch.dodo (couché, root incliné de −1,0), mais il se redresse pour
 * bâiller et s'assoit pour s'étirer. Le bassin fait donc une partie `f` du chemin vers l'assise de
 * ch.lit_assis (réglé numériquement : à f = 1 on retombe sur la même place, à 1 cm près).
 */
const redresse = (f: number): Pose => ({ hips: { r: [0.85 * f, 0, 0], p: [0, 0.439 * f, 0.037 * f] } });
/** Une pose pensée pour le lit assis (base sitBed), reportée sur l'ancre couchée. */
const assisSieste = (p: Pose): Pose => pose(POSES.sitBed, redresse(1), p);

/** Sur le dos, tête penchée sur le doudou que le bras gauche serre ; patte droite sur le ventre. */
const SIESTE_DOS: Pose = pose(COUCHE, {
  head: { r: [0, 0.05, -0.16] },
  armL: { r: [-0.53, -0.09, 0.22], p: [0.04, -0.04, 0.05] },
  forearmL: { r: [0.55, 0, 0.01] },
  armR: { r: [-0.47, 0.29, 0.12], p: [0.04, -0.04, 0.06] },
  forearmR: { r: [0.55, 0, -0.03] },
});

/** Roulé sur le côté gauche, le doudou entre les bras, la joue sur l'oreiller, le visage vers nous. */
const sieste_cote_corps: Pose = {
  hips: { r: [0, 0.7, 0], p: [-0.05, 0, 0] },
  chest: { r: [0.06, 0, 0] },
  neck: { r: [0, -0.22, 0] },
  head: { r: [0.02, -0.34, -0.2] },
  legL: { r: [-0.5, 0, 0.1] },
  legR: { r: [-0.4, 0, -0.04] },
  // L'oreille du dessus retombe sur l'oreiller (toute droite, elle traverserait l'appui de la fenêtre).
  earR1: { r: [0.42, 0, 0.1] },
  earR2: { r: [0.2, 0, 0] },
  // La patte du dessous tient le doudou debout devant lui.
  armL: { r: [-0.56, 0.02, -0.2], p: [-0.03, -0.02, 0.17] },
  forearmL: { r: [0.62, 0, 0] },
};
const SIESTE_COTE: Pose = pose(COUCHE, sieste_cote_corps, {
  armR: { r: [-0.34, -0.07, 0.74], p: [0.13, -0.08, 0.16] },
  forearmR: { r: [0.61, 0, 0] },
});
/** Le même, la patte droite à la bouche : il la suce en dormant. */
const SIESTE_SUCE: Pose = pose(COUCHE, sieste_cote_corps, {
  armR: { r: [-0.32, 0.32, 0.27], p: [0, -0.01, 0.01] },
  forearmR: { r: [0.16, 0, 0] },
});

/** Calé contre l'oreiller (pas encore couché), pattes sur la couette. */
const SIESTE_CALE: Pose = pose(COUCHE, redresse(0.35), {
  head: { r: [-0.08, -0.1, -0.06] },
  earR1: { r: [0.15, 0, 0] },
  earR2: { r: [0.2, 0, 0] },
});
/** Un œil qu'on frotte du poing droit, tête penchée dessus. */
const SIESTE_FROTTE: Pose = pose(SIESTE_CALE, earsDroop, {
  head: { r: [0.08, 0.1, 0.16] },
  armR: { r: [-0.74, -0.24, 0.38], p: [0.06, 0.05, 0.1] },
  forearmR: { r: [0.56, 0, 0.01] },
});
/** Grand bâillement : le museau en l'air, une patte devant la bouche, l'autre bras qui s'étire. */
const SIESTE_BAILLE: Pose = pose(SIESTE_CALE, {
  chest: { r: [-0.1, 0, 0] },
  head: { r: [-0.2, 0.1, 0.08] },
  armL: { r: [0.5, 0, 1.75], p: [0.02, 0.03, 0.04] },
  forearmL: { r: [0.45, 0, 0.35] },
  armR: { r: [-0.21, -0.02, 0.63], p: [0.04, -0.01, 0.04] },
  forearmR: { r: [0.23, 0, 0.07] },
  earL1: { r: [0.05, 0, -0.62] },
  earR1: { r: [0.25, 0, 0.28] },
});
/** La patte gauche se pose sur le doudou, le regard aussi. */
const SIESTE_PREND: Pose = pose(SIESTE_CALE, {
  chest: { r: [0.02, 0.12, 0] },
  head: { r: [0.1, 0.5, -0.1] },
  armL: { r: [0, 0.06, 0.15], p: [0.01, -0.01, 0.02] },
  forearmL: { r: [0.09, 0, 0.01] },
  // Curieux : l'oreille de ce côté se dresse.
  earL1: { r: [0.87, 0, 0.57] },
  earL2: { r: [0.2, 0, 0] },
});
/** Gros câlin : le doudou contre la joue, les deux pattes autour. */
const SIESTE_CALIN: Pose = pose(SIESTE_DOS, redresse(0.35), {
  chest: { r: [0.02, 0.06, -0.03] },
  head: { r: [-0.04, 0.1, -0.14] },
  armR: { r: [-0.15, 0.1, 0.35], p: [0.02, 0.01, 0.02] },
  earL1: { r: [0.3, 0, -0.2] },
});

/** Paupières lourdes : ouverture (0 fermées → 1 ouvertes), écrite sans allocation. */
const paupieres = (ctx: DriveContext, o: number): void => {
  ctx.eyeOpenness = o;
  ctx.pose.setFace(o < 0.14 ? 'closed' : 'open', null);
};

/**
 * Il s'installe : grand bâillement (les rideaux se ferment), il se frotte un œil, attrape son doudou, lui
 * fait un gros câlin, s'enfonce dans l'oreiller et s'endort.
 */
export const sieste_installe: ClipDef = {
  name: 'sieste_installe',
  duration: 12,
  loop: false,
  keys: [
    { t: 0, pose: SIESTE_CALE },
    { t: 0.5, pose: pose(SIESTE_CALE, { chest: { r: [0.05, 0, 0] }, head: { r: [0.1, 0, 0] } }) },
    { t: 1.4, pose: SIESTE_BAILLE, ease: 'inOutCubic' },
    { t: 2.5, pose: pose(SIESTE_BAILLE, { head: { r: [-0.05, 0, -0.1] }, armL: { r: [0, 0, 0.1] } }) },
    { t: 3.3, pose: SIESTE_FROTTE, ease: 'inOutCubic' },
    { t: 4.9, pose: pose(SIESTE_FROTTE, { head: { r: [0.02, 0, 0.06] } }) },
    { t: 5.7, pose: SIESTE_PREND, ease: 'inOutCubic' },
    { t: 6.0, pose: SIESTE_PREND },
    { t: 6.9, pose: SIESTE_CALIN, ease: 'inOutCubic' },
    { t: 8.6, pose: pose(SIESTE_CALIN, { head: { r: [0.03, 0, -0.04] } }) },
    { t: 10.8, pose: SIESTE_DOS, ease: 'inOutSine' },
    { t: 12, pose: SIESTE_DOS },
  ],
  osc: [
    // Petits ronds du poing sur l'œil.
    { joint: 'armR', ch: 'r', axis: 2, amp: -0.13, freq: 2.2, from: 3.3, to: 4.9, fade: 0.2 },
    { joint: 'armR', ch: 'r', axis: 0, amp: 0.09, freq: 2.2, phase: Math.PI / 2, from: 3.3, to: 4.9, fade: 0.2 },
    { joint: 'head', ch: 'r', axis: 2, amp: 0.04, freq: 1.1, from: 3.3, to: 4.9, fade: 0.2 },
    // Il berce son doudou.
    { joint: 'chest', ch: 'r', axis: 2, amp: 0.07, freq: 0.9, from: 6.9, to: 9.1, fade: 0.3 },
    { joint: 'head', ch: 'r', axis: 2, amp: 0.05, freq: 0.9, phase: 0.5, from: 6.9, to: 9.1, fade: 0.3 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 0.7, mouth: 'o' },
    { t: 1.1, eyes: 'closed', mouth: 'yawn' },
    { t: 2.6, mouth: 'o' },
    { t: 3.0, mouth: 'neutral' },
    { t: 5.2, eyes: 'open', mouth: 'smile' },
    { t: 6.7, eyes: 'happy', mouth: 'smile' },
  ],
  events: [
    { t: 2.6, name: 'oreilles' },
    { t: 6.8, name: 'joie' },
  ],
  exitAt: [12],
  layers: { breath: 'awake', sway: false, look: false, ears: 0.5 },
  drive(ctx) {
    const t = ctx.t;
    // Les yeux piquent dès le début, puis se ferment pour de bon après le câlin.
    if (t < 1.05) paupieres(ctx, 0.85 - 0.2 * smooth(0, 0.9, t));
    else if (t < 2.7) paupieres(ctx, 0);
    else if (t < 3.15) paupieres(ctx, 0.65);
    else if (t < 5.1) paupieres(ctx, 0);
    else if (t >= 8.7) paupieres(ctx, t < 9.6 ? 0.8 - 0.15 * smooth(8.7, 9.3, t) - 0.65 * smooth(9.35, 9.6, t) : 0);
  },
};

/**
 * Il dort : sur le dos contre son doudou (une oreille remue, il sourit), roule sur le côté en le serrant,
 * suce sa patte, puis revient sur le dos. Une boucle d'une minute, très calme.
 */
export const sieste_dort: ClipDef = {
  name: 'sieste_dort',
  duration: 62,
  loop: true,
  keys: [
    { t: 0, pose: SIESTE_DOS },
    { t: 5, pose: pose(SIESTE_DOS, { head: { r: [0.02, 0.04, 0.05] } }) },
    { t: 9, pose: pose(SIESTE_DOS, { head: { r: [-0.01, 0.06, -0.05] } }) },
    { t: 13, pose: SIESTE_DOS },
    // Un soupir, puis il roule doucement sur le côté.
    { t: 14.6, pose: pose(SIESTE_DOS, { chest: { r: [-0.07, 0, 0] }, body: { s: [1.03, 1.03, 1.03] }, head: { r: [0, 0, 0.05] }, earL1: { r: [0.12, 0, -0.15] } }) },
    { t: SIESTE_T.coteFrom, pose: SIESTE_DOS },
    { t: SIESTE_T.coteTo, pose: SIESTE_COTE, ease: 'inOutSine' },
    { t: 21.5, pose: SIESTE_COTE },
    // La patte vient à la bouche.
    { t: 23, pose: SIESTE_SUCE, ease: 'inOutSine' },
    { t: 30, pose: pose(SIESTE_SUCE, { head: { r: [0.02, 0.02, 0.03] } }) },
    { t: 36, pose: SIESTE_SUCE },
    { t: 37.6, pose: SIESTE_COTE, ease: 'inOutSine' },
    { t: 41, pose: pose(SIESTE_COTE, { head: { r: [0.02, 0.03, -0.03] } }) },
    { t: SIESTE_T.dosFrom, pose: SIESTE_COTE },
    { t: SIESTE_T.dosTo, pose: SIESTE_DOS, ease: 'inOutSine' },
    // Il serre son doudou un peu plus fort.
    { t: 52, pose: SIESTE_DOS },
    { t: 53.4, pose: pose(SIESTE_DOS, { chest: { r: [0.03, 0.06, -0.04] }, head: { r: [0.02, 0.06, -0.08] }, armR: { r: [-0.1, 0.05, 0.2] } }) },
    { t: 56, pose: pose(SIESTE_DOS, { chest: { r: [0.03, 0.06, -0.04] }, head: { r: [0.02, 0.06, -0.08] }, armR: { r: [-0.1, 0.05, 0.2] } }) },
    { t: 58, pose: SIESTE_DOS },
  ],
  osc: [
    // Une oreille remue (rêve).
    { joint: 'earL2', ch: 'r', axis: 0, amp: 0.26, freq: 2.5, from: 3.0, to: 4.4, fade: 0.25 },
    { joint: 'earR1', ch: 'r', axis: 2, amp: 0.1, freq: 2.2, from: 11.0, to: 12.2, fade: 0.3 },
    { joint: 'earL2', ch: 'r', axis: 0, amp: 0.26, freq: 2.5, from: 39, to: 40.4, fade: 0.25 },
    { joint: 'earR1', ch: 'r', axis: 2, amp: 0.1, freq: 2.2, from: 49, to: 50.2, fade: 0.3 },
    // Il tète sa patte : par petites séries.
    { joint: 'head', ch: 'r', axis: 0, amp: 0.03, freq: 1.7, from: 23.4, to: 27, fade: 0.3 },
    { joint: 'forearmR', ch: 'r', axis: 0, amp: 0.05, freq: 1.7, from: 23.4, to: 27, fade: 0.3 },
    { joint: 'head', ch: 'r', axis: 0, amp: 0.03, freq: 1.7, from: 30.5, to: 34, fade: 0.3 },
    { joint: 'forearmR', ch: 'r', axis: 0, amp: 0.05, freq: 1.7, from: 30.5, to: 34, fade: 0.3 },
  ],
  faceKeys: [
    { t: 0, eyes: 'closed', mouth: 'smile' },
    { t: 6.5, eyes: 'happy', mouth: 'smile' },
    { t: 9, eyes: 'closed', mouth: 'smile' },
    { t: 13.4, mouth: 'o' },
    { t: 15.6, mouth: 'smile' },
    { t: 22.6, mouth: 'neutral' },
    { t: 37, mouth: 'smile' },
    { t: 40.6, eyes: 'happy', mouth: 'smile' },
    { t: 43, eyes: 'closed', mouth: 'smile' },
    { t: 53.4, eyes: 'happy', mouth: 'smile' },
    { t: 56, eyes: 'closed', mouth: 'smile' },
  ],
  exitAt: [0, 10, 20, 30, 42, 50, 58],
  layers: SLEEP_LAYERS,
};

/** Réveillé, calé contre l'oreiller (plus haut qu'à l'endormissement), oreilles dressées. */
const SIESTE_EVEILLE: Pose = pose(COUCHE, redresse(0.5), {
  head: { r: [-0.2, -0.1, -0.06] },
  earL1: { r: [0.45, 0, 0.83] },
  earR1: { r: [0.5, 0, -0.82] },
  earL2: { r: [0.3, 0, 0] },
  earR2: { r: [0.1, 0, 0] },
});

/** Étirement du réveil : les bras en V, bien visibles de chaque côté de la tête. */
const SIESTE_ETIRE: Pose = pose(STRETCH_UP, {
  armL: { r: [0, 0, -0.75], p: [0.03, 0, 0] },
  armR: { r: [0, 0, 0.75], p: [-0.03, 0, 0] },
  // Tête moins en arrière, oreilles plus en avant : elles restent devant les rideaux.
  head: { r: [0.1, 0, 0] },
  earL1: { r: [0.68, 0, 0], p: [0, 0, 0.06] },
  earR1: { r: [0.65, 0, 0], p: [0, 0, 0.06] },
});

/**
 * Fin de la sieste : une oreille frémit, il cligne des yeux, s'assoit en reposant son doudou à côté de lui,
 * se ramasse puis s'étire tout en haut en bâillant (les rideaux s'ouvrent), « ahhh », et sourit, les pattes
 * sur les joues. Il se recale contre l'oreiller : c'est le metteur en scène qui le fera se lever.
 */
export const sieste_reveille: ClipDef = {
  name: 'sieste_reveille',
  duration: 13,
  loop: false,
  keys: [
    { t: 0, pose: SIESTE_DOS },
    { t: 1.0, pose: pose(SIESTE_DOS, { head: { r: [-0.02, -0.08, 0.1] } }) },
    { t: 2.0, pose: pose(SIESTE_DOS, { head: { r: [-0.06, -0.05, 0.14] } }) },
    // Les oreilles se redressent quand il ouvre les yeux pour de bon.
    { t: 3.3, pose: pose(SIESTE_DOS, { head: { r: [-0.08, -0.02, 0.12] }, earL1: { r: [0.55, 0, 0.1] }, earR1: { r: [0.4, 0, 0] } }) },
    // Il s'assoit ; la patte gauche accompagne le doudou à sa place.
    { t: 4.5, pose: assisSieste({ chest: { r: [0.06, 0.12, 0] }, head: { r: [0.1, 0.3, -0.06] }, armL: { r: [0.35, 0, 0.5] }, forearmL: { r: [0.2, 0, 0] } }), ease: 'inOutCubic' },
    { t: 5.2, pose: assisSieste(pose(earsDroop, { chest: { r: [0.14, 0, 0] }, head: { r: [0.14, 0, 0] }, body: { s: [1.04, 0.95, 1.04] }, armL: { r: [-0.4, 0, -0.1] }, armR: { r: [-0.4, 0, 0.1] }, forearmL: { r: [-0.6, 0, 0] }, forearmR: { r: [-0.6, 0, 0] } })) },
    { t: 6.0, pose: assisSieste(SIESTE_ETIRE), ease: 'outBack' },
    { t: 7.3, pose: assisSieste(pose(SIESTE_ETIRE, { chest: { r: [-0.04, 0, 0.05] }, head: { r: [-0.04, 0, 0.06] } })) },
    { t: SIESTE_T.ahh, pose: assisSieste(pose(earsUp, { armL: { r: [0.1, 0, 1.0] }, armR: { r: [0.1, 0, -1.0] }, head: { r: [-0.05, 0, 0.1] } })), ease: 'inOutCubic' },
    { t: 8.7, pose: assisSieste(pose(cheeksBed, earsUp, { head: { r: [-0.06, 0, 0.12] } })), ease: 'outBack' },
    { t: 11, pose: assisSieste(pose(cheeksBed, earsUp, { head: { r: [-0.06, 0, -0.12] } })) },
    { t: 12.4, pose: SIESTE_EVEILLE, ease: 'inOutCubic' },
    { t: 13, pose: SIESTE_EVEILLE },
  ],
  osc: [
    { joint: 'earL2', ch: 'r', axis: 0, amp: 0.3, freq: 2.8, from: 0.2, to: 1.2, fade: 0.2 },
    // Tremblote d'effort tout en haut.
    { joint: 'armL', ch: 'r', axis: 2, amp: 0.05, freq: 7, from: 6.05, to: 7.3, fade: 0.15 },
    { joint: 'armR', ch: 'r', axis: 2, amp: -0.05, freq: 7, from: 6.05, to: 7.3, fade: 0.15 },
    { joint: 'chest', ch: 'r', axis: 2, amp: 0.025, freq: 3.5, from: 6.05, to: 7.3, fade: 0.15 },
    // Content, il dodeline.
    { joint: 'head', ch: 'r', axis: 2, amp: 0.13, freq: 0.9, from: 8.7, to: 11, fade: 0.25 },
    { joint: 'chest', ch: 'r', axis: 2, amp: 0.05, freq: 0.9, from: 8.7, to: 11, fade: 0.25 },
  ],
  faceKeys: [
    { t: 0, eyes: 'closed', mouth: 'smile' },
    { t: 3.4, eyes: 'open', mouth: 'smile' },
    { t: 5.0, eyes: 'closed', mouth: 'o' },
    { t: 5.8, mouth: 'yawn' },
    { t: 7.5, eyes: 'happy', mouth: 'open' },
    { t: 11.2, eyes: 'open', mouth: 'smile' },
  ],
  events: [
    { t: 6.0, name: 'oreilles' },
    { t: SIESTE_T.ahh, name: 'joie' },
    { t: 9.4, name: 'joie' },
  ],
  exitAt: [13],
  layers: { breath: 'awake', sway: false, look: false, ears: 0.6 },
  drive(ctx) {
    const t = ctx.t;
    // Trois essais avant d'ouvrir les yeux pour de bon.
    if (t < 1.3 || t >= 4.9) return;
    const essai = 0.65 * (smooth(1.3, 1.45, t) - smooth(1.8, 1.95, t)) + 0.85 * (smooth(2.35, 2.5, t) - smooth(2.9, 3.05, t));
    paupieres(ctx, essai + smooth(3.35, 3.55, t));
  },
};

/** Bien réveillé, encore au lit : il regarde son doudou, lui tapote la tête, nous sourit, gigote. */
export const sieste_eveille: ClipDef = {
  name: 'sieste_eveille',
  duration: 12,
  loop: true,
  keys: [
    { t: 0, pose: SIESTE_EVEILLE },
    { t: 1.4, pose: pose(SIESTE_EVEILLE, { chest: { r: [0, 0.1, 0] }, head: { r: [0.16, 0.5, -0.06] }, armL: { r: [0.1, 0, 0.25] } }) },
    { t: 3.4, pose: pose(SIESTE_EVEILLE, { chest: { r: [0, 0.1, 0] }, head: { r: [0.18, 0.5, 0.04] }, armL: { r: [0.1, 0, 0.25] } }) },
    { t: 4.6, pose: pose(SIESTE_EVEILLE, { head: { r: [0, 0, 0.16] } }) },
    { t: 7.2, pose: pose(SIESTE_EVEILLE, { head: { r: [0, 0, -0.12] } }) },
    { t: 8.6, pose: pose(SIESTE_EVEILLE, { head: { r: [-0.12, -0.35, 0.04] }, chest: { r: [0, -0.06, 0] }, earR1: { r: [0.5, 0, 0] } }) },
    { t: 10.4, pose: pose(SIESTE_EVEILLE, { head: { r: [-0.12, -0.38, 0.08] }, chest: { r: [0, -0.06, 0] }, earR1: { r: [0.5, 0, 0] } }) },
    { t: 11.6, pose: SIESTE_EVEILLE },
  ],
  osc: [
    // Petites tapes sur le doudou.
    { joint: 'forearmL', ch: 'r', axis: 0, amp: 0.16, freq: 2, from: 1.6, to: 3.2, fade: 0.2 },
    // Il gigote de bonne humeur.
    { joint: 'chest', ch: 'r', axis: 2, amp: 0.06, freq: 1.6, from: 4.8, to: 7, fade: 0.3 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 4.6, eyes: 'happy', mouth: 'open' },
    { t: 7.2, eyes: 'open', mouth: 'smile' },
  ],
  events: [{ t: 4.7, name: 'joie' }],
  exitAt: [0, 4, 8],
  layers: { breath: 'awake', sway: false, look: false },
};

export const CLIPS_CHAMBRE: Record<string, ClipDef> = {
  reveil_sonne,
  frotte_yeux,
  etire_lit,
  baille_lit,
  sourire_matin,
  reveil_eveille,
  armoire_ouvre,
  armoire_fouille,
  tada,
  miroir_admire,
  armoire_ferme,
  armoire_ferme_doudou,
  doudou_trouve,
  baille_pyjama,
  bonnet_ajuste,
  calin_doudou,
  histoire_ecoute,
  parent_lit,
  parent_bisou,
  parent_veille,
  dodo_dos,
  dodo_vers_cote,
  dodo_cote,
  dodo_vers_dos,
  sieste_installe,
  sieste_dort,
  sieste_reveille,
  sieste_eveille,
};
