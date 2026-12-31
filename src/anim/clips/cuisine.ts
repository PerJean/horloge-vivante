import { POSES, pose } from '../poses';
import type { JointName } from '../../scene/contracts';
import type { ClipDef, FaceKey, Oscillator, Pose, PoseKey } from '../types';
import { SPOON_POSES, SPOON_PROP } from './repas';

/**
 * Clips de la CUISINE (repas, goûter), assis à table sur sa chaise haute (ancre `cui.chaise`, posture
 * `sit`, root sur l'assise, la table devant lui, face caméra).
 *
 * Les clips ne déclarent AUCUN objet : couvert, bol, verre, tartine sont pris et reposés par la mise en
 * scène (scene/stages/cuisine.ts) aux instants de `REPAS_T`, avec les prises `GRIPS_REPAS`. La patte
 * droite tient le couvert, la gauche prend la tartine ou le verre ; au petit-déjeuner et au goûter les
 * deux pattes sont libres (il boit au bol à deux pattes).
 *
 * Angles réglés numériquement (IK hors ligne, écarts < 3 cm). Les bras sont courts : c'est la vaisselle
 * qui est rapprochée du bord de la table (`PLACES`) et le museau qui descend vers elle.
 * Importer les clips génériques depuis './generic' (pas depuis './index' : import circulaire).
 */

type V3 = [number, number, number];

/** Instants (s, dans chaque clip) des gestes que la mise en scène accompagne. */
export const REPAS_T = {
  /** repas_croque… : la nourriture passe de la table à la patte gauche, il croque, il la repose. */
  prendMain: 0.75,
  croque: 2.05,
  poseMain: 4.55,
  /** pdj_moustache : le bol est saisi, levé, bu (il penche entre boitFrom et boitTo), reposé. */
  bolPrend: 0.65,
  bolBoitFrom: 3.0,
  bolBoitTo: 5.3,
  bolPose: 6.45,
  /** … la moustache de chocolat apparaît derrière le bol, il l'essuie du dos de la patte. */
  moustache: 5.0,
  essuieFrom: 8.75,
  essuieTo: 9.75,
  /** pdj_gorgee : petite gorgée, il se lèche les babines. */
  gorgeePrend: 0.65,
  gorgeeBoitFrom: 1.7,
  gorgeeBoitTo: 3.6,
  gorgeePose: 4.7,
  lecheFrom: 5.3,
  lecheTo: 6.1,
  /** repas_boit / pdj_lait : le verre. */
  verrePrend: 0.65,
  verreBoitFrom: 1.9,
  verreBoitTo: 3.7,
  verrePose: 5.0,
  /** repas_mange : [cuillère pleine, dans la bouche] pour chacune des deux bouchées. */
  bouchees: [[1.05, 2.4], [7.05, 8.4]] as readonly (readonly [number, number])[],
  /** repas_avion : [bouchée piquée, dans la bouche]. */
  avion: [0.95, 5.05] as readonly [number, number],
  /** gouter_compote : prend la cuillère, deux bouchées (décalées de `compoteMange`), la repose. */
  cuillerePrend: 0.65,
  compoteMange: 1.2,
  cuillerePose: 13.75,
  /** diner_souffle : trois petits souffles sur la soupe ; pdj_moustache : deux souffles sur le bol. */
  souffles: [1.0, 1.55, 2.1] as readonly number[],
  soufflesBol: [1.95, 2.45] as readonly number[],
} as const;

/** Prises (repère de la prise handL ; verreD et couvert : handR). */
export const GRIPS_REPAS = {
  /** Tenus par un bout, l'autre bout vers la bouche quand il croque. */
  tartine: { pos: [-0.037, -0.046, -0.068] as V3, rot: [0.347, -0.911, -2.316] as V3 },
  painChocolat: { pos: [-0.042, -0.052, -0.077] as V3, rot: [0.347, -0.911, -2.316] as V3 },
  /** Verre tenu par le côté (droit à la prise, penché vers la bouche quand il boit) ; D = miroir de G. */
  verreG: { pos: [-0.08, -0.075, -0.005] as V3, rot: [1.217, 0.303, -0.518] as V3 },
  verreD: { pos: [0.08, -0.075, -0.005] as V3, rot: [1.217, -0.303, 0.518] as V3 },
  /** Cuillère ou fourchette dans la patte droite (reculée : grossie de `COUVERT_TAILLE`, son bout reste à la même place). */
  couvert: { pos: [-0.001, 0.02, -0.015] as V3, rot: [...SPOON_PROP.rot] as V3 },
} as const;

/** Couverts épaissis pendant le repas (à taille réelle, on ne les voit pas à 3 mètres sur la marinière). */
export const COUVERT_TAILLE: Readonly<V3> = [1.45, 1.15, 1.45];

/** Places de la vaisselle pendant le repas (repère `place_table`), à portée de patte. */
export const PLACES = {
  bol: { pos: [0, 0, -0.08] as V3, rot: [0, 0, 0] as V3 },
  assiette: { pos: [0, 0, -0.03] as V3, rot: [0, 0, 0] as V3 },
  compote: { pos: [-0.09, 0, -0.08] as V3, rot: [0, 0, 0] as V3 },
  main: { pos: [0.24, 0.02, -0.13] as V3, rot: [0, -0.5, 0] as V3 },
  verreG: { pos: [0.24, 0, -0.13] as V3, rot: [0, 0, 0] as V3 },
  verreD: { pos: [-0.24, 0, -0.13] as V3, rot: [0, 0, 0] as V3 },
  couvert: { pos: [-0.25, 0.02, -0.16] as V3, rot: [Math.PI / 2, Math.PI, 0.12] as V3 },
} as const;

// ───────────────────────────── Poses ─────────────────────────────

/** Même pose de l'autre côté (gauche ↔ droite). */
export function miroir(p: Pose): Pose {
  const out: Partial<Record<JointName, { r?: V3; p?: V3; s?: V3 }>> = {};
  for (const [k, v] of Object.entries(p) as [JointName, { r?: V3; p?: V3; s?: V3 }][]) {
    const kk = (k.endsWith('L') ? `${k.slice(0, -1)}R` : k.endsWith('R') ? `${k.slice(0, -1)}L` : k) as JointName;
    out[kk] = {
      ...(v.r ? { r: [v.r[0], -v.r[1], -v.r[2]] as V3 } : {}),
      ...(v.p ? { p: [-v.p[0], v.p[1], v.p[2]] as V3 } : {}),
      ...(v.s ? { s: v.s } : {}),
    };
  }
  return out as Pose;
}

/** Patte gauche posée au bord de la table. */
const PATTE_G: Pose = { armL: { r: [-0.211, 0.407, -0.338], p: [-0.024, -0.05, 0.111] }, forearmL: { r: [0.462, 0.313, 0] } };
const PATTE_D = miroir(PATTE_G);
/** Les deux pattes au bord de la table (petit-déjeuner, goûter). */
const MAINS = pose(PATTE_G, PATTE_D, { chest: { r: [0.04, 0, 0] } });

/** Annule la patte gauche des poses de cuillère partagées (levée devant la poitrine), pour la poser sur la table. */
const SANS_G: Pose = { armL: { r: [0.55, 0, 0.1] }, forearmL: { r: [0.5, 0, 0] } };
const avecG = (p: Pose): Pose => pose(p, SANS_G, PATTE_G);
const rest = avecG(SPOON_POSES.rest);
const dip = avecG(SPOON_POSES.dip);
const scoop = avecG(SPOON_POSES.scoop);
const mouth = avecG(SPOON_POSES.mouth);
/** La fourchette pique dans l'assiette / la cuillère plonge dans le pot de compote. */
const PIQUE = pose(PATTE_G, { chest: { r: [0.117, 0, 0] }, head: { r: [0.158, 0, 0] }, armR: { r: [-0.092, 0.82, -0.115], p: [0.048, -0.028, 0.097] }, forearmR: { r: [0.109, 0.598, 0] } });
const COMPOTE = pose(PATTE_G, { chest: { r: [0.101, 0, 0] }, head: { r: [0.162, 0, 0] }, armR: { r: [-0.072, 0.606, -0.2], p: [0.066, -0.047, 0.068] }, forearmR: { r: [0.055, 0.653, 0] } });
/** La patte droite prend (ou repose) la cuillère sur la table. */
const COUVERT_PREND = pose(PATTE_G, { chest: { r: [0.15, 0, 0] }, head: { r: [0.122, -0.106, 0] }, armR: { r: [-0.305, 1.34, 0.144], p: [0.024, -0.051, 0.112] }, forearmR: { r: [0.551, 1.175, 0] } });

/** Patte droite au repos avec le couvert (sans la patte gauche). */
const RD: Pose = { armR: { r: [-0.2, 0.6, -0.1] }, forearmR: { r: [0.1, 0.6, 0] } };

// Patte gauche (IK, base sitTable).
/** Tendue vers la nourriture posée à sa gauche. */
const ATTRAPE_G: Pose = { armL: { r: [-0.241, -1.206, -0.1], p: [-0.06, -0.02, 0.1] }, forearmL: { r: [0.2, 1.5, 0] } };
const ATTRAPE_CORPS: Pose = { chest: { r: [0.12, 0.1, 0] }, head: { r: [0.15, 0.2, 0] } };
/** La tartine tenue devant la poitrine (il la regarde, il mâche). */
const TIENT_G: Pose = { armL: { r: [-0.246, -0.526, -0.1], p: [-0.06, -0.02, 0.1] }, forearmL: { r: [-0.287, -0.401, 0] } };
/** Le bout de la tartine dans la bouche : entière, puis de plus en plus courte (la patte se rapproche). */
const CROQUE_TARTINE: readonly Pose[] = [
  { armL: { r: [-0.995, -0.3, -0.301], p: [-0.06, -0.02, 0.1] }, forearmL: { r: [-1.036, -0.187, 0] }, head: { r: [0.12, 0.12, 0.04] } },
  { armL: { r: [-1.259, -0.359, -0.369], p: [-0.017, -0.028, 0.11] }, forearmL: { r: [-0.213, 1.362, 0] }, head: { r: [0.197, 0.226, 0] } },
  { armL: { r: [-1.029, -0.236, -0.461], p: [-0.04, 0.019, 0.11] }, forearmL: { r: [-0.444, 0.861, 0] }, head: { r: [0.193, 0.249, 0] } },
];
const CROQUE_PAIN: readonly Pose[] = [
  { armL: { r: [-0.933, -0.026, -0.357], p: [-0.001, -0.046, 0.111] }, forearmL: { r: [-0.423, 1.486, 0] }, head: { r: [0.135, 0.244, 0] } },
  { armL: { r: [-1.019, -0.541, -0.21], p: [-0.015, 0.007, 0.11] }, forearmL: { r: [-0.464, 1.491, 0] }, head: { r: [0.2, 0.247, 0] } },
];
/** Il s'essuie la moustache : le menton descend à peine (on voit ses yeux), la patte passe devant la bouche (IK). */
const ESSUIE_TETE: Pose = { neck: { r: [0.06, 0.05, 0] }, head: { r: [0.12, 0.2, -0.12] }, chest: { r: [0.08, 0.05, 0] } };
const ESSUIE_A: Pose = { armL: { r: [-1.059, -0.102, -0.209], p: [-0.07, 0.05, 0.112] }, forearmL: { r: [0.015, 0, 0] } };
const ESSUIE_B: Pose = { armL: { r: [-1.121, 0.249, -0.535], p: [-0.07, 0.05, 0.112] }, forearmL: { r: [0.351, 0, 0] } };
/** Patte gauche sur le ventre (miam). */
const VENTRE_G: Pose = { armL: { r: [-0.419, -0.575, -0.433], p: [-0.05, -0.036, 0.09] }, forearmL: { r: [-0.136, -0.035, 0] } };
/** Les deux pattes sur le ventre bien rond (buste renversé en arrière). */
const VENTRE_REPU: Pose = { armL: { r: [-0.228, -0.561, -0.477], p: [-0.049, -0.05, 0.089] }, forearmL: { r: [-0.087, -0.221, 0] } };

/** Le bol à deux pattes : saisi sur la table, tenu devant la poitrine, à la bouche (il penche de plus en plus). */
const deuxPattes = (corps: Pose, bras: Pose): Pose => pose(corps, bras, miroir(bras));
const BOL_PRISE = deuxPattes({ chest: { r: [0.199, 0, 0] }, head: { r: [0.1, 0, 0] } }, { armL: { r: [-0.34, 0.842, -0.458], p: [-0.071, -0.051, 0.112] }, forearmL: { r: [0.375, -0.825, 0] } });
const BOL_TIENT = deuxPattes({ chest: { r: [0.032, 0, 0] } }, { armL: { r: [-0.372, -0.41, -0.249], p: [-0.067, -0.003, 0.099] }, forearmL: { r: [-0.219, 0.136, 0] } });
const BOL_BOIT1 = deuxPattes({ chest: { r: [-0.05, 0, 0] }, neck: { r: [-0.088, 0, 0] }, head: { r: [0.119, 0, 0] } }, { armL: { r: [-1.349, -0.556, -0.5], p: [-0.032, 0.051, 0.112] }, forearmL: { r: [0.375, -0.923, 0] } });
const BOL_BOIT2 = pose(BOL_BOIT1, { neck: { r: [-0.05, 0, 0] }, head: { r: [-0.05, 0, 0] }, armL: { r: [-0.05, 0, 0] }, armR: { r: [-0.05, 0, 0] } });

/** Le verre dans la patte gauche. */
const VERRE_PREND: Pose = { chest: { r: [0.15, 0.05, 0] }, head: { r: [0.1, 0.18, 0] }, armL: { r: [-0.208, 0.995, -0.256], p: [-0.026, -0.052, 0.111] }, forearmL: { r: [-0.126, -1.053, 0] } };
const VERRE_TIENT: Pose = { chest: { r: [0.06, 0, 0] }, armL: { r: [-0.462, -0.535, -0.15], p: [-0.059, 0.021, 0.108] }, forearmL: { r: [0.225, -0.033, 0] } };
const VERRE_BOIT: Pose = { chest: { r: [-0.047, 0, 0] }, head: { r: [0.12, 0.242, 0] }, armL: { r: [-0.772, -1.285, 0.02], p: [-0.07, 0.021, 0.111] }, forearmL: { r: [0.29, 0.814, 0] } };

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
/** Glouglou : la tête bascule un tout petit peu à chaque gorgée. */
const glou = (from: number, to: number): Oscillator => ({ joint: 'head', ch: 'r', axis: 0, amp: 0.025, freq: 2.2, from, to, fade: 0.2 });

/** Assis à table, jambes bien pendantes : les pieds restent sous le plateau. */
const SIT = pose(POSES.sitTable, { legL: { r: [0.45, 0, 0], p: [0, -0.04, -0.02] }, legR: { r: [0.45, 0, 0], p: [0, -0.04, -0.02] } });
const tete = (x: number, y: number, z: number): Pose => ({ head: { r: [x, y, z] } });
/** Le même clip dans l'autre patte (le corps, les pattes et les oreilles en miroir). */
const enMiroir = (c: ClipDef, name: string): ClipDef => ({
  ...c,
  name,
  keys: c.keys.map((k): PoseKey => ({ ...k, pose: miroir(k.pose) })),
});

// ───────────────────────────── Tartine, pain au chocolat ─────────────────────────────

/** Il prend la tartine à sa gauche, la regarde, CROC !, mâche content, la repose. `croc` : pose de la morsure. */
function croque(name: string, croc: Pose): ClipDef {
  return {
    name,
    duration: 6,
    loop: false,
    base: SIT,
    keys: [
      { t: 0, pose: MAINS },
      { t: 0.6, pose: pose(PATTE_D, ATTRAPE_G, ATTRAPE_CORPS), ease: 'inOutCubic' },
      { t: 0.9, pose: pose(PATTE_D, ATTRAPE_G, ATTRAPE_CORPS, { chest: { r: [0.02, 0, 0] } }) },
      { t: 1.4, pose: pose(PATTE_D, TIENT_G, tete(0.04, 0.12, 0.12)), ease: 'inOutCubic' },
      { t: 1.85, pose: pose(PATTE_D, croc, tete(-0.06, 0, 0)), ease: 'inOutCubic' },
      { t: REPAS_T.croque, pose: pose(PATTE_D, croc, tete(0.05, 0, 0)), ease: 'inQuad' },
      { t: 2.45, pose: pose(PATTE_D, TIENT_G, tete(0.02, 0.05, 0.1)), ease: 'outQuad' },
      { t: 3.2, pose: pose(PATTE_D, TIENT_G, tete(-0.02, 0, -0.1)) },
      { t: 3.9, pose: pose(PATTE_D, TIENT_G, tete(0.03, 0.05, 0.08)) },
      { t: 4.4, pose: pose(PATTE_D, ATTRAPE_G, ATTRAPE_CORPS), ease: 'inOutCubic' },
      { t: 4.7, pose: pose(PATTE_D, ATTRAPE_G, ATTRAPE_CORPS) },
      { t: 5.3, pose: MAINS, ease: 'inOutCubic' },
      { t: 6, pose: MAINS },
    ],
    osc: [...PIEDS, mache(2.3, 3.9)],
    faceKeys: [
      { t: 0, eyes: 'open', mouth: 'smile' },
      { t: 0.45, eyes: 'wide', mouth: 'o' },
      { t: 1.3, eyes: 'happy', mouth: 'smile' },
      { t: 1.65, eyes: 'open', mouth: 'open' },
      { t: REPAS_T.croque, eyes: 'happy', mouth: 'chew' },
      { t: 3.2, eyes: 'open', mouth: 'chew' },
      { t: 4.2, eyes: 'open', mouth: 'smile' },
    ],
    events: [
      { t: REPAS_T.croque, name: 'croc' },
      { t: REPAS_T.croque + 0.02, name: 'oreilles' },
      { t: 2.6, name: 'joie' },
    ],
    exitAt: [6],
  };
}

/** Tartine : 1re, 2e, 3e bouchée (elle raccourcit, la patte se rapproche de la bouche). */
export const repas_croque = croque('repas_croque', CROQUE_TARTINE[0]!);
export const repas_croque2 = croque('repas_croque2', CROQUE_TARTINE[1]!);
export const repas_croque3 = croque('repas_croque3', CROQUE_TARTINE[2]!);
/** Pain au chocolat : 1re et 2e bouchée. */
export const gouter_croque = croque('gouter_croque', CROQUE_PAIN[0]!);
export const gouter_croque2 = croque('gouter_croque2', CROQUE_PAIN[1]!);

// ───────────────────────────── Bol de chocolat ─────────────────────────────

/**
 * Le bol fumant à deux pattes : il souffle dessus, boit de grandes gorgées, le repose… une moustache de
 * chocolat ! Il pouffe, puis s'essuie du dos de la patte.
 */
export const pdj_moustache: ClipDef = {
  name: 'pdj_moustache',
  duration: 11.2,
  loop: false,
  base: SIT,
  keys: [
    { t: 0, pose: MAINS },
    { t: 0.55, pose: BOL_PRISE, ease: 'inOutCubic' },
    { t: 0.8, pose: BOL_PRISE },
    { t: 1.45, pose: pose(BOL_TIENT, tete(0.08, 0, 0)), ease: 'inOutCubic' },
    ...REPAS_T.soufflesBol.flatMap((s): PoseKey[] => [
      { t: s - 0.18, pose: pose(BOL_TIENT, tete(0.02, 0, 0)) },
      { t: s + 0.1, pose: pose(BOL_TIENT, tete(0.16, 0, 0)), ease: 'outQuad' },
    ]),
    { t: REPAS_T.bolBoitFrom + 0.1, pose: BOL_BOIT1, ease: 'inOutCubic' },
    { t: 3.6, pose: BOL_BOIT1 },
    { t: 4.5, pose: BOL_BOIT2 },
    { t: 5.0, pose: BOL_BOIT2 },
    { t: 5.65, pose: BOL_TIENT, ease: 'inOutCubic' },
    { t: 6.3, pose: BOL_PRISE, ease: 'inOutCubic' },
    { t: 6.55, pose: BOL_PRISE },
    { t: 7.1, pose: pose(MAINS, tete(-0.12, 0.05, 0.14), { chest: { r: [-0.06, 0, 0] } }), ease: 'outBack' },
    { t: 8.25, pose: pose(MAINS, tete(-0.1, -0.04, -0.1), { chest: { r: [-0.04, 0, 0] } }) },
    { t: REPAS_T.essuieFrom, pose: pose(PATTE_D, ESSUIE_A, ESSUIE_TETE), ease: 'inOutCubic' },
    { t: 9.05, pose: pose(PATTE_D, ESSUIE_B, ESSUIE_TETE) },
    { t: 9.4, pose: pose(PATTE_D, ESSUIE_A, ESSUIE_TETE) },
    { t: REPAS_T.essuieTo, pose: pose(PATTE_D, ESSUIE_B, ESSUIE_TETE) },
    { t: 10.3, pose: pose(MAINS, tete(-0.08, 0.06, 0.12)), ease: 'inOutCubic' },
    { t: 11.2, pose: MAINS },
  ],
  osc: [...PIEDS, glou(3.3, 5.0), ...pouffe(7.1, 8.3)],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    ...REPAS_T.soufflesBol.flatMap((s): FaceKey[] => [
      { t: s - 0.2, eyes: 'open', mouth: 'smile' },
      { t: s, eyes: 'closed', mouth: 'o' },
    ]),
    { t: 2.75, eyes: 'open', mouth: 'open' },
    { t: 3.2, eyes: 'closed', mouth: 'neutral' },
    { t: 5.2, eyes: 'happy', mouth: 'smile' },
    { t: 5.9, eyes: 'wide', mouth: 'smile' },
    { t: 7.0, eyes: 'happy', mouth: 'open' },
    { t: 8.3, eyes: 'open', mouth: 'smile' },
    { t: 8.6, eyes: 'closed', mouth: 'neutral' },
    { t: 9.9, eyes: 'happy', mouth: 'open' },
    { t: 10.7, eyes: 'open', mouth: 'smile' },
  ],
  events: [
    ...REPAS_T.soufflesBol.map((s) => ({ t: s, name: 'souffle' })),
    { t: 5.95, name: 'oreilles' },
    { t: 7.1, name: 'joie' },
    { t: 9.95, name: 'joie' },
  ],
  exitAt: [11.2],
};

/** Une petite gorgée de chocolat, « aaah ! », et il se lèche les babines. */
export const pdj_gorgee: ClipDef = {
  name: 'pdj_gorgee',
  duration: 6.8,
  loop: false,
  base: SIT,
  keys: [
    { t: 0, pose: MAINS },
    { t: 0.55, pose: BOL_PRISE, ease: 'inOutCubic' },
    { t: 0.8, pose: BOL_PRISE },
    { t: 1.25, pose: BOL_TIENT, ease: 'inOutCubic' },
    { t: REPAS_T.gorgeeBoitFrom + 0.15, pose: BOL_BOIT1, ease: 'inOutCubic' },
    { t: 2.9, pose: BOL_BOIT2 },
    { t: 3.3, pose: BOL_BOIT2 },
    { t: 3.9, pose: BOL_TIENT, ease: 'inOutCubic' },
    { t: 4.55, pose: BOL_PRISE, ease: 'inOutCubic' },
    { t: 4.8, pose: BOL_PRISE },
    { t: 5.35, pose: pose(MAINS, tete(-0.14, 0, 0.1), { chest: { r: [-0.06, 0, 0] } }), ease: 'outBack' },
    { t: 6.1, pose: pose(MAINS, tete(-0.06, 0, -0.08)) },
    { t: 6.8, pose: MAINS },
  ],
  osc: [...PIEDS, glou(1.9, 3.3)],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 1.4, eyes: 'open', mouth: 'open' },
    { t: 1.85, eyes: 'closed', mouth: 'neutral' },
    { t: 3.6, eyes: 'happy', mouth: 'smile' },
    { t: 4.6, eyes: 'happy', mouth: 'open' },
    { t: REPAS_T.lecheFrom, eyes: 'happy', mouth: 'chew' },
    { t: REPAS_T.lecheTo, eyes: 'open', mouth: 'smile' },
  ],
  events: [{ t: 5.0, name: 'joie' }],
  exitAt: [6.8],
};

// ───────────────────────────── Cuillère, fourchette, verre ─────────────────────────────

/** Deux bouchées (12 s) : la première en mâchant, la seconde yeux fermés de plaisir, il dodeline. */
const bouchees = (t0: number, plonge: Pose): PoseKey[] => [
  { t: t0, pose: rest },
  { t: t0 + 0.9, pose: plonge },
  { t: t0 + 1.3, pose: scoop, ease: 'outQuad' },
  { t: t0 + 2.1, pose: mouth, ease: 'inOutCubic' },
  { t: t0 + 2.45, pose: pose(mouth, tete(0.04, 0, 0)) },
  { t: t0 + 3.1, pose: pose(rest, tete(0.03, 0.05, 0.05)) },
  { t: t0 + 5.2, pose: pose(rest, tete(0.02, -0.04, -0.04)) },
  { t: t0 + 6.0, pose: rest },
  { t: t0 + 6.9, pose: plonge },
  { t: t0 + 7.3, pose: scoop, ease: 'outQuad' },
  { t: t0 + 8.1, pose: mouth, ease: 'inOutCubic' },
  { t: t0 + 8.45, pose: pose(mouth, tete(0.04, 0, 0)) },
  { t: t0 + 9.0, pose: pose(rest, tete(-0.05, 0, 0.12)) },
  { t: t0 + 9.6, pose: pose(rest, tete(-0.05, 0, -0.12)) },
  { t: t0 + 10.2, pose: pose(rest, tete(-0.05, 0, 0.12)) },
  { t: t0 + 10.8, pose: pose(rest, tete(-0.03, 0, -0.08)) },
  { t: t0 + 11.5, pose: rest },
];
const boucheesVisage = (t0: number): FaceKey[] => [
  { t: t0, eyes: 'open', mouth: 'smile' },
  { t: t0 + 1.7, eyes: 'open', mouth: 'open' },
  { t: t0 + 2.4, eyes: 'open', mouth: 'chew' },
  { t: t0 + 3.0, eyes: 'happy', mouth: 'chew' },
  { t: t0 + 4.3, eyes: 'open', mouth: 'chew' },
  { t: t0 + 5.5, eyes: 'open', mouth: 'smile' },
  { t: t0 + 7.7, eyes: 'open', mouth: 'open' },
  { t: t0 + 8.4, eyes: 'happy', mouth: 'chew' },
  { t: t0 + 11.0, eyes: 'open', mouth: 'smile' },
];

function mange(name: string, plonge: Pose): ClipDef {
  return {
    name,
    duration: 12,
    loop: false,
    base: SIT,
    keys: [...bouchees(0, plonge), { t: 12, pose: rest }],
    osc: [...PIEDS, mache(2.6, 5.4), mache(8.6, 11)],
    faceKeys: boucheesVisage(0),
    events: [
      { t: 1.2, name: 'plonge' },
      { t: 2.3, name: 'bouchee' },
      { t: 7.2, name: 'plonge' },
      { t: 8.3, name: 'bouchee' },
      { t: 8.8, name: 'joie' },
    ],
    exitAt: [6, 12],
  };
}
/** À la cuillère (soupe) / à la fourchette (assiette). */
export const repas_mange = mange('repas_mange', dip);
export const repas_pique = mange('repas_pique', PIQUE);

/** La fourchette dans les airs : à droite en haut, au milieu en bas, à gauche en haut (IK). */
const AVION_D = pose(PATTE_G, { armR: { r: [-0.833, -0.018, 0.06], p: [0, 0.002, 0.09] }, forearmR: { r: [-0.063, 0.437, 0] } });
const AVION_B = pose(PATTE_G, { armR: { r: [-0.71, 0.587, 0.343], p: [0.045, -0.031, 0.101] }, forearmR: { r: [0.393, 0.282, 0] } });
const AVION_G = pose(PATTE_G, { armR: { r: [-0.891, -0.078, 0.561], p: [0.05, -0.006, 0.101] }, forearmR: { r: [0.314, 1.047, 0] } });

/** « Vroum ! » : la bouchée fait l'avion devant lui, il la suit des yeux… et elle atterrit dans la bouche. */
export const repas_avion: ClipDef = {
  name: 'repas_avion',
  duration: 8,
  loop: false,
  base: SIT,
  keys: [
    { t: 0, pose: rest },
    { t: 0.8, pose: PIQUE },
    { t: 1.5, pose: pose(AVION_D, tete(-0.06, -0.28, 0.1)), ease: 'inOutCubic' },
    { t: 2.1, pose: pose(AVION_B, tete(0.08, -0.05, 0), { chest: { r: [0, 0, 0.03] } }), ease: 'inOutSine' },
    { t: 2.7, pose: pose(AVION_G, tete(-0.04, 0.22, -0.08), { chest: { r: [0, 0, -0.05] } }), ease: 'inOutSine' },
    { t: 3.3, pose: pose(AVION_B, tete(0.08, -0.05, 0)), ease: 'inOutSine' },
    { t: 3.9, pose: pose(AVION_D, tete(-0.08, -0.28, 0.12), { chest: { r: [0, 0, 0.05] } }), ease: 'inOutSine' },
    { t: 4.25, pose: pose(AVION_D, tete(-0.08, -0.24, 0.1), { chest: { r: [0, 0, 0.05] } }) },
    { t: 4.75, pose: mouth, ease: 'inOutCubic' },
    { t: 5.1, pose: pose(mouth, tete(0.04, 0, 0)) },
    { t: 5.6, pose: pose(rest, tete(-0.1, 0, 0.12), { hips: { p: [0, 0.015, 0] } }), ease: 'outBack' },
    { t: 7.2, pose: pose(rest, tete(-0.02, 0, -0.08)) },
    { t: 8, pose: rest },
  ],
  osc: [...PIEDS, mache(5.3, 7.4)],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 1.3, eyes: 'wide', mouth: 'o' },
    { t: 2.7, eyes: 'wide', mouth: 'smile' },
    { t: 3.3, eyes: 'wide', mouth: 'o' },
    { t: 4.3, eyes: 'open', mouth: 'open' },
    { t: 5.05, eyes: 'happy', mouth: 'chew' },
    { t: 7.2, eyes: 'open', mouth: 'smile' },
  ],
  events: [
    { t: 1.6, name: 'oreilles' },
    { t: 5.2, name: 'bouchee' },
    { t: 5.3, name: 'joie' },
  ],
  exitAt: [8],
};

/** Goûter : il prend la cuillère sur la table, deux bouchées de compote, il la repose. */
export const gouter_compote: ClipDef = {
  name: 'gouter_compote',
  duration: 14.8,
  loop: false,
  base: SIT,
  keys: [
    { t: 0, pose: MAINS },
    { t: 0.55, pose: COUVERT_PREND, ease: 'inOutCubic' },
    { t: 0.8, pose: COUVERT_PREND },
    ...bouchees(REPAS_T.compoteMange, COMPOTE),
    { t: 13.5, pose: COUVERT_PREND, ease: 'inOutCubic' },
    { t: 13.85, pose: COUVERT_PREND },
    { t: 14.8, pose: MAINS, ease: 'inOutCubic' },
  ],
  osc: [...PIEDS, mache(3.8, 6.6), mache(9.8, 12.2)],
  faceKeys: [{ t: 0, eyes: 'open', mouth: 'smile' }, ...boucheesVisage(REPAS_T.compoteMange)],
  events: [
    { t: 3.5, name: 'bouchee' },
    { t: 9.5, name: 'bouchee' },
    { t: 10, name: 'joie' },
  ],
  exitAt: [14.8],
};

/** Il prend le verre à sa gauche, glou glou, « aaah ! », et le repose. Bras droit : `droit`. */
function boit(name: string, repos: Pose, droit: Pose): ClipDef {
  return {
    name,
    duration: 6.2,
    loop: false,
    base: SIT,
    keys: [
      { t: 0, pose: repos },
      { t: 0.55, pose: pose(droit, VERRE_PREND), ease: 'inOutCubic' },
      { t: 0.8, pose: pose(droit, VERRE_PREND) },
      { t: 1.4, pose: pose(droit, VERRE_TIENT), ease: 'inOutCubic' },
      { t: REPAS_T.verreBoitFrom, pose: pose(droit, VERRE_BOIT), ease: 'inOutCubic' },
      { t: 3.0, pose: pose(droit, VERRE_BOIT, tete(-0.07, 0, 0)) },
      { t: 3.5, pose: pose(droit, VERRE_BOIT, tete(-0.07, 0, 0)) },
      { t: 4.1, pose: pose(droit, VERRE_TIENT, tete(-0.1, 0.05, 0.12)), ease: 'inOutCubic' },
      { t: 4.4, pose: pose(droit, VERRE_TIENT, tete(-0.08, 0.05, 0.08)) },
      { t: 4.9, pose: pose(droit, VERRE_PREND), ease: 'inOutCubic' },
      { t: 5.15, pose: pose(droit, VERRE_PREND) },
      { t: 5.75, pose: repos, ease: 'inOutCubic' },
      { t: 6.2, pose: repos },
    ],
    osc: [...PIEDS, glou(2.0, 3.6)],
    faceKeys: [
      { t: 0, eyes: 'open', mouth: 'smile' },
      { t: 1.6, eyes: 'open', mouth: 'open' },
      { t: 1.95, eyes: 'closed', mouth: 'neutral' },
      { t: 3.8, eyes: 'happy', mouth: 'open' },
      { t: 4.7, eyes: 'open', mouth: 'smile' },
    ],
    events: [{ t: 4.0, name: 'joie' }],
    exitAt: [6.2],
  };
}
export const repas_boit = boit('repas_boit', rest, RD);
/** Petit-déjeuner : le lait est à sa droite (la tartine à sa gauche). */
export const pdj_lait = enMiroir(boit('pdj_lait_g', MAINS, PATTE_D), 'pdj_lait');

// ───────────────────────────── Petits moments ─────────────────────────────

/** Miam : il se tapote le ventre en mâchant, tout content. */
function miam(name: string, repos: Pose, droit: Pose): ClipDef {
  return {
    name,
    duration: 3.6,
    loop: false,
    base: SIT,
    keys: [
      { t: 0, pose: repos },
      { t: 0.5, pose: pose(droit, VENTRE_G, tete(-0.04, 0.08, 0.14)), ease: 'inOutCubic' },
      { t: 2.8, pose: pose(droit, VENTRE_G, tete(-0.02, -0.06, -0.1)) },
      { t: 3.6, pose: repos, ease: 'inOutCubic' },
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
  };
}
export const repas_miam = miam('repas_miam', rest, RD);
export const pdj_miam = miam('pdj_miam', MAINS, PATTE_D);

/** Il chantonne en mâchant : la tête et les épaules dodelinent en rythme, les pieds battent la mesure. */
function dodeline(name: string, repos: Pose): ClipDef {
  const cote = (s: number): Pose => pose(repos, tete(-0.03, 0.06 * s, 0.17 * s), { chest: { r: [0, 0, 0.05 * s] } });
  return {
    name,
    duration: 5.4,
    loop: false,
    base: SIT,
    keys: [
      { t: 0, pose: repos },
      ...[0.5, 1.15, 1.8, 2.45, 3.1, 3.75, 4.4].map((t, i): PoseKey => ({ t, pose: cote(i % 2 ? -1 : 1), ease: 'inOutSine' })),
      { t: 5.4, pose: repos },
    ],
    osc: PIEDS,
    faceKeys: [
      { t: 0, eyes: 'open', mouth: 'smile' },
      { t: 1.0, eyes: 'happy', mouth: 'smile' },
      { t: 3.6, eyes: 'open', mouth: 'smile' },
    ],
    events: [{ t: 1.8, name: 'joie' }],
    exitAt: [5.4],
  };
}
export const repas_dodeline = dodeline('repas_dodeline', rest);
export const pdj_dodeline = dodeline('pdj_dodeline', MAINS);

/** Fin du repas : renversé en arrière, les deux pattes sur le ventre bien rond… hic ! et il rit. */
const REPU = pose(VENTRE_REPU, miroir(VENTRE_REPU), { chest: { r: [-0.16, 0, 0] }, head: { r: [-0.04, 0, 0] } });
export const repas_repu: ClipDef = {
  name: 'repas_repu',
  duration: 9,
  loop: false,
  base: SIT,
  keys: [
    { t: 0, pose: MAINS },
    { t: 0.8, pose: pose(REPU, tete(0, 0, 0.1)), ease: 'inOutCubic' },
    { t: 2.4, pose: pose(REPU, tete(0.02, 0, -0.08)) },
    { t: 3.4, pose: pose(REPU, tete(-0.1, 0, 0), { chest: { r: [-0.05, 0, 0], s: [1.03, 1.03, 1.03] } }) },
    { t: 4.3, pose: pose(REPU, tete(0.06, 0, 0)) },
    { t: 4.6, pose: pose(REPU, tete(0.04, 0, 0)) },
    { t: 4.72, pose: pose(REPU, tete(-0.1, 0, 0), { hips: { p: [0, 0.035, 0] } }), ease: 'outQuad' },
    { t: 5.0, pose: pose(REPU, tete(0.02, 0.05, 0)), ease: 'inQuad' },
    { t: 5.7, pose: pose(REPU, tete(-0.06, 0, 0.14)) },
    { t: 7.2, pose: pose(REPU, tete(-0.04, 0, -0.1)) },
    { t: 8.2, pose: pose(REPU, tete(0, 0, 0.05)) },
    { t: 9, pose: MAINS, ease: 'inOutCubic' },
  ],
  osc: [
    ...PIEDS,
    { joint: 'forearmL', ch: 'r', axis: 0, amp: 0.14, freq: 1.2, from: 0.9, to: 4.3, fade: 0.3 },
    { joint: 'forearmR', ch: 'r', axis: 0, amp: 0.14, freq: 1.2, phase: Math.PI, from: 0.9, to: 4.3, fade: 0.3 },
    ...pouffe(5.7, 7.0),
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 0.8, eyes: 'happy', mouth: 'smile' },
    { t: 4.0, eyes: 'open', mouth: 'smile' },
    { t: 4.68, eyes: 'wide', mouth: 'o' },
    { t: 5.6, eyes: 'happy', mouth: 'open' },
    { t: 7.1, eyes: 'happy', mouth: 'smile' },
    { t: 8.4, eyes: 'open', mouth: 'smile' },
  ],
  events: [
    { t: 1.0, name: 'joie' },
    { t: 4.72, name: 'oreilles' },
    { t: 5.8, name: 'joie' },
  ],
  exitAt: [9],
};

/** Goûter : les deux bras en l'air, « youpi ! », la queue frétille. */
export const gouter_joie: ClipDef = {
  name: 'gouter_joie',
  duration: 3,
  loop: false,
  base: SIT,
  keys: [
    { t: 0, pose: MAINS },
    { t: 0.2, pose: pose(MAINS, { hips: { p: [0, -0.01, 0] } }), ease: 'inQuad' },
    { t: 0.5, pose: pose(POSES.happy, { armL: { r: [0, 0, 0.6] }, armR: { r: [0, 0, -0.6] }, hips: { p: [0, 0.03, 0] } }), ease: 'outBack' },
    { t: 2.2, pose: pose(POSES.happy, { armL: { r: [0, 0, 0.5] }, armR: { r: [0, 0, -0.5] }, head: { r: [0, 0, -0.25] } }) },
    { t: 3, pose: MAINS, ease: 'inOutCubic' },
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
};

/** Dîner : la soupe est chaude ! Il se penche sur le bol et souffle trois fois, puis goûte. */
export const diner_souffle: ClipDef = {
  name: 'diner_souffle',
  duration: 4.2,
  loop: false,
  base: SIT,
  keys: [
    { t: 0, pose: rest },
    { t: 0.6, pose: pose(rest, { chest: { r: [0.12, 0, 0] }, head: { r: [0.08, 0, 0] } }), ease: 'inOutCubic' },
    ...REPAS_T.souffles.flatMap((s) => [
      { t: s - 0.15, pose: pose(rest, { chest: { r: [0.1, 0, 0] }, head: { r: [0.02, 0, 0] } }) },
      { t: s + 0.1, pose: pose(rest, { chest: { r: [0.17, 0, 0] }, head: { r: [0.1, 0, 0] } }), ease: 'outQuad' as const },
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
};

// ───────────────────────────── En famille (dîner, dimanche) ─────────────────────────────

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
};

/** Il raconte sa journée : la patte gauche s'agite, il regarde Papa, puis Maman, la bouche va vite. */
export const repas_raconte: ClipDef = {
  name: 'repas_raconte',
  duration: 5.4,
  loop: false,
  base: SIT,
  keys: [
    { t: 0, pose: rest },
    { t: 0.45, pose: pose(RD, { armL: { r: [-0.5, 0, 0.6] }, forearmL: { r: [-0.7, 0, 0] } }, tete(-0.06, 0.3, 0.1)), ease: 'outBack' },
    { t: 1.3, pose: pose(RD, { armL: { r: [-0.7, 0, 1.0] }, forearmL: { r: [-0.4, 0, 0] } }, tete(-0.1, 0.35, -0.04)) },
    { t: 2.1, pose: pose(RD, { armL: { r: [-0.6, 0, 0.4] }, forearmL: { r: [-0.9, 0, 0] } }, tete(-0.04, -0.3, -0.1)), ease: 'inOutCubic' },
    { t: 3.0, pose: pose(RD, { armL: { r: [-0.7, 0, 1.1] }, forearmL: { r: [-0.4, 0, 0] } }, tete(-0.1, -0.35, 0.05)) },
    { t: 3.8, pose: pose(RD, { armL: { r: [-0.6, 0, 1.4] }, forearmL: { r: [-0.3, 0, 0] } }, tete(-0.12, 0, 0.1), { hips: { p: [0, 0.02, 0] } }), ease: 'outBack' },
    { t: 4.6, pose: pose(RD, { armL: { r: [-0.6, 0, 1.3] }, forearmL: { r: [-0.3, 0, 0] } }, tete(-0.1, 0, -0.08)) },
    { t: 5.4, pose: rest, ease: 'inOutCubic' },
  ],
  osc: [...PIEDS, { joint: 'forearmL', ch: 'r', axis: 2, amp: 0.25, freq: 2.4, from: 0.5, to: 4.6, fade: 0.2 }],
  faceKeys: [0, 0.3, 0.5, 0.75, 1.0, 1.3, 1.55, 1.85, 2.2, 2.45, 2.75, 3.0, 3.3, 3.6]
    .map((t, i): FaceKey => ({ t, eyes: i === 9 ? 'wide' : 'open', mouth: i % 2 ? 'open' : i % 4 ? 'o' : 'smile' }))
    .concat([{ t: 3.8, eyes: 'happy', mouth: 'open' }, { t: 4.9, eyes: 'open', mouth: 'smile' }]),
  events: [
    { t: 0.4, name: 'oreilles' },
    { t: 3.8, name: 'joie' },
  ],
  exitAt: [5.4],
};

// ───────────────────────────── Papa et Maman ─────────────────────────────
// Assis de part et d'autre de la table, presque de profil : la tête reste un peu tournée vers la caméra pour
// qu'on voie leur visage, et va vers le lapin quand ils lui parlent. Les oreilles sont un peu couchées
// et leur pointe retombe (ils sont grands : droites, elles seraient coupées par la poutre du plafond).

/** Patte gauche posée devant eux, au bord de la table (leurs bras n'atteignent pas le plateau). */
const P_GAUCHE: Pose = { armL: { r: [-0.03, 0, -0.26], p: [-0.03, -0.04, 0.08] }, forearmL: { r: [0.1, 0, 0] } };
const P_REPOS = pose(P_GAUCHE, RD);
/** Tête tournée vers la caméra quand ils mangent (la cuillère vise la bouche dans cette position). */
const P_TETE = 0.4;
/** Cuillère d'adulte dans l'assiette (IK, à leur taille). */
const P_PLONGE: Pose = pose(P_GAUCHE, { chest: { r: [0.186, 0, 0] }, armR: { r: [-0.041, 0.727, -0.024], p: [0.039, -0.075, 0.049] }, forearmR: { r: [0.114, 0.52, 0] } });
/** … et à la bouche (IK, tête tournée de `P_TETE`) : Papa a la caméra de l'autre côté de sa patte. */
const P_BOUCHE = {
  maman: pose(P_GAUCHE, { armR: { r: [-0.645, 0.164, 0.063], p: [0.056, 0.037, 0.037] }, forearmR: { r: [-0.571, 0.013, 0] } }),
  papa: pose(P_GAUCHE, { armR: { r: [-1.327, 0.527, 0.6], p: [0.07, 0.05, 0.112] }, forearmR: { r: [-0.228, 0.581, 0] } }),
} as const;

/** Patte gauche sur la poitrine (il rit). */
const P_POITRINE: Pose = { armL: { r: [-0.1, -0.5, 0.05], p: [-0.02, 0, 0.03] }, forearmL: { r: [-1.25, 0, 0] } };

/** Les clips d'un parent. `cote` : +1 = le lapin est à sa gauche (Maman), −1 = à sa droite (Papa). */
function parent(nom: 'maman' | 'papa', cote: 1 | -1) {
  const base = pose(SIT, { earL1: { r: [-1.15, 0, 0] }, earR1: { r: [-1.15, 0, 0] }, earL2: { r: [-1.2, 0, 0] }, earR2: { r: [-1.2, 0, 0] } });
  const repos = P_REPOS;
  const bouche = P_BOUCHE[nom];
  /** Tête : `v` = −1 vers la caméra (on voit bien le visage), 0 à mi-chemin, +1 vers le lapin (de profil). */
  const vers = (v: number, x = 0, z = 0): Pose => tete(x, (0.32 * v - 0.22) * cote, z * cote);
  /** Tête au moment de la bouchée. */
  const bouchee = (x = 0): Pose => tete(x, -P_TETE * cote, 0);
  const mange: ClipDef = {
    name: `${nom}_mange`,
    duration: 12,
    loop: true,
    base,
    keys: [
      { t: 0, pose: pose(repos, vers(-0.6)) },
      { t: 0.9, pose: pose(P_PLONGE, vers(-0.5, 0.12)) },
      { t: 1.4, pose: pose(P_PLONGE, vers(-0.5, 0.08), { chest: { r: [-0.08, 0, 0] } }) },
      { t: 2.1, pose: pose(bouche, bouchee()), ease: 'inOutCubic' },
      { t: 2.45, pose: pose(bouche, bouchee(0.03)) },
      { t: 3.2, pose: pose(repos, vers(-0.9, 0, 0.06)) },
      { t: 5.4, pose: pose(repos, vers(-0.5, 0, -0.05)) },
      { t: 6.3, pose: pose(P_PLONGE, vers(-0.5, 0.12)) },
      { t: 6.8, pose: pose(P_PLONGE, vers(-0.5, 0.08), { chest: { r: [-0.08, 0, 0] } }) },
      { t: 7.5, pose: pose(bouche, bouchee()), ease: 'inOutCubic' },
      { t: 7.85, pose: pose(bouche, bouchee(0.03)) },
      { t: 8.7, pose: pose(repos, vers(0.2, 0.02, 0.08)), ease: 'inOutCubic' },
      { t: 11.2, pose: pose(repos, vers(0.2, 0.02, 0.02)) },
    ],
    osc: [mache(2.7, 5.2), mache(8.1, 10.5)],
    faceKeys: [
      { t: 0, eyes: 'open', mouth: 'smile' },
      { t: 1.8, eyes: 'open', mouth: 'open' },
      { t: 2.4, eyes: 'open', mouth: 'chew' },
      { t: 3.4, eyes: 'happy', mouth: 'chew' },
      { t: 4.8, eyes: 'open', mouth: 'smile' },
      { t: 7.2, eyes: 'open', mouth: 'open' },
      { t: 7.8, eyes: 'open', mouth: 'chew' },
      { t: 10.2, eyes: 'happy', mouth: 'smile' },
    ],
    exitAt: [0],
  };
  /** La patte libre (Papa) ou la cuillère (Maman) accompagne ce qu'ils racontent, du côté de la caméra. */
  const geste = (x: number, z: number, f: number): Pose =>
    cote > 0 ? pose(P_GAUCHE, { armR: { r: [x, 0, -z] }, forearmR: { r: [f, 0, 0] } }) : pose(RD, { armL: { r: [x, 0, z] }, forearmL: { r: [f, 0, 0] } });
  const raconte: ClipDef = {
    name: `${nom}_raconte`,
    duration: 5,
    loop: false,
    base,
    keys: [
      { t: 0, pose: repos },
      { t: 0.5, pose: pose(geste(-0.8, 0.5, -0.8), vers(-0.5, -0.04, 0.08)), ease: 'inOutCubic' },
      { t: 1.6, pose: pose(geste(-1.1, 0.9, -0.5), vers(0, -0.08, -0.06)) },
      { t: 2.8, pose: pose(geste(-0.8, 0.4, -1.1), vers(-1.1, -0.02, 0.08)) },
      { t: 4.2, pose: pose(geste(-1.1, 0.9, -0.6), vers(-0.7, -0.1, 0)) },
      { t: 5, pose: repos, ease: 'inOutCubic' },
    ],
    osc: [{ joint: 'head', ch: 'r', axis: 0, amp: 0.04, freq: 2.2, from: 0.5, to: 4.6, fade: 0.2 }],
    faceKeys: [0, 0.3, 0.55, 0.8, 1.1, 1.35, 1.7, 2.0, 2.3, 2.6, 3.0, 3.3, 3.6, 3.9, 4.3].map((t, i): FaceKey => ({ t, eyes: 'open', mouth: i % 2 ? 'open' : 'smile' })),
    exitAt: [5],
  };
  const ecouteP: ClipDef = {
    name: `${nom}_ecoute`,
    duration: 5.4,
    loop: false,
    base,
    keys: [
      { t: 0, pose: repos },
      { t: 0.6, pose: pose(repos, vers(0.1, 0.02, 0.1)), ease: 'inOutCubic' },
      { t: 4.8, pose: pose(repos, vers(0, 0, 0.04)) },
      { t: 5.4, pose: repos, ease: 'inOutCubic' },
    ],
    osc: [{ joint: 'head', ch: 'r', axis: 0, amp: 0.05, freq: 1.1, from: 1.2, to: 4.4, fade: 0.3 }],
    faceKeys: [
      { t: 0, eyes: 'open', mouth: 'smile' },
      { t: 2.8, eyes: 'wide', mouth: 'o' },
      { t: 3.6, eyes: 'happy', mouth: 'smile' },
    ],
    exitAt: [5.4],
  };
  const rit: ClipDef = {
    name: `${nom}_rit`,
    duration: 3,
    loop: false,
    base,
    keys: [
      { t: 0, pose: repos },
      { t: 0.25, pose: pose(RD, P_POITRINE, { chest: { r: [-0.1, 0, 0] } }, vers(-0.9, -0.14, 0.08)), ease: 'outBack' },
      { t: 2.3, pose: pose(RD, P_POITRINE, { chest: { r: [-0.08, 0, 0] } }, vers(-0.7, -0.1, -0.08)) },
      { t: 3, pose: repos, ease: 'inOutCubic' },
    ],
    osc: pouffe(0.25, 2.3),
    faceKeys: [
      { t: 0, eyes: 'happy', mouth: 'open' },
      { t: 2.5, eyes: 'happy', mouth: 'smile' },
    ],
    events: [{ t: 0.3, name: 'oreilles' }],
    exitAt: [3],
  };
  return { mange, raconte, ecoute: ecouteP, rit } as const;
}

/** Maman (à la droite du lapin) et Papa (à sa gauche). */
export const PARENTS = { maman: parent('maman', 1), papa: parent('papa', -1) } as const;

/** Clips de la cuisine (inventaire du groupe : vitrine, tests). */
export const CLIPS_CUISINE: Record<string, ClipDef> = Object.fromEntries(
  [
    repas_croque,
    repas_croque2,
    repas_croque3,
    gouter_croque,
    gouter_croque2,
    pdj_moustache,
    pdj_gorgee,
    pdj_lait,
    pdj_miam,
    pdj_dodeline,
    repas_mange,
    repas_pique,
    repas_avion,
    repas_boit,
    repas_miam,
    repas_dodeline,
    repas_repu,
    gouter_compote,
    gouter_joie,
    diner_souffle,
    repas_ecoute_papa,
    repas_ecoute_maman,
    repas_rit,
    repas_raconte,
    ...Object.values(PARENTS.maman),
    ...Object.values(PARENTS.papa),
  ].map((c) => [c.name, c]),
);
