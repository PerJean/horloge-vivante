import { POSES, pose } from '../poses';
import type { ClipDef, FaceKey, Oscillator, Pose, PoseKey } from '../types';

/**
 * LES DENTS, debout sur le marchepied (ancre `sdb.lavabo`, posture `stool`, ¾ face).
 *
 * Le cycle complet (≈ 2 min 30, enchaîné tant que dure le créneau) :
 *   dents_prend        il se hisse sur la pointe des pieds et prend SA brosse dans le gobelet, la montre ;
 *   dents_dentifrice   la brosse passe dans la patte gauche, il attrape le tube, presse, repose le tube ;
 *   dents_sablier      il retourne le sablier de 2 minutes, puis reprend la brosse et montre ses dents ;
 *   brushTeeth2min     2 minutes en 4 zones (devant, gauche, droite, en bas), la mousse grossit ;
 *   dents_crache       il se penche sur le lavabo et recrache ;
 *   dents_rince        gobelet : il boit, gargouille, recrache, repose le gobelet ;
 *   dents_range        la brosse retourne dans le gobelet ;
 *   dents_sourire      GRAND sourire, dents qui brillent.
 *
 * Les objets (brosse, tube, gobelet) sont ceux de la maison : la mise en scène (scene/stages/cuisine.ts)
 * les prend et les repose aux instants de `DENTS_T`, avec les prises `GRIPS` ; les clips ne déclarent donc
 * pas d'objets (sauf la démo `brushTeeth`, qui garde la brosse factice pour la vitrine).
 *
 * Angles réglés numériquement (IK hors ligne : la patte sur la brosse du gobelet, les poils sur les dents).
 */

// ───────────────────────────── Prises des objets (repère de la prise handL / handR) ─────────────────────────────

type V3 = [number, number, number];
export interface Grip {
  pos: V3;
  rot: V3;
}

export const GRIPS = {
  /** Brosse tenue par le manche dans le poing, perpendiculaire à l'avant-bras (vers +z de la prise), poils vers +y. */
  brosseD: { pos: [0, 0, 0.04], rot: [-Math.PI / 2, 0, Math.PI] },
  /** Brosse dans la patte gauche (le temps du dentifrice et du gobelet), poils vers le haut. */
  brosseG: { pos: [0, 0.06, 0.01], rot: [Math.PI, -Math.PI / 2, 0] },
  /** Tube : bouchon dans le prolongement de l'avant-bras (vers le bas quand il presse). */
  tubeD: { pos: [0, -0.02, 0.03], rot: [0, 0, -Math.PI / 2] },
  /** Gobelet tenu par le côté, debout. */
  gobeletD: { pos: [0.0, -0.05, 0.06], rot: [Math.PI / 2, 0, 0] },
} as const satisfies Record<string, Grip>;

/** Instants (s, dans chaque clip) où la mise en scène prend, passe ou repose les objets. */
export const DENTS_T = {
  prendBrosse: 1.3,
  passeG: 0.55,
  prendTube: 1.55,
  presseFrom: 2.25,
  pate: 2.6,
  presseTo: 2.95,
  poseTube: 3.75,
  sablier: 0.85,
  sablierDur: 0.7,
  passeD: 2.45,
  crache: 1.5,
  rincePasseG: 0.55,
  prendGobelet: 1.45,
  boitFrom: 2.0,
  gargouilleFrom: 2.55,
  gargouilleTo: 3.7,
  rinceCrache: 4.35,
  poseGobelet: 5.35,
  rangePasseD: 0.55,
  poseBrosse: 1.55,
  etincelle1: 0.45,
  etincelle2: 1.25,
  /** brushTeeth2min : la mousse saute sur le bout du nez (il louche… et pouffe). */
  nezMousse: 62,
} as const;

// ───────────────────────────── Poses ─────────────────────────────

/** Tourné vers la caméra (de ¾ face au lieu de presque de profil). */
const CAM: Pose = { hips: { r: [0, 0.35, 0] }, chest: { r: [0.04, 0.3, 0] } };

/** Patte gauche en équilibre, un peu écartée (pendant qu'il se hisse). */
const balanceL: Pose = { armL: { r: [-0.2, 0, 0.75] }, forearmL: { r: [-0.45, 0, 0] } };
/** Patte gauche qui tient la brosse devant la poitrine. */
const tientG: Pose = { armL: { r: [-0.67, -1.6, 0.57], p: [-0.04, 0.046, 0.06] }, forearmL: { r: [-0.67, 0, 0] } };
/** Patte gauche posée sur le ventre (pendant le brossage). */
const ventreG: Pose = { armL: { r: [-0.45, -0.5, 0.05], p: [-0.02, 0, 0.03] }, forearmL: { r: [-1.25, 0, 0] } };
/** Patte droite au repos, la brosse le long du corps. */
const brasD: Pose = { armR: { r: [-0.35, 0, -0.1] }, forearmR: { r: [-0.55, 0, 0] } };

/** Coup d'œil vers la tablette (à sa droite), sans tourner le dos à la caméra. */
const regardeTablette: Pose = { hips: { r: [0, 0.15, 0] }, head: { r: [-0.02, -0.08, 0.08] } };

/** Pointe des pieds (les hanches montent un peu, les pieds restent posés). */
const tiptoe = (k: number): Pose => ({ hips: { p: [0, 0.02 * k, 0] }, footL: { r: [0.45 * k, 0, 0] }, footR: { r: [0.45 * k, 0, 0] } });

/**
 * Atteintes (IK hors ligne) : le corps glisse sur le marchepied, se hisse, le bras droit s'étire jusqu'à
 * l'objet ; la tête regarde l'objet mais le visage reste au plus de profil (≤ 75° de la caméra du plan
 * SDB_LAVABO) : on voit toujours ses yeux.
 */
const reachBody = {
  brosse: { hips: { p: [-0.24, 0.06, -0.05], r: [0, 0.508, -0.129] }, chest: { r: [-0.1, -0.292, -0.362] }, armR: { r: [-1.437, -0.099, -1.118], p: [-0.04, -0.015, 0.056] }, forearmR: { r: [0.199, -0.113, 0] }, head: { r: [0.02, -0.3, 0.2] }, neck: { r: [0, -0.058, 0] } },
  tube: { hips: { p: [-0.24, 0.025, 0.043], r: [0, 0.382, 0.016] }, chest: { r: [-0.1, 0.383, -0.4] }, armR: { r: [-1.033, 0.057, -0.776], p: [-0.04, -0.001, 0.06] }, forearmR: { r: [-0.101, -0.38, 0] }, head: { r: [0.08, -0.45, 0.078] }, neck: { r: [0, -0.4, 0] } },
  sablier: { hips: { p: [-0.195, 0.046, 0.13], r: [0, 0.375, 0.117] }, chest: { r: [-0.1, 0.519, -0.39] }, armR: { r: [-1.41, 0.39, -0.774], p: [-0.04, 0.05, 0.06] }, forearmR: { r: [0.159, -0.118, 0] }, head: { r: [0.0, -0.55, -0.025] }, neck: { r: [0, -0.4, 0] } },
  gobelet: { hips: { p: [-0.24, 0.057, -0.05], r: [0, 0.763, -0.177] }, chest: { r: [-0.1, -0.134, -0.383] }, armR: { r: [0.213, -0.511, -0.829], p: [-0.04, -0.02, -0.011] }, forearmR: { r: [-0.182, -0.758, 0] }, head: { r: [0.1, -0.42, 0.125] }, neck: { r: [0, -0.33, 0] } },
} satisfies Record<string, Pose>;

const ATTEINT_BROSSE = pose(reachBody.brosse, balanceL, { footL: { r: [0.3, 0, 0] }, footR: { r: [0.3, 0, 0] } });
const ATTEINT_BROSSE_G = pose(reachBody.brosse, tientG);
const ATTEINT_TUBE = pose(reachBody.tube, tientG);
const ATTEINT_SABLIER = pose(reachBody.sablier, tientG, { footL: { r: [0.35, 0, 0] }, footR: { r: [0.35, 0, 0] } });
const ATTEINT_GOBELET = pose(reachBody.gobelet, tientG);

/** Brosse levée devant lui : « regardez ma brosse ! ». */
const MONTRE = pose(CAM, balanceL, {
  head: { r: [-0.05, 0.05, 0.12] },
  armR: { r: [-1.836, 0.38, 0.488], p: [0.04, 0.05, 0.06] },
  forearmR: { r: [0.2, -0.064, 0] },
  armL: { r: [-0.1, 0, 0.35] },
});
/** Les deux pattes se rejoignent devant la poitrine (la brosse change de patte). */
const PASSE = pose(CAM, {
  head: { r: [0.22, 0, 0] },
  armR: { r: [-0.73, 1.6, -0.58], p: [0.04, 0.05, 0.06] },
  forearmR: { r: [-0.7, 0, 0] },
  armL: { r: [-0.73, -1.6, 0.58], p: [-0.04, 0.05, 0.06] },
  forearmL: { r: [-0.7, 0, 0] },
});
/** Brosse dans la gauche, droite libre. */
const TIENT = pose(CAM, tientG, brasD, { head: { r: [0.12, 0, 0] } });
/** Le tube au-dessus de la brosse : il presse (regard sur la brosse). */
const PRESSE = pose(CAM, tientG, {
  head: { r: [0.3, 0.05, 0] },
  armR: { r: [-1.95, 0.9, 0.35], p: [0.04, 0.05, 0.06] },
  forearmR: { r: [-0.35, 0.3, 0] },
});
/** Il montre ses dents à la caméra (incisives), brosse prête. */
const INCISIVES = pose(CAM, ventreG, {
  head: { r: [-0.08, 0.25, 0.08] },
  armR: { r: [-0.9, 0.6, -0.2], p: [0.02, 0.03, 0.04] },
  forearmR: { r: [-0.9, 0, 0] },
  face: { eyes: 'happy', mouth: 'teeth' },
});

/** Penché au-dessus du lavabo (à sa droite), la bouche au-dessus de la cuve, le visage de profil : il recrache. */
const PENCHE = pose({
  hips: { p: [0.007, 0.06, -0.05], r: [0, -0.75, 0.22] },
  chest: { r: [-0.1, -0.049, 0.4] },
  neck: { r: [0.185, 0.165, 0] },
  head: { r: [0.36, 0.3, 0.201] },
  armL: { r: [-0.95, 0, -0.05] },
  forearmL: { r: [-0.3, 0, 0] },
});

/** Gobelet aux lèvres (IK : le bord du gobelet devant la bouche, incliné vers le visage). */
const BOIT = pose(CAM, tientG, {
  neck: { p: [0, -0.01, -0.02] },
  head: { r: [0.066, -0.3, 0] },
  armR: { r: [-1.399, 1.129, 0.432], p: [-0.04, -0.02, 0.09] },
  forearmR: { r: [-0.365, -0.662, 0] },
});

/** Grand sourire vers la caméra, bras ouverts. */
const SOURIRE = pose(POSES.happy, CAM, { head: { r: [-0.08, 0.2, 0.14] }, hips: { r: [0, 0.1, 0] }, face: { eyes: 'happy', mouth: 'teeth' } });

// ───────────────────────────── Préparation ─────────────────────────────

const T = DENTS_T;
const S = POSES.stool;

/** Il se hisse, prend la brosse dans le gobelet et la montre fièrement. */
export const dents_prend: ClipDef = {
  name: 'dents_prend',
  duration: 3.4,
  loop: false,
  base: S,
  keys: [
    { t: 0, pose: {} },
    { t: 0.45, pose: pose(regardeTablette, { chest: { r: [0, -0.1, 0] } }) },
    // petit bond de côté sur le marchepied
    { t: 0.7, pose: pose(regardeTablette, { hips: { p: [-0.05, -0.02, 0], s: [1.05, 0.93, 1.05] } }), ease: 'inQuad' },
    { t: 0.88, pose: pose(regardeTablette, balanceL, { hips: { p: [-0.15, 0.07, 0.01] }, legL: { r: [0.25, 0, 0] }, legR: { r: [0.25, 0, 0] } }), ease: 'outQuad' },
    { t: 1.15, pose: pose(ATTEINT_BROSSE, tiptoe(0.6)), ease: 'outBack' },
    { t: T.prendBrosse + 0.05, pose: pose(ATTEINT_BROSSE, tiptoe(0.8)) },
    { t: 1.75, pose: pose(regardeTablette, { hips: { p: [-0.08, 0.04, 0] } }, MONTRE), ease: 'inOutCubic' },
    { t: 2.15, pose: MONTRE, ease: 'outBack' },
    { t: 3.0, pose: pose(MONTRE, { head: { r: [0, -0.04, -0.1] } }) },
    { t: 3.4, pose: pose(MONTRE, { head: { r: [0.05, 0, 0] } }) },
  ],
  osc: [{ joint: 'forearmR', ch: 'r', axis: 2, amp: 0.18, freq: 2.2, from: 2.2, to: 3.2, fade: 0.15 }],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 0.6, eyes: 'open', mouth: 'o' },
    { t: 1.45, eyes: 'wide', mouth: 'open' },
    { t: 2.0, eyes: 'happy', mouth: 'open' },
    { t: 3.0, eyes: 'open', mouth: 'smile' },
  ],
  events: [{ t: 2.1, name: 'joie' }],
  exitAt: [3.4],
};

/** La brosse passe à gauche, il attrape le tube, presse une noisette de dentifrice, repose le tube. */
export const dents_dentifrice: ClipDef = {
  name: 'dents_dentifrice',
  duration: 4.8,
  loop: false,
  base: S,
  keys: [
    { t: 0, pose: MONTRE },
    { t: T.passeG, pose: PASSE, ease: 'inOutCubic' },
    { t: 0.9, pose: TIENT },
    { t: 1.35, pose: pose(ATTEINT_TUBE, tiptoe(0.5)), ease: 'inOutCubic' },
    { t: T.prendTube + 0.05, pose: pose(ATTEINT_TUBE, tiptoe(0.6)) },
    { t: T.presseFrom, pose: PRESSE, ease: 'inOutCubic' },
    { t: T.presseTo, pose: pose(PRESSE, { forearmR: { r: [-0.05, 0, 0] }, head: { r: [0.04, 0, 0] } }) },
    { t: 3.55, pose: pose(ATTEINT_TUBE, tiptoe(0.5)), ease: 'inOutCubic' },
    { t: T.poseTube + 0.05, pose: pose(ATTEINT_TUBE, tiptoe(0.6)) },
    { t: 4.4, pose: TIENT, ease: 'inOutCubic' },
    { t: 4.8, pose: TIENT },
  ],
  // il presse le tube (la patte serre en rythme)
  osc: [{ joint: 'forearmR', ch: 'r', axis: 0, amp: 0.12, freq: 3, from: T.presseFrom, to: T.presseTo, fade: 0.1 }],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 1.2, eyes: 'open', mouth: 'neutral' },
    { t: T.presseFrom, eyes: 'wide', mouth: 'o' },
    { t: T.pate + 0.1, eyes: 'happy', mouth: 'open' },
    { t: 3.4, eyes: 'open', mouth: 'smile' },
  ],
  exitAt: [4.8],
};

/** Il retourne le sablier, reprend la brosse dans la droite et montre ses incisives. */
export const dents_sablier: ClipDef = {
  name: 'dents_sablier',
  duration: 3.8,
  loop: false,
  base: S,
  keys: [
    { t: 0, pose: TIENT },
    { t: 0.65, pose: pose(ATTEINT_SABLIER, tiptoe(0.8)), ease: 'inOutCubic' },
    { t: T.sablier + 0.15, pose: pose(ATTEINT_SABLIER, tiptoe(0.9), { forearmR: { r: [0, 0, -0.5] } }) },
    { t: 1.45, pose: pose(TIENT, { head: { r: [0.15, -0.45, 0] }, neck: { r: [0, -0.2, 0] } }), ease: 'inOutCubic' },
    { t: 1.95, pose: pose(TIENT, { head: { r: [0.1, -0.4, 0.1] }, neck: { r: [0, -0.2, 0] } }) },
    { t: T.passeD, pose: PASSE, ease: 'inOutCubic' },
    { t: 3.05, pose: INCISIVES, ease: 'outBack' },
    { t: 3.8, pose: pose(INCISIVES, { head: { r: [0, 0.05, -0.04] } }) },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 0.5, eyes: 'open', mouth: 'o' },
    { t: 1.3, eyes: 'wide', mouth: 'open' },
    { t: 1.8, eyes: 'happy', mouth: 'smile' },
    { t: 2.8, eyes: 'happy', mouth: 'teeth' },
  ],
  events: [
    { t: 1.35, name: 'oreilles' },
    { t: 3.0, name: 'joie' },
  ],
  exitAt: [3.8],
};

// ───────────────────────────── Brossage ─────────────────────────────

/** Corps pendant le brossage : tourné vers la caméra, cou rentré, menton un peu baissé. */
const BROSSE_CORPS: Pose = pose(CAM, ventreG, { neck: { p: [0, -0.01, -0.045] }, head: { r: [0.12, 0, 0] } });

/**
 * Zones de la brosse de la MAISON (prise GRIPS.brosseD) : poils sur les dents (IK, écart < 1 cm).
 * Devant, gauche (côté +x du lapin), droite, en bas (menton relevé).
 */
const ZONES_MAISON: Pose[] = [
  pose(BROSSE_CORPS, { armR: { r: [-1.612, 0.595, 0.439], p: [0.01, 0.05, 0.09] }, forearmR: { r: [0.153, 0.599, 0] } }),
  pose(BROSSE_CORPS, { head: { r: [0.02, -0.12, -0.06] }, armR: { r: [-1.488, 0.729, 0.497], p: [0.005, 0.05, 0.09] }, forearmR: { r: [0.04, 0.389, 0] } }),
  pose(BROSSE_CORPS, { head: { r: [0.02, 0.14, 0.06] }, armR: { r: [-1.447, 0.74, 0.31], p: [0.04, 0.05, 0.065] }, forearmR: { r: [0.056, 0.436, 0] } }),
  pose(BROSSE_CORPS, { head: { r: [-0.12, 0, 0] }, armR: { r: [-1.512, 0.473, 0.507], p: [0.031, 0.05, 0.09] }, forearmR: { r: [0.2, 0.428, 0] } }),
];

/** Patte gauche le long du corps, un peu en avant (démo). */
const leftArm: Pose = { armL: { r: [-0.25, 0, -0.05] }, forearmL: { r: [-0.5, 0, 0] } };

// Démo (brosse factice de la vitrine) : angles d'origine.
const ZONES_DEMO: Pose[] = [
  pose(leftArm, { armR: { r: [-1.59, 0.97, 0.16], p: [0.02, 0.03, 0.06] }, forearmR: { r: [-0.17, -0.04, 0] }, head: { r: [0.02, 0, 0] } }),
  pose(leftArm, { armR: { r: [-1.47, 0.49, 0.44], p: [0.05, 0.02, 0.07] }, forearmR: { r: [-0.37, 0.11, 0] }, head: { r: [0.02, -0.16, -0.05] }, neck: { r: [0, -0.05, 0] } }),
  pose(leftArm, { armR: { r: [-0.77, 1.21, -0.86], p: [-0.02, 0.04, 0.05] }, forearmR: { r: [-0.45, -0.23, 0] }, head: { r: [0.02, 0.16, 0.05] }, neck: { r: [0, 0.05, 0] } }),
  pose(leftArm, { armR: { r: [-1.35, 0.75, 0.01], p: [0.03, 0.02, 0.07] }, forearmR: { r: [-0.44, 0.18, 0] }, head: { r: [-0.1, 0, 0] } }),
];

export interface BrushOptions {
  zones?: Pose[];
  /** Objets tenus par le clip (démo). Sans : la brosse est tenue par la mise en scène (maison). */
  props?: ClipDef['props'];
  /** Brossage de la maison : va-et-vient par l'épaule, queue qui frétille. */
  maison?: boolean;
}

/**
 * Brossage en 4 zones de `zone` secondes. Va-et-vient de la brosse à 4,5 Hz : horizontal devant et en bas,
 * vertical sur les côtés ; la tête compense un peu. Événements `zone1`…`zone4`, `mousse`, `joie`.
 */
export function makeBrushTeeth(zone = 4, name = 'brushTeeth', opts: BrushOptions = {}): ClipDef {
  const Z = zone;
  const D = 4 * Z;
  const zones = opts.zones ?? ZONES_DEMO;
  const maison = !!opts.maison;
  const tr = Math.min(0.45, Z * 0.15);
  const keys: PoseKey[] = [];
  const osc: Oscillator[] = [];
  zones.forEach((zp, i) => {
    const t0 = i * Z;
    keys.push({ t: t0 + (i === 0 ? 0 : tr), pose: zp });
    // Sur les longues zones, la tête dodeline doucement (il chantonne).
    if (Z > 8) keys.push({ t: t0 + Z * 0.5, pose: pose(zp, { head: { r: [0.02, 0.03, i % 2 ? -0.07 : 0.07] } }) });
    keys.push({ t: t0 + Z - (i === 3 ? tr : 0.001), pose: zp });
    const vertical = i === 1 || i === 2;
    if (maison) {
      // L'épaule glisse de ±2 cm dans le repère de la poitrine : la brosse frotte de haut en bas devant,
      // d'avant en arrière sur les côtés.
      osc.push({ joint: 'armR', ch: 'p', axis: vertical ? 0 : 1, amp: 0.02, freq: 4.5, from: t0 + tr, to: t0 + Z - 0.05, fade: 0.15 });
    } else {
      osc.push({ joint: 'forearmR', ch: 'p', axis: vertical ? 1 : 0, amp: 0.03, freq: 4.5, from: t0 + tr, to: t0 + Z - 0.05, fade: 0.15 });
    }
    osc.push({ joint: 'head', ch: 'r', axis: vertical ? 0 : 1, amp: -0.025, freq: 4.5, from: t0 + tr, to: t0 + Z - 0.05, fade: 0.15 });
  });
  // Les oreilles battent la mesure ; le corps se dandine.
  osc.push({ joint: 'chest', ch: 'r', axis: 2, amp: 0.03, freq: 1.1 });
  osc.push({ joint: 'earR2', ch: 'r', axis: 0, amp: 0.12, freq: 1.1, phase: 0.6 });
  if (maison) {
    osc.push({ joint: 'tail', ch: 'r', axis: 1, amp: 0.25, freq: 1.1 });
    // Il danse en se brossant : petit rebond à chaque temps, le pied gauche bat la mesure.
    osc.push({ joint: 'hips', ch: 'p', axis: 1, amp: 0.006, freq: 2.2 });
    osc.push({ joint: 'footL', ch: 'r', axis: 0, amp: 0.18, freq: 1.1, phase: 1.2 });
    osc.push({ joint: 'earL2', ch: 'r', axis: 0, amp: 0.1, freq: 1.1 });
    // Mousse sur le nez : la tête secoue un peu (« oh ! »), puis il pouffe.
    const n = DENTS_T.nezMousse;
    osc.push({ joint: 'head', ch: 'r', axis: 2, amp: 0.07, freq: 3.2, from: n + 0.6, to: n + 1.8, fade: 0.15 });
    osc.push({ joint: 'chest', ch: 'p', axis: 1, amp: 0.006, freq: 5, from: n + 0.6, to: n + 1.8, fade: 0.15 });
  }
  const faceKeys: FaceKey[] = [{ t: 0, eyes: 'open', mouth: 'teeth' }];
  // Clins d'œil de contentement, plus nombreux sur les longues zones.
  const blinks = Z > 8 ? [0.3, 0.7] : [0.5];
  for (let i = 0; i < 4; i++) {
    for (const b of blinks) {
      faceKeys.push({ t: i * Z + Z * b, eyes: 'happy', mouth: 'teeth' });
      faceKeys.push({ t: i * Z + Z * b + 0.9, eyes: 'open', mouth: 'teeth' });
    }
  }
  if (maison && D > DENTS_T.nezMousse + 3) {
    // Les clins d'œil automatiques ne doivent pas chevaucher la surprise.
    const n = DENTS_T.nezMousse;
    for (let i = faceKeys.length - 1; i >= 0; i--) {
      const k = faceKeys[i] as FaceKey;
      if (k.t > n - 0.2 && k.t < n + 2.6) faceKeys.splice(i, 1);
    }
    faceKeys.push(
      { t: n, eyes: 'wide', mouth: 'o' },
      { t: n + 0.6, eyes: 'happy', mouth: 'teeth' },
      { t: n + 2.0, eyes: 'open', mouth: 'teeth' },
    );
  }
  faceKeys.sort((a, b) => a.t - b.t);
  return {
    name,
    duration: D,
    loop: true,
    base: POSES.stool,
    keys,
    osc,
    faceKeys,
    events: [
      { t: 0, name: 'zone1' },
      { t: 0, name: 'mousse' },
      { t: Z, name: 'zone2' },
      { t: Z, name: 'mousse' },
      { t: Z * 1.5, name: 'joie' },
      { t: 2 * Z, name: 'zone3' },
      { t: 2 * Z, name: 'mousse' },
      { t: 3 * Z, name: 'zone4' },
      { t: 3 * Z, name: 'mousse' },
      { t: Z * 3.5, name: 'joie' },
      ...(maison && D > DENTS_T.nezMousse + 3 ? [{ t: DENTS_T.nezMousse + 0.05, name: 'oreilles' }, { t: DENTS_T.nezMousse + 0.7, name: 'joie' }] : []),
    ],
    exitAt: [0, 2 * Z],
    ...(opts.props ? { props: opts.props } : {}),
  };
}

/** Brossage de démonstration (vitrine) : 4 zones de 4 s, brosse factice. */
export const brushTeeth = makeBrushTeeth(4, 'brushTeeth', { props: [{ name: 'brosse', socket: 'handR', rot: [1.64, -0.16, -0.61] }] });

/**
 * Brossage « en temps réel » : 4 zones de 30 s = 2 minutes, au rythme du sablier, avec la VRAIE brosse
 * de la maison (tenue par la mise en scène, prise GRIPS.brosseD).
 */
export const brushTeeth2min = makeBrushTeeth(30, 'brushTeeth2min', { zones: ZONES_MAISON, maison: true });

// ───────────────────────────── Après le brossage ─────────────────────────────

/** Il se penche sur le lavabo et recrache la mousse. */
export const dents_crache: ClipDef = {
  name: 'dents_crache',
  duration: 3.2,
  loop: false,
  base: S,
  keys: [
    { t: 0, pose: ZONES_MAISON[3] as Pose },
    { t: 0.6, pose: pose(PENCHE, brasD), ease: 'inOutCubic' },
    { t: T.crache - 0.15, pose: pose(PENCHE, brasD, { head: { r: [-0.08, 0, 0] }, chest: { r: [-0.06, 0, 0] } }) },
    { t: T.crache + 0.1, pose: pose(PENCHE, brasD, { head: { r: [0.12, 0, 0] }, chest: { r: [0.08, 0, 0] } }), ease: 'outQuad' },
    { t: 2.3, pose: pose(PENCHE, brasD) },
    { t: 3.2, pose: pose(CAM, brasD, { head: { r: [0.05, 0.1, 0] } }), ease: 'inOutCubic' },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'teeth' },
    { t: 0.5, eyes: 'open', mouth: 'neutral' },
    { t: T.crache - 0.1, eyes: 'closed', mouth: 'o' },
    { t: T.crache + 0.5, eyes: 'open', mouth: 'smile' },
  ],
  exitAt: [3.2],
};

/** Gobelet : il boit, gargouille la tête en arrière, recrache, repose le gobelet. */
export const dents_rince: ClipDef = {
  name: 'dents_rince',
  duration: 6.2,
  loop: false,
  base: S,
  keys: [
    { t: 0, pose: pose(CAM, brasD) },
    { t: T.rincePasseG, pose: PASSE, ease: 'inOutCubic' },
    { t: 0.9, pose: TIENT },
    { t: 1.3, pose: pose(ATTEINT_GOBELET, tiptoe(0.5)), ease: 'inOutCubic' },
    { t: T.prendGobelet + 0.05, pose: pose(ATTEINT_GOBELET, tiptoe(0.6)) },
    // il boit (gobelet aux lèvres)
    { t: T.boitFrom, pose: BOIT, ease: 'inOutCubic' },
    { t: T.boitFrom + 0.35, pose: pose(BOIT, { head: { r: [-0.08, 0, 0] }, forearmR: { r: [-0.12, 0, 0] } }) },
    // gargouille, tête en arrière, gobelet un peu baissé
    { t: T.gargouilleFrom, pose: pose(CAM, tientG, brasD, { chest: { r: [-0.12, 0, 0] }, head: { r: [-0.4, 0.15, 0] }, neck: { r: [-0.1, 0, 0] } }), ease: 'outQuad' },
    { t: T.gargouilleTo, pose: pose(CAM, tientG, brasD, { chest: { r: [-0.12, 0, 0] }, head: { r: [-0.38, 0.1, 0.05] }, neck: { r: [-0.1, 0, 0] } }) },
    { t: 4.05, pose: pose(PENCHE, tientG, brasD), ease: 'inOutCubic' },
    { t: T.rinceCrache - 0.1, pose: pose(PENCHE, tientG, brasD, { head: { r: [-0.08, 0, 0] } }) },
    { t: T.rinceCrache + 0.15, pose: pose(PENCHE, tientG, brasD, { head: { r: [0.12, 0, 0] }, chest: { r: [0.06, 0, 0] } }), ease: 'outQuad' },
    { t: 5.15, pose: pose(ATTEINT_GOBELET, tiptoe(0.5)), ease: 'inOutCubic' },
    { t: T.poseGobelet + 0.05, pose: pose(ATTEINT_GOBELET, tiptoe(0.6)) },
    { t: 6.2, pose: TIENT, ease: 'inOutCubic' },
  ],
  osc: [
    // gargouillis : la tête tremblote
    { joint: 'head', ch: 'r', axis: 2, amp: 0.06, freq: 7, from: T.gargouilleFrom + 0.1, to: T.gargouilleTo, fade: 0.1 },
    { joint: 'chest', ch: 'p', axis: 1, amp: 0.006, freq: 7, from: T.gargouilleFrom + 0.1, to: T.gargouilleTo, fade: 0.1 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: T.boitFrom - 0.2, eyes: 'open', mouth: 'o' },
    { t: T.gargouilleFrom, eyes: 'closed', mouth: 'o' },
    { t: T.gargouilleTo, eyes: 'open', mouth: 'neutral' },
    { t: T.rinceCrache - 0.1, eyes: 'closed', mouth: 'o' },
    { t: T.rinceCrache + 0.5, eyes: 'open', mouth: 'smile' },
  ],
  events: [{ t: T.gargouilleFrom + 0.1, name: 'oreilles' }],
  exitAt: [6.2],
};

/** La brosse retourne dans le gobelet. */
export const dents_range: ClipDef = {
  name: 'dents_range',
  duration: 3.0,
  loop: false,
  base: S,
  keys: [
    { t: 0, pose: TIENT },
    { t: T.rangePasseD, pose: PASSE, ease: 'inOutCubic' },
    { t: 1.35, pose: pose(ATTEINT_BROSSE, tiptoe(0.6)), ease: 'inOutCubic' },
    { t: T.poseBrosse + 0.05, pose: pose(ATTEINT_BROSSE, tiptoe(0.7)) },
    { t: 2.3, pose: pose(CAM, { head: { r: [0.05, 0.1, 0] } }), ease: 'inOutCubic' },
    { t: 3.0, pose: CAM },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 1.2, eyes: 'open', mouth: 'neutral' },
    { t: 2.0, eyes: 'open', mouth: 'smile' },
  ],
  exitAt: [3.0],
};

/** GRAND sourire : les dents brillent (étincelles de la mise en scène), la queue frétille. */
export const dents_sourire: ClipDef = {
  name: 'dents_sourire',
  duration: 3.6,
  loop: false,
  base: S,
  keys: [
    { t: 0, pose: CAM },
    { t: 0.25, pose: pose(CAM, { hips: { p: [0, -0.025, 0], s: [1.04, 0.94, 1.04] } }), ease: 'inQuad' },
    { t: 0.5, pose: pose(SOURIRE, { hips: { p: [0, 0.05, 0] } }), ease: 'outBack' },
    { t: 0.75, pose: SOURIRE, ease: 'inQuad' },
    { t: 2.8, pose: pose(SOURIRE, { head: { r: [0, 0.05, -0.2] } }) },
    { t: 3.6, pose: pose(CAM, { head: { r: [0, 0.15, 0] } }), ease: 'inOutCubic' },
  ],
  osc: [{ joint: 'chest', ch: 'r', axis: 2, amp: 0.05, freq: 2, from: 0.8, to: 2.8, fade: 0.2 }],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 0.4, eyes: 'happy', mouth: 'teeth' },
    { t: 3.0, eyes: 'happy', mouth: 'smile' },
  ],
  events: [
    { t: 0.5, name: 'joie' },
    { t: 1.4, name: 'oreilles' },
  ],
  exitAt: [3.6],
};

/** Clips des dents (pour l'inventaire du groupe). */
export const CLIPS_DENTS: Record<string, ClipDef> = {
  dents_prend,
  dents_dentifrice,
  dents_sablier,
  brushTeeth2min,
  dents_crache,
  dents_rince,
  dents_range,
  dents_sourire,
};
