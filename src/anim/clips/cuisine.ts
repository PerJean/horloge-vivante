import { POSES, pose } from '../poses';
import type { ClipDef, FaceKey, Oscillator, Pose } from '../types';
import { SPOON_POSES, SPOON_PROP, eatSpoon } from './repas';

/**
 * Clips de la CUISINE (repas, goûter), assis à table sur sa chaise haute (ancre `cui.chaise`, posture
 * `sit`, root sur l'assise, la table devant lui, face caméra).
 *
 * La cuillère reste dans la patte droite d'un bout à l'autre du repas (chaque clip la déclare : elle ne
 * disparaît jamais entre deux clips) ; la patte gauche sert à la tartine (au pain au chocolat) et à
 * s'essuyer la moustache. Les pattes du lapin sont courtes et sa tête est grosse : la tartine tenue par
 * un bout porte la morsure jusqu'à la bouche, et pour s'essuyer il rentre le menton (IK hors ligne).
 *
 * La tartine, la moustache de chocolat, le dessert qui remplace la soupe… sont gérés par la mise en scène
 * (scene/stages/cuisine.ts) aux instants de `REPAS_T`, avec les prises `GRIPS_REPAS`.
 * Importer les clips génériques depuis './generic' (pas depuis './index' : import circulaire).
 */

type V3 = [number, number, number];

/** Instants (s, dans chaque clip) des gestes que la mise en scène accompagne. */
export const REPAS_T = {
  /** repas_croque : la nourriture passe de la table à la patte gauche… */
  prendMain: 0.75,
  /** … il croque (un morceau peut disparaître)… */
  croque: 2.05,
  /** … et la repose sur la table. */
  poseMain: 4.55,
  /** pdj_moustache : la moustache de chocolat apparaît… */
  moustache: 1.2,
  /** … il l'essuie du dos de la patte entre ces deux instants. */
  essuieFrom: 2.85,
  essuieTo: 3.95,
  /** diner_souffle : trois petits souffles sur la soupe. */
  souffles: [1.0, 1.55, 2.1] as readonly number[],
} as const;

/** Prises (repère de la prise handL) : l'objet tenu par un bout, l'autre bout vers la bouche quand il croque. */
export const GRIPS_REPAS = {
  tartine: { pos: [-0.037, -0.046, -0.068] as V3, rot: [0.347, -0.911, -2.316] as V3 },
  painChocolat: { pos: [-0.042, -0.052, -0.077] as V3, rot: [0.347, -0.911, -2.316] as V3 },
} as const;

/** Place de la nourriture à la main sur la table, à sa gauche (repère `place_table`), à portée de patte. */
export const MAIN_SUR_TABLE = { pos: [0.24, 0.02, -0.13] as V3, rot: [0, -0.5, 0] as V3 };

// ───────────────────────────── Poses ─────────────────────────────

const { rest, dip, scoop, mouth } = SPOON_POSES;

/** Patte droite au repos avec la cuillère (sans la patte gauche). */
const RD: Pose = { armR: { r: [-0.2, 0.6, -0.1] }, forearmR: { r: [0.1, 0.6, 0] } };
/** Patte gauche posée au bord de la table (comme dans eatSpoon). */
const GT = SPOON_POSES.leftPawOnTable;

// Patte gauche (IK, base sitTable + RD).
/** Tendue vers la nourriture posée à sa gauche. */
const ATTRAPE_G: Pose = { armL: { r: [-0.241, -1.206, -0.1], p: [-0.06, -0.02, 0.1] }, forearmL: { r: [0.2, 1.5, 0] } };
const ATTRAPE_CORPS: Pose = { chest: { r: [0.12, 0.1, 0] }, head: { r: [0.15, 0.2, 0] } };
/** La tartine tenue devant la poitrine (il la regarde, il mâche). */
const TIENT_G: Pose = { armL: { r: [-0.246, -0.526, -0.1], p: [-0.06, -0.02, 0.1] }, forearmL: { r: [-0.287, -0.401, 0] } };
/** Le bout de la tartine dans la bouche. */
const CROQUE_G: Pose = { armL: { r: [-0.995, -0.3, -0.301], p: [-0.06, -0.02, 0.1] }, forearmL: { r: [-1.036, -0.187, 0] } };
const CROQUE_TETE: Pose = { head: { r: [0.12, 0.12, 0.04] } };
/** Il s'essuie la moustache : menton rentré, tête vers sa gauche, le dos de la patte passe sur le museau. */
const ESSUIE_TETE: Pose = { neck: { r: [0.25, 0.15, 0] }, head: { r: [0.35, 0.3, -0.12] }, chest: { r: [0.1, 0.12, 0] } };
const ESSUIE_A: Pose = { armL: { r: [-0.827, -0.995, -0.2], p: [-0.06, -0.007, 0.1] }, forearmL: { r: [-0.261, -0.369, 0] } };
const ESSUIE_B: Pose = { armL: { r: [-0.469, 0.3, -0.2], p: [-0.06, -0.02, 0.1] }, forearmL: { r: [-1.075, -0.375, 0] } };
/** Patte gauche sur le ventre (miam). */
const VENTRE_G: Pose = { armL: { r: [-0.1, -0.5, 0.05], p: [-0.02, 0, 0.03] }, forearmL: { r: [-1.25, 0, 0] } };

/** Pieds qui se balancent sous la table (en alternance). */
const PIEDS: Oscillator[] = [
  { joint: 'legL', ch: 'r', axis: 0, amp: 0.12, freq: 0.8 },
  { joint: 'legR', ch: 'r', axis: 0, amp: 0.12, freq: 0.8, phase: Math.PI },
];

/** Fou rire assis : les épaules sautillent. */
const pouffe = (from: number, to: number): Oscillator[] => [
  { joint: 'hips', ch: 'p', axis: 1, amp: 0.012, freq: 5, from, to, fade: 0.1 },
  { joint: 'chest', ch: 'r', axis: 0, amp: 0.05, freq: 5, from, to, fade: 0.1 },
];

/** Mâchouille : petit hochement de tête. */
const mache = (from: number, to: number): Oscillator => ({ joint: 'head', ch: 'r', axis: 0, amp: 0.03, freq: 1.6, from, to, fade: 0.3 });

const SIT = POSES.sitTable;

// ───────────────────────────── Tartine, pain au chocolat ─────────────────────────────

/** Il prend la tartine à sa gauche, la regarde, CROC !, mâche content, la repose. */
export const repas_croque: ClipDef = {
  name: 'repas_croque',
  duration: 6,
  loop: false,
  base: SIT,
  keys: [
    { t: 0, pose: rest },
    { t: 0.6, pose: pose(RD, ATTRAPE_G, ATTRAPE_CORPS), ease: 'inOutCubic' },
    { t: 0.9, pose: pose(RD, ATTRAPE_G, ATTRAPE_CORPS, { chest: { r: [0.02, 0, 0] } }) },
    { t: 1.4, pose: pose(RD, TIENT_G, { head: { r: [0.04, 0.12, 0.12] } }), ease: 'inOutCubic' },
    { t: 1.85, pose: pose(RD, CROQUE_G, CROQUE_TETE, { head: { r: [-0.06, 0, 0] } }), ease: 'inOutCubic' },
    { t: REPAS_T.croque, pose: pose(RD, CROQUE_G, CROQUE_TETE, { head: { r: [0.05, 0, 0] } }), ease: 'inQuad' },
    { t: 2.4, pose: pose(RD, TIENT_G, { head: { r: [0.02, 0.05, 0.1] } }), ease: 'outQuad' },
    { t: 3.9, pose: pose(RD, TIENT_G, { head: { r: [0.03, -0.05, -0.06] } }) },
    { t: 4.4, pose: pose(RD, ATTRAPE_G, ATTRAPE_CORPS), ease: 'inOutCubic' },
    { t: 4.7, pose: pose(RD, ATTRAPE_G, ATTRAPE_CORPS) },
    { t: 5.3, pose: rest, ease: 'inOutCubic' },
    { t: 6, pose: rest },
  ],
  osc: [...PIEDS, mache(2.3, 3.9)],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 0.45, eyes: 'wide', mouth: 'o' },
    { t: 1.3, eyes: 'happy', mouth: 'smile' },
    { t: 1.72, eyes: 'open', mouth: 'open' },
    { t: REPAS_T.croque, eyes: 'happy', mouth: 'chew' },
    { t: 3.0, eyes: 'open', mouth: 'chew' },
    { t: 4.2, eyes: 'open', mouth: 'smile' },
  ],
  events: [
    { t: REPAS_T.croque, name: 'croc' },
    { t: REPAS_T.croque + 0.02, name: 'oreilles' },
    { t: 2.6, name: 'joie' },
  ],
  exitAt: [6],
  props: [SPOON_PROP],
};

// ───────────────────────────── Moustache de chocolat ─────────────────────────────

/** Une grosse cuillerée aspirée… une moustache de chocolat ! Il pouffe, puis s'essuie du dos de la patte. */
export const pdj_moustache: ClipDef = {
  name: 'pdj_moustache',
  duration: 5.6,
  loop: false,
  base: SIT,
  keys: [
    { t: 0, pose: rest },
    { t: 0.35, pose: dip },
    { t: 0.6, pose: scoop, ease: 'outQuad' },
    { t: 0.95, pose: pose(mouth, { head: { r: [-0.04, 0, 0] } }), ease: 'inOutCubic' },
    { t: REPAS_T.moustache, pose: pose(rest, { head: { r: [-0.08, 0, 0] } }), ease: 'outQuad' },
    { t: 1.5, pose: pose(rest, { head: { r: [-0.12, 0.05, 0.14] }, chest: { r: [-0.04, 0, 0] } }), ease: 'outBack' },
    { t: 2.5, pose: pose(rest, { head: { r: [-0.08, -0.04, -0.1] } }) },
    { t: REPAS_T.essuieFrom, pose: pose(RD, ESSUIE_A, ESSUIE_TETE), ease: 'inOutCubic' },
    { t: 3.2, pose: pose(RD, ESSUIE_B, ESSUIE_TETE) },
    { t: 3.55, pose: pose(RD, ESSUIE_A, ESSUIE_TETE) },
    { t: REPAS_T.essuieTo, pose: pose(RD, ESSUIE_B, ESSUIE_TETE) },
    { t: 4.5, pose: pose(rest, { head: { r: [-0.06, 0.1, 0.12] } }), ease: 'inOutCubic' },
    { t: 5.6, pose: rest },
  ],
  osc: [...PIEDS, ...pouffe(1.5, 2.6)],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 0.7, eyes: 'open', mouth: 'o' },
    { t: 0.95, eyes: 'closed', mouth: 'o' },
    { t: REPAS_T.moustache, eyes: 'wide', mouth: 'smile' },
    { t: 1.5, eyes: 'happy', mouth: 'open' },
    { t: 2.6, eyes: 'open', mouth: 'smile' },
    { t: REPAS_T.essuieFrom, eyes: 'closed', mouth: 'neutral' },
    { t: 4.1, eyes: 'happy', mouth: 'smile' },
    { t: 5.0, eyes: 'open', mouth: 'smile' },
  ],
  events: [
    { t: REPAS_T.moustache + 0.05, name: 'oreilles' },
    { t: 1.6, name: 'joie' },
    { t: 4.2, name: 'joie' },
  ],
  exitAt: [5.6],
  props: [SPOON_PROP],
};

// ───────────────────────────── Petits moments ─────────────────────────────

/** Miam : il se tapote le ventre en mâchant, tout content. */
export const repas_miam: ClipDef = {
  name: 'repas_miam',
  duration: 3.6,
  loop: false,
  base: SIT,
  keys: [
    { t: 0, pose: rest },
    { t: 0.5, pose: pose(RD, VENTRE_G, { head: { r: [-0.04, 0.08, 0.14] } }), ease: 'inOutCubic' },
    { t: 2.8, pose: pose(RD, VENTRE_G, { head: { r: [-0.02, -0.06, -0.1] } }) },
    { t: 3.6, pose: rest, ease: 'inOutCubic' },
  ],
  osc: [...PIEDS, { joint: 'forearmL', ch: 'r', axis: 0, amp: 0.18, freq: 3, from: 0.6, to: 2.7, fade: 0.15 }, mache(0.4, 2.8)],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'chew' },
    { t: 0.5, eyes: 'happy', mouth: 'chew' },
    { t: 2.0, eyes: 'happy', mouth: 'smile' },
    { t: 3.2, eyes: 'open', mouth: 'smile' },
  ],
  events: [{ t: 1.0, name: 'joie' }],
  exitAt: [3.6],
  props: [SPOON_PROP],
};

/** Goûter : les deux bras en l'air, « youpi ! », la queue frétille. */
export const gouter_joie: ClipDef = {
  name: 'gouter_joie',
  duration: 3,
  loop: false,
  base: SIT,
  keys: [
    { t: 0, pose: rest },
    { t: 0.2, pose: pose(rest, { hips: { p: [0, -0.01, 0] } }), ease: 'inQuad' },
    { t: 0.5, pose: pose(POSES.happy, { armL: { r: [0, 0, 0.6] }, armR: { r: [0, 0, -0.6] }, hips: { p: [0, 0.03, 0] } }), ease: 'outBack' },
    { t: 2.2, pose: pose(POSES.happy, { armL: { r: [0, 0, 0.5] }, armR: { r: [0, 0, -0.5] }, head: { r: [0, 0, -0.25] } }) },
    { t: 3, pose: rest, ease: 'inOutCubic' },
  ],
  osc: [
    ...PIEDS,
    { joint: 'armL', ch: 'r', axis: 2, amp: 0.15, freq: 3, from: 0.5, to: 2.2, fade: 0.1 },
    { joint: 'armR', ch: 'r', axis: 2, amp: -0.15, freq: 3, from: 0.5, to: 2.2, fade: 0.1 },
    { joint: 'hips', ch: 'p', axis: 1, amp: 0.01, freq: 3, from: 0.5, to: 2.2, fade: 0.1 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 0.4, eyes: 'happy', mouth: 'open' },
    { t: 2.5, eyes: 'happy', mouth: 'smile' },
  ],
  events: [
    { t: 0.5, name: 'joie' },
    { t: 1.3, name: 'oreilles' },
    { t: 1.6, name: 'joie' },
  ],
  exitAt: [3],
  props: [SPOON_PROP],
};

/** Dîner : la soupe est chaude ! Il se penche sur le bol et souffle trois fois, puis goûte. */
export const diner_souffle: ClipDef = {
  name: 'diner_souffle',
  duration: 4.2,
  loop: false,
  base: SIT,
  keys: [
    { t: 0, pose: rest },
    { t: 0.6, pose: pose(rest, { chest: { r: [0.2, 0, 0] }, head: { r: [0.25, 0, 0] } }), ease: 'inOutCubic' },
    ...REPAS_T.souffles.flatMap((s) => [
      { t: s - 0.15, pose: pose(rest, { chest: { r: [0.16, 0, 0] }, head: { r: [0.18, 0, 0] } }) },
      { t: s + 0.1, pose: pose(rest, { chest: { r: [0.24, 0, 0] }, head: { r: [0.28, 0, 0] } }), ease: 'outQuad' as const },
    ]),
    { t: 2.7, pose: dip, ease: 'inOutCubic' },
    { t: 3.0, pose: scoop, ease: 'outQuad' },
    { t: 3.5, pose: mouth, ease: 'inOutCubic' },
    { t: 4.2, pose: rest },
  ],
  osc: PIEDS,
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    ...REPAS_T.souffles.flatMap((s): FaceKey[] => [
      { t: s - 0.2, eyes: 'open', mouth: 'neutral' },
      { t: s, eyes: 'closed', mouth: 'o' },
    ]),
    { t: 2.5, eyes: 'open', mouth: 'smile' },
    { t: 3.3, eyes: 'open', mouth: 'open' },
    { t: 3.6, eyes: 'happy', mouth: 'chew' },
  ],
  events: [...REPAS_T.souffles.map((s) => ({ t: s, name: 'souffle' })), { t: 3.8, name: 'joie' }],
  exitAt: [4.2],
  props: [SPOON_PROP],
};

// ───────────────────────────── En famille (dimanche) ─────────────────────────────

/** Il écoute Papa ou Maman (tête tournée vers eux), hoche la tête en mâchant. `cote` : +1 = à sa gauche. */
function ecoute(name: string, cote: 1 | -1): ClipDef {
  const regarde: Pose = { head: { r: [-0.04, 0.55 * cote, 0.08 * cote] }, neck: { r: [0, 0.2 * cote, 0] }, chest: { r: [0, 0.12 * cote, 0] } };
  return {
    name,
    duration: 5,
    loop: false,
    base: SIT,
    keys: [
      { t: 0, pose: rest },
      { t: 0.5, pose: pose(rest, regarde), ease: 'inOutCubic' },
      { t: 4.4, pose: pose(rest, regarde, { head: { r: [0.04, 0, 0] } }) },
      { t: 5, pose: rest, ease: 'inOutCubic' },
    ],
    osc: [...PIEDS, { joint: 'head', ch: 'r', axis: 0, amp: 0.05, freq: 1.2, from: 1.2, to: 4.2, fade: 0.3 }],
    faceKeys: [
      { t: 0, eyes: 'open', mouth: 'chew' },
      { t: 1.6, eyes: 'wide', mouth: 'o' },
      { t: 2.4, eyes: 'open', mouth: 'smile' },
    ],
    exitAt: [5],
    props: [SPOON_PROP],
  };
}

/** Le lapin écoute Papa (assis à sa gauche) / Maman (à sa droite). */
export const repas_ecoute_papa = ecoute('repas_ecoute_papa', 1);
export const repas_ecoute_maman = ecoute('repas_ecoute_maman', -1);

/** Tout le monde rit : il se renverse un peu en arrière, les épaules sautillent. */
export const repas_rit: ClipDef = {
  name: 'repas_rit',
  duration: 3,
  loop: false,
  base: SIT,
  keys: [
    { t: 0, pose: rest },
    { t: 0.25, pose: pose(rest, { chest: { r: [-0.12, 0, 0] }, head: { r: [-0.18, 0, 0.12] } }), ease: 'outBack' },
    { t: 2.3, pose: pose(rest, { chest: { r: [-0.08, 0, 0] }, head: { r: [-0.1, 0, -0.12] } }) },
    { t: 3, pose: rest, ease: 'inOutCubic' },
  ],
  osc: [...PIEDS, ...pouffe(0.25, 2.3)],
  faceKeys: [
    { t: 0, eyes: 'happy', mouth: 'open' },
    { t: 2.5, eyes: 'happy', mouth: 'smile' },
  ],
  events: [
    { t: 0.2, name: 'joie' },
    { t: 0.3, name: 'oreilles' },
    { t: 1.4, name: 'oreilles' },
  ],
  exitAt: [3],
  props: [SPOON_PROP],
};

/** Parent qui mange (même geste que le lapin, à sa taille ; cuillère factice). */
export const parent_mange: ClipDef = { ...eatSpoon, name: 'parent_mange' };

/** Parent qui raconte : la patte gauche fait des gestes, la bouche bouge, il regarde le lapin. */
export const parent_raconte: ClipDef = {
  name: 'parent_raconte',
  duration: 5,
  loop: false,
  base: SIT,
  keys: [
    { t: 0, pose: rest },
    { t: 0.5, pose: pose(rest, { armL: { r: [-0.5, 0, 0.5] }, forearmL: { r: [-0.6, 0, 0] }, head: { r: [-0.04, 0, 0.1] } }), ease: 'inOutCubic' },
    { t: 1.6, pose: pose(rest, { armL: { r: [-0.7, 0, 0.9] }, forearmL: { r: [-0.4, 0, 0] }, head: { r: [-0.08, 0, -0.08] } }) },
    { t: 2.8, pose: pose(rest, { armL: { r: [-0.5, 0, 0.4] }, forearmL: { r: [-0.9, 0, 0] }, head: { r: [-0.02, 0, 0.1] } }) },
    { t: 4.2, pose: pose(rest, { armL: { r: [-0.7, 0, 0.8] }, forearmL: { r: [-0.5, 0, 0] }, head: { r: [-0.1, 0, 0] } }) },
    { t: 5, pose: rest, ease: 'inOutCubic' },
  ],
  osc: [{ joint: 'head', ch: 'r', axis: 0, amp: 0.04, freq: 2.2, from: 0.5, to: 4.6, fade: 0.2 }],
  faceKeys: [0, 0.3, 0.55, 0.8, 1.1, 1.35, 1.7, 2.0, 2.3, 2.6, 3.0, 3.3, 3.6, 3.9, 4.3].map((t, i): FaceKey => ({ t, eyes: 'open', mouth: i % 2 ? 'open' : 'smile' })),
  exitAt: [5],
  props: [SPOON_PROP],
};

/** Parent qui écoute (il mâche, regarde le lapin). */
export const parent_ecoute: ClipDef = {
  name: 'parent_ecoute',
  duration: 5,
  loop: false,
  base: SIT,
  keys: [
    { t: 0, pose: rest },
    { t: 0.6, pose: pose(rest, { head: { r: [0.02, 0, 0.12] } }), ease: 'inOutCubic' },
    { t: 4.4, pose: pose(rest, { head: { r: [0.0, 0, 0.06] } }) },
    { t: 5, pose: rest, ease: 'inOutCubic' },
  ],
  osc: [mache(0.6, 4.4)],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'chew' },
    { t: 2.5, eyes: 'happy', mouth: 'smile' },
  ],
  exitAt: [5],
  props: [SPOON_PROP],
};

/** Parent qui rit (tête en arrière, patte sur le ventre). */
export const parent_rit: ClipDef = {
  name: 'parent_rit',
  duration: 3,
  loop: false,
  base: SIT,
  keys: [
    { t: 0, pose: rest },
    { t: 0.25, pose: pose(rest, VENTRE_G, { chest: { r: [-0.14, 0, 0] }, head: { r: [-0.22, 0, 0.1] } }), ease: 'outBack' },
    { t: 2.3, pose: pose(rest, VENTRE_G, { chest: { r: [-0.1, 0, 0] }, head: { r: [-0.14, 0, -0.08] } }) },
    { t: 3, pose: rest, ease: 'inOutCubic' },
  ],
  osc: pouffe(0.25, 2.3),
  faceKeys: [
    { t: 0, eyes: 'happy', mouth: 'open' },
    { t: 2.5, eyes: 'happy', mouth: 'smile' },
  ],
  events: [{ t: 0.3, name: 'oreilles' }],
  exitAt: [3],
  props: [SPOON_PROP],
};

/** Clips de la cuisine (inventaire du groupe : vitrine, tests). */
export const CLIPS_CUISINE: Record<string, ClipDef> = {
  repas_croque,
  pdj_moustache,
  repas_miam,
  gouter_joie,
  diner_souffle,
  repas_ecoute_papa,
  repas_ecoute_maman,
  repas_rit,
  parent_mange,
  parent_raconte,
  parent_ecoute,
  parent_rit,
};
