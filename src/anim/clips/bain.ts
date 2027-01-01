import { POSES, pose } from '../poses';
import type { ClipDef, Pose } from '../types';
import { miroir } from './cuisine';

/**
 * LE BAIN, assis dans la baignoire (ancre `sdb.bain`), face à la caméra, l'eau au ventre, les pieds qui
 * dépassent de la mousse. Mise en scène (mousse, bulles, canard, éponge, douchette, serviette) :
 * scene/stages/bain.ts, pilotée par les instants de BAIN_T.
 *
 * Boucle d'une minute : l'éponge → les cheveux (chapeau de mousse) → souffler la mousse → la barbe →
 * le canard → les éclaboussures → le rinçage. En fin de créneau : rinçage, serviette, tout propre.
 *
 * Les bras sont courts : les atteintes (IK hors ligne) avancent un peu l'épaule et allongent le bras (`s`),
 * tricherie invisible dans la mousse.
 */

/** Instants partagés avec la mise en scène (s, dans chaque clip). */
export const BAIN_T = {
  eponge: { prend: 0.75, ventre: 1.9, joue: 5.0, bras: 6.9, rend: 9.5, duree: 10.6 },
  tete: { frotte: 0.7, fini: 6.3, tada: 7.5, duree: 9.4 },
  souffle: { puise: 0.55, souffle: 2.5, fin: 4.0, pop: 5.75, duree: 7.6 },
  barbe: { puise: 0.5, pose: 1.2, posee: 2.1, rit: 4.6, duree: 7.4 },
  canard: { pousse: 1.15, revient: 2.9, appuie: 3.5, lache: 4.9, plouf: 6.1, duree: 9.6 },
  /** Tapes dans l'eau : patte droite, gauche, droite… puis les deux. */
  eclabousse: { tapes: [0.55, 1.0, 1.45, 1.9, 2.3, 2.7], deux: 3.5, yeux: 5.3, duree: 7.2 },
  rince: { prend: 0.75, eau: 1.9, mousse: 2.6, barbe: 4.1, coupe: 6.2, rend: 7.0, secoue: 7.4, duree: 9.8 },
  /** La serviette vole, se pose sur sa tête, il frotte, se cache dessous, puis « coucou ! ». */
  seche: { vole: 0.1, tete: 1.0, frotte: 1.3, cache: 3.75, coucou: 5.0, duree: 7.6 },
} as const;

const T = BAIN_T;

// ───────────────────────────── Postures ─────────────────────────────

/** Assis dans l'eau : jambes écartées, les pieds dépassent de la mousse (coussinets vers la caméra). */
export const ASSIS_BAIN: Pose = pose(POSES.sit, {
  hips: { r: [0.02, 0, 0] },
  chest: { r: [-0.05, 0, 0] },
  legL: { r: [-0.02, 0, 0.06], p: [0.08, 0.02, 0.02] },
  legR: { r: [-0.02, 0, -0.06], p: [-0.08, 0.02, 0.02] },
  // Bras au repos neutre : chaque pose donne les siens en entier.
  armL: { r: [0.45, 0, 0.12] },
  armR: { r: [0.45, 0, -0.12] },
  forearmL: { r: [0.35, 0, 0] },
  forearmR: { r: [0.35, 0, 0] },
});
const S = ASSIS_BAIN;

/** Patte droite / gauche posée sur la mousse. */
const reposD: Pose = { armR: { r: [-0.67, -0.21, -0.08], p: [0, -0.03, 0.07] }, forearmR: { r: [0.28, 0.19, 0] } };
const reposG: Pose = miroir(reposD);
const REPOS = pose(reposD, reposG, { head: { r: [-0.02, 0, 0] } });

// ── Éponge (patte droite)
const PREND_EPONGE = pose(reposG, {
  hips: { r: [0.1, 0.1, 0.1], p: [-0.05, 0, 0.03] },
  chest: { r: [0.1, 0.15, 0.2] },
  head: { r: [0.14, -0.42, 0.0] },
  armR: { r: [-0.49, 0.37, -0.9], p: [-0.01, 0.02, 0.02], s: [1, 1.15, 1] },
  forearmR: { r: [-0.7, 0.03, 0] },
});
const MONTRE_EPONGE = pose(reposG, {
  head: { r: [-0.04, -0.08, 0.1] },
  armR: { r: [0.21, 0.76, -1.78], p: [-0.01, 0.06, 0.08] },
  forearmR: { r: [-0.28, -0.04, 0] },
});
const frotteTronc: Pose = { chest: { r: [0.02, 0.3, 0] }, head: { r: [0.1, -0.22, 0.05] } };
const VENTRE_D = pose(reposG, frotteTronc, { armR: { r: [-1.26, 0.29, 0.54], p: [-0.02, 0, 0.04], s: [1, 1.19, 1] }, forearmR: { r: [-0.07, -0.23, 0] } });
const VENTRE_G = pose(reposG, frotteTronc, { armR: { r: [-1.09, -0.3, 0.78], p: [-0.01, 0, 0.08], s: [1, 1.3, 1] }, forearmR: { r: [0.13, 0.19, 0] }, head: { r: [0, 0.02, -0.06] } });
const JOUE = pose(reposG, { head: { r: [-0.04, 0.05, 0.16] }, armR: { r: [-1.77, 0.43, -0.07], p: [-0.02, 0.07, 0.08] }, forearmR: { r: [-0.35, -0.32, 0] } });
/** Bras gauche tendu devant lui, que l'éponge parcourt. */
const brasTendu: Pose = { chest: { r: [0.02, 0.24, 0] }, head: { r: [0.14, 0.12, -0.08] }, armL: { r: [-1.38, 0.04, -0.3], p: [-0.03, -0.01, 0.08], s: [1, 1.2, 1] }, forearmL: { r: [0.07, -0.12, 0] } };
const BRAS_1 = pose(brasTendu, { armR: { r: [-1.33, -0.45, 0.75], p: [0.05, 0, 0.08], s: [1, 1.3, 1] }, forearmR: { r: [0, 0.1, 0] } });
const BRAS_2 = pose(brasTendu, { armR: { r: [-1.45, -0.3, 0.6], p: [0.03, 0.02, 0.08], s: [1, 1.2, 1] }, forearmR: { r: [-0.25, 0.1, 0] } });

// ── Cheveux : tête penchée vers nous, les deux pattes devant, dans la mousse. L'avant-bras plié hérite de
//    l'allongement du bras dans son épaisseur : son échelle z le corrige, sinon il devient tout plat.
const teteD: Pose = { armR: { r: [-1, 1.07, -0.75], p: [-0.06, 0.1, 0.02], s: [1, 1.2, 1] }, forearmR: { r: [-0.93, 0, 0], s: [1, 1.4, 0.86] } };
const teteHautD: Pose = { armR: { r: [-1, 1.6, -1.14], p: [-0.06, 0.09, 0.09], s: [1, 1.4, 1] }, forearmR: { r: [-0.59, -0.04, 0], s: [1, 1.4, 0.82] } };
const teteBaissee: Pose = { neck: { p: [0, -0.09, 0.02] }, head: { r: [0.32, 0, 0] } };
const TETE = pose(teteD, miroir(teteD), teteBaissee);
/** Une patte monte pendant que l'autre descend, la tête suit. */
const TETE_A = pose(teteHautD, miroir(teteD), teteBaissee, { head: { r: [0, 0.05, -0.07] } });
const TETE_B = pose(teteD, miroir(teteHautD), teteBaissee, { head: { r: [0, -0.05, 0.07] } });

// ── Mousse dans les pattes
const puiseD: Pose = { armR: { r: [-1.12, -0.72, 0.58], p: [-0.01, -0.05, 0.08], s: [1, 1.2, 1] }, forearmR: { r: [0.35, -0.61, 0] } };
const PUISE = pose(puiseD, miroir(puiseD), { chest: { r: [0.16, 0, 0] }, head: { r: [0.16, 0, 0] } });
const coupeD: Pose = { armR: { r: [-1.48, -0.17, 0.57], p: [0.08, -0.01, 0.08], s: [1, 1.25, 1] }, forearmR: { r: [0.21, -0.36, 0] } };
const COUPE = pose(coupeD, miroir(coupeD), { head: { r: [0.16, 0, 0] } });
/** Il souffle vers sa gauche (à droite de l'image) : les bulles traversent l'écran. */
const INSPIRE = pose(COUPE, { chest: { r: [-0.16, 0.12, 0] }, head: { r: [-0.22, 0.12, 0.05] } });
const SOUFFLE = pose(COUPE, { chest: { r: [0.06, 0.2, 0] }, neck: { p: [0, -0.02, 0.03] }, head: { r: [-0.08, 0.26, -0.05] } });
const REGARDE_BULLES = pose(reposD, reposG, { chest: { r: [-0.06, 0.08, 0] }, head: { r: [-0.24, 0.34, 0.1] } });
const TOUCHE_BULLE = pose(reposD, {
  chest: { r: [-0.04, 0, -0.08] },
  head: { r: [-0.12, 0.36, -0.04] },
  armL: { r: [-0.48, -0.65, 1.5], p: [0.03, 0.05, 0.04], s: [1, 1.1, 1] },
  forearmL: { r: [0.11, -0.05, 0] },
});

// ── Barbe
const mentonD: Pose = { armR: { r: [-1.63, -0.12, 0.5], p: [0.07, 0.02, 0.08], s: [1, 1.2, 1] }, forearmR: { r: [0, 0.23, 0] } };
const MENTON = pose(mentonD, miroir(mentonD), { head: { r: [0.02, 0, 0] } });
const caresseHaut: Pose = { armR: { r: [-1.63, -0.12, 0.56], p: [0.08, 0.02, 0.08], s: [1, 1.25, 1] }, forearmR: { r: [0, 0.1, 0] } };
const caresseBas: Pose = { armR: { r: [-1.3, -0.25, 0.68], p: [0.08, -0.02, 0.08], s: [1, 1.3, 1] }, forearmR: { r: [0.15, -0.25, 0] } };
const fier: Pose = { chest: { r: [-0.1, -0.06, 0] }, head: { r: [-0.1, -0.1, -0.1] } };
const CARESSE_H = pose(reposG, fier, caresseHaut);
const CARESSE_B = pose(reposG, fier, caresseBas);
/** « Ho ho ho ! » : les deux pattes sur le ventre. */
const ventreD: Pose = { armR: { r: [-1.2, 0.2, 0.42], p: [0, 0, 0.05], s: [1, 1.15, 1] }, forearmR: { r: [-0.1, -0.1, 0] } };
const HOHO = pose(ventreD, miroir(ventreD), { chest: { r: [-0.12, 0, 0] }, head: { r: [-0.1, 0, 0.06] } });

// ── Canard (à sa gauche)
const TEND_G = pose(reposD, { chest: { r: [0.05, 0, -0.04] }, head: { r: [0.1, 0.42, -0.06] }, armL: { r: [-0.72, -0.08, -0.03], p: [0.01, -0.03, 0.06] }, forearmL: { r: [0.28, 0.06, 0] } });
const POUSSE_G = pose(reposD, { chest: { r: [0.08, 0, -0.14] }, head: { r: [0.1, 0.48, -0.1] }, armL: { r: [-1.01, 0.2, 0.42], p: [0.04, -0.02, 0.07], s: [1, 1.1, 1] }, forearmL: { r: [-0.12, 0.1, 0] } });
const APPUIE_G = pose(reposD, { chest: { r: [0.08, 0, -0.1] }, head: { r: [0.1, 0.44, -0.08] }, armL: { r: [-0.27, -0.43, 0.8], p: [0.02, 0.01, 0.06] }, forearmL: { r: [-0.44, -0.02, 0] } });
const COULE_G = pose(reposD, { chest: { r: [0.12, 0, -0.16] }, head: { r: [0.04, 0.2, -0.16] }, armL: { r: [-0.61, -0.16, 0.3], p: [0.05, -0.01, 0.07], s: [1, 1.11, 1] }, forearmL: { r: [-0.15, 0.11, 0] } });

// ── Éclaboussures
const hautG: Pose = { armL: { r: [-0.48, -0.65, 1.38], p: [0.02, 0.03, 0.04] }, forearmL: { r: [0.11, -0.05, 0] } };
const tapeG: Pose = { armL: { r: [-0.76, 0.16, -0.1], p: [0.03, -0.07, 0.08] }, forearmL: { r: [0.01, -0.1, 0] } };
const hautD = miroir(hautG);
const tapeD = miroir(tapeG);
const BRAS_EN_L_AIR = pose(hautG, hautD, { chest: { r: [-0.1, 0, 0] }, head: { r: [-0.12, 0, 0.08] } });
const yeuxD: Pose = { armR: { r: [-1.99, 0.05, 0.63], p: [-0.07, 0.07, 0.08], s: [1, 1.25, 1] }, forearmR: { r: [-0.15, 0.16, 0] } };
const YEUX = pose(yeuxD, miroir(yeuxD), { neck: { p: [0, -0.02, 0] }, head: { r: [0.16, 0, 0] } });

// ── Douchette (patte gauche)
const PREND_DOUCHE = pose(reposD, {
  hips: { p: [0.06, 0, 0.02], r: [0, 0, -0.08] },
  chest: { r: [0.05, 0, -0.2] },
  head: { r: [0.14, 0.5, -0.04] },
  armL: { r: [-0.34, 0.05, 1.15], p: [0.03, -0.01, 0], s: [1, 1.1, 1] },
  forearmL: { r: [-0.13, -0.35, 0] },
});
const doucheG: Pose = { armL: { r: [-0.22, -0.7, 1.95], p: [0.06, 0.07, 0.04], s: [1, 1.1, 1] }, forearmL: { r: [-0.23, 0.12, 0] } };
const DOUCHE = pose(doucheG, reposD, { neck: { p: [0, -0.03, 0] }, head: { r: [0.1, 0, -0.1] } });
const DOUCHE_FROTTE = pose(doucheG, teteD, { neck: { p: [0, -0.06, 0.01] }, head: { r: [0.2, 0, 0.06] } });

// ── Serviette
const secheD: Pose = { armR: { r: [-0.94, 0.85, -0.89], p: [-0.06, 0.1, 0.09], s: [1, 1.16, 1] }, forearmR: { r: [-1.06, 0.01, 0], s: [1, 1.45, 0.88] } };
const secheHautD: Pose = { armR: { r: [-1.16, 1.49, -0.92], p: [-0.06, 0.1, 0.1], s: [1, 1.49, 1] }, forearmR: { r: [-0.63, -0.11, 0], s: [1, 1.45, 0.78] } };
const secheBaissee: Pose = { neck: { p: [0, -0.08, 0.02] }, head: { r: [0.24, 0, 0] } };
/** Il frotte : une patte monte sur la serviette pendant que l'autre descend, la tête suit. */
const SECHE_A = pose(secheHautD, miroir(secheD), secheBaissee, { head: { r: [0, 0.06, -0.09] } });
const SECHE_B = pose(secheD, miroir(secheHautD), secheBaissee, { head: { r: [0, -0.06, 0.09] } });
/** Caché : les deux pattes tiennent le bord de la serviette devant son visage. */
const cacheD: Pose = { armR: { r: [-1.11, 1.13, -0.53], p: [-0.06, -0.04, 0.01], s: [1, 1.28, 1] }, forearmR: { r: [-0.58, 0.02, 0], s: [1, 1.3, 0.87] } };
const CACHE = pose(cacheD, miroir(cacheD), { neck: { p: [0, -0.04, 0.01] }, head: { r: [0.08, 0, 0] } });
const tientD: Pose = { armR: { r: [-1.44, -0.2, 0.58], p: [0.06, -0.01, 0.08], s: [1, 1.2, 1] }, forearmR: { r: [0.13, 0.07, 0] } };
const BLOTTI = pose(tientD, miroir(tientD), { head: { r: [0.02, 0, 0.1] } });

/** Orteils qui gigotent dans la mousse. */
const orteils: NonNullable<ClipDef['osc']> = [
  { joint: 'footL', ch: 'r', axis: 0, amp: 0.14, freq: 1.1 },
  { joint: 'footR', ch: 'r', axis: 0, amp: 0.14, freq: 1.1, phase: 1.6 },
];

// ───────────────────────────── Clips ─────────────────────────────

/** Il prend l'éponge, la montre, se frotte le ventre en rond, la joue, puis le bras. */
export const bain_eponge: ClipDef = {
  name: 'bain_eponge',
  duration: T.eponge.duree,
  loop: false,
  base: S,
  keys: [
    { t: 0, pose: REPOS },
    { t: T.eponge.prend - 0.1, pose: PREND_EPONGE, ease: 'inOutCubic' },
    { t: T.eponge.prend + 0.1, pose: PREND_EPONGE },
    { t: 1.3, pose: MONTRE_EPONGE, ease: 'outBack' },
    { t: 1.6, pose: MONTRE_EPONGE },
    { t: T.eponge.ventre, pose: VENTRE_D },
    ...[0, 1, 2, 3, 4, 5].map((i) => ({ t: T.eponge.ventre + 0.45 * (i + 1), pose: i % 2 ? VENTRE_D : VENTRE_G })),
    { t: T.eponge.joue, pose: JOUE, ease: 'inOutCubic' as const },
    { t: T.eponge.joue + 1.4, pose: pose(JOUE, { head: { r: [0, 0, 0.06] } }) },
    { t: T.eponge.bras, pose: BRAS_1, ease: 'inOutCubic' as const },
    ...[0, 1, 2, 3].map((i) => ({ t: T.eponge.bras + 0.5 * (i + 1), pose: i % 2 ? BRAS_1 : BRAS_2 })),
    { t: T.eponge.rend - 0.05, pose: PREND_EPONGE, ease: 'inOutCubic' as const },
    { t: T.eponge.rend + 0.15, pose: PREND_EPONGE },
    { t: T.eponge.duree, pose: REPOS, ease: 'inOutCubic' as const },
  ],
  osc: [
    ...orteils,
    // Ronds sur le ventre (le va-et-vient gauche-droite est dans les clés), petits frottements sur la joue.
    { joint: 'armR', ch: 'r', axis: 0, amp: 0.17, freq: 1.11, phase: Math.PI / 2, from: T.eponge.ventre, to: 4.6, fade: 0.25 },
    { joint: 'armR', ch: 'r', axis: 0, amp: 0.13, freq: 2.4, from: T.eponge.joue, to: T.eponge.joue + 1.4, fade: 0.15 },
    { joint: 'head', ch: 'r', axis: 2, amp: 0.035, freq: 2.4, from: T.eponge.joue, to: T.eponge.joue + 1.4, fade: 0.15 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 1.05, eyes: 'happy', mouth: 'open' },
    { t: 1.9, eyes: 'open', mouth: 'smile' },
    { t: 3.0, eyes: 'happy', mouth: 'smile' },
    { t: 4.3, eyes: 'open', mouth: 'smile' },
    { t: T.eponge.joue - 0.1, eyes: 'closed', mouth: 'smile' },
    { t: T.eponge.bras - 0.3, eyes: 'open', mouth: 'smile' },
    { t: 8.2, eyes: 'happy', mouth: 'open' },
    { t: 9.2, eyes: 'open', mouth: 'smile' },
  ],
  events: [{ t: 1.2, name: 'joie' }],
  exitAt: [T.eponge.duree],
};

/** Il se frotte la tête des deux pattes : la mousse monte en chapeau. Il la découvre, tout fier. */
export const bain_tete: ClipDef = {
  name: 'bain_tete',
  duration: T.tete.duree,
  loop: false,
  base: S,
  keys: [
    { t: 0, pose: REPOS },
    { t: T.tete.frotte - 0.1, pose: TETE, ease: 'inOutCubic' },
    ...Array.from({ length: 13 }, (_, i) => ({ t: T.tete.frotte + 0.3 + i * 0.4, pose: i % 2 ? TETE_A : TETE_B })),
    { t: T.tete.fini, pose: TETE },
    { t: T.tete.fini + 0.5, pose: pose(reposD, reposG, { chest: { r: [-0.08, 0, 0] }, head: { r: [-0.26, 0, 0.05] } }), ease: 'inOutCubic' },
    { t: 7.2, pose: pose(reposD, reposG, { chest: { r: [-0.08, 0, 0] }, head: { r: [-0.26, 0, -0.08] } }) },
    { t: T.tete.tada, pose: BRAS_EN_L_AIR, ease: 'outBack' },
    { t: 8.6, pose: pose(BRAS_EN_L_AIR, { head: { r: [0.04, 0, -0.18] } }) },
    { t: T.tete.duree, pose: REPOS, ease: 'inOutCubic' },
  ],
  osc: [
    ...orteils,
    // Petits cercles des pattes dans la mousse, en plus du grand va-et-vient des clés.
    { joint: 'armL', ch: 'r', axis: 1, amp: 0.14, freq: 2.5, from: T.tete.frotte, to: T.tete.fini, fade: 0.25 },
    { joint: 'armR', ch: 'r', axis: 1, amp: 0.14, freq: 2.5, phase: Math.PI, from: T.tete.frotte, to: T.tete.fini, fade: 0.25 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 0.5, eyes: 'closed', mouth: 'smile' },
    { t: 2.4, eyes: 'happy', mouth: 'open' },
    { t: 3.4, eyes: 'closed', mouth: 'smile' },
    { t: 5.2, eyes: 'happy', mouth: 'open' },
    { t: T.tete.fini + 0.2, eyes: 'wide', mouth: 'o' },
    { t: T.tete.tada - 0.15, eyes: 'happy', mouth: 'open' },
    { t: 8.9, eyes: 'open', mouth: 'smile' },
  ],
  events: [
    { t: T.tete.tada, name: 'joie' },
    { t: T.tete.tada + 0.5, name: 'oreilles' },
  ],
  exitAt: [T.tete.duree],
};

/** Il puise de la mousse, souffle dessus : des bulles s'envolent, il les suit des yeux et en éclate une. */
export const bain_souffle: ClipDef = {
  name: 'bain_souffle',
  duration: T.souffle.duree,
  loop: false,
  base: S,
  keys: [
    { t: 0, pose: REPOS },
    { t: T.souffle.puise - 0.05, pose: PUISE, ease: 'inOutCubic' },
    { t: T.souffle.puise + 0.15, pose: PUISE },
    { t: 1.2, pose: COUPE, ease: 'outBack' },
    { t: 1.7, pose: pose(COUPE, { head: { r: [0, 0, 0.08] } }) },
    { t: 2.2, pose: INSPIRE },
    { t: T.souffle.souffle, pose: SOUFFLE, ease: 'outCubic' },
    { t: T.souffle.fin, pose: pose(SOUFFLE, { chest: { r: [0.04, 0, 0] }, head: { r: [-0.04, 0.05, 0] } }) },
    { t: 4.6, pose: REGARDE_BULLES, ease: 'inOutCubic' },
    { t: 5.3, pose: pose(REGARDE_BULLES, { head: { r: [-0.04, 0.05, -0.12] } }) },
    { t: T.souffle.pop, pose: TOUCHE_BULLE, ease: 'outCubic' },
    { t: 6.0, pose: TOUCHE_BULLE },
    { t: 6.45, pose: pose(BRAS_EN_L_AIR, { chest: { r: [0.06, 0, 0] } }), ease: 'outBack' },
    { t: 6.9, pose: pose(BRAS_EN_L_AIR, { head: { r: [0, 0, -0.14] } }) },
    { t: T.souffle.duree, pose: REPOS, ease: 'inOutCubic' },
  ],
  osc: orteils,
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 1.1, eyes: 'happy', mouth: 'open' },
    { t: 1.9, eyes: 'closed', mouth: 'o' },
    { t: 2.4, eyes: 'open', mouth: 'o' },
    { t: T.souffle.fin, eyes: 'wide', mouth: 'open' },
    { t: 5.2, eyes: 'open', mouth: 'smile' },
    { t: T.souffle.pop + 0.05, eyes: 'wide', mouth: 'o' },
    { t: 6.2, eyes: 'happy', mouth: 'open' },
    { t: 7.2, eyes: 'open', mouth: 'smile' },
  ],
  events: [
    { t: T.souffle.pop + 0.05, name: 'oreilles' },
    { t: 6.3, name: 'joie' },
  ],
  exitAt: [T.souffle.duree],
};

/** Une barbe de mousse : il se la pose, la caresse d'un air sérieux, puis rit en se tenant le ventre. */
export const bain_barbe: ClipDef = {
  name: 'bain_barbe',
  duration: T.barbe.duree,
  loop: false,
  base: S,
  keys: [
    { t: 0, pose: REPOS },
    { t: T.barbe.puise - 0.05, pose: PUISE, ease: 'inOutCubic' },
    { t: T.barbe.puise + 0.1, pose: PUISE },
    { t: T.barbe.pose, pose: MENTON, ease: 'inOutCubic' },
    { t: T.barbe.posee, pose: MENTON },
    { t: 2.6, pose: pose(reposG, fier, caresseHaut), ease: 'inOutCubic' },
    { t: 3.1, pose: CARESSE_B },
    { t: 3.5, pose: CARESSE_H },
    { t: 4.05, pose: CARESSE_B },
    { t: T.barbe.rit, pose: HOHO, ease: 'outBack' },
    { t: 6.4, pose: pose(HOHO, { head: { r: [0.06, 0, -0.14] } }) },
    { t: T.barbe.duree, pose: REPOS, ease: 'inOutCubic' },
  ],
  osc: [
    ...orteils,
    { joint: 'armL', ch: 'r', axis: 0, amp: 0.09, freq: 3, from: T.barbe.pose, to: T.barbe.posee, fade: 0.15 },
    { joint: 'armR', ch: 'r', axis: 0, amp: 0.09, freq: 3, phase: Math.PI, from: T.barbe.pose, to: T.barbe.posee, fade: 0.15 },
    { joint: 'chest', ch: 'r', axis: 0, amp: 0.06, freq: 3.4, from: T.barbe.rit + 0.1, to: 6.4, fade: 0.2 },
    { joint: 'hips', ch: 'p', axis: 1, amp: 0.012, freq: 3.4, from: T.barbe.rit + 0.1, to: 6.4, fade: 0.2 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 1.1, eyes: 'closed', mouth: 'smile' },
    { t: T.barbe.posee + 0.15, eyes: 'half', mouth: 'neutral' },
    { t: T.barbe.rit - 0.1, eyes: 'happy', mouth: 'open' },
    { t: 6.6, eyes: 'open', mouth: 'smile' },
  ],
  events: [
    { t: T.barbe.rit, name: 'joie' },
    { t: 5.4, name: 'oreilles' },
  ],
  exitAt: [T.barbe.duree],
};

/** Il pousse le canard, puis l'enfonce sous l'eau et le lâche : il jaillit, fait une cabriole, plouf ! */
export const bain_canard: ClipDef = {
  name: 'bain_canard',
  duration: T.canard.duree,
  loop: false,
  base: S,
  keys: [
    { t: 0, pose: REPOS },
    { t: 0.8, pose: TEND_G, ease: 'inOutCubic' },
    { t: T.canard.pousse, pose: POUSSE_G, ease: 'outCubic' },
    { t: 1.6, pose: TEND_G },
    { t: 2.3, pose: pose(reposD, reposG, { head: { r: [0.06, 0.4, 0.06] } }) },
    { t: T.canard.revient, pose: pose(reposD, reposG, { head: { r: [0.06, 0.32, -0.06] } }) },
    { t: T.canard.appuie, pose: APPUIE_G, ease: 'inOutCubic' },
    { t: 4.0, pose: COULE_G },
    { t: T.canard.lache, pose: pose(COULE_G, { head: { r: [-0.06, -0.14, 0.08] } }) },
    { t: 5.15, pose: pose(hautG, hautD, { chest: { r: [-0.08, 0, 0.06] }, head: { r: [-0.22, 0.34, 0] } }), ease: 'outBack' },
    { t: 5.8, pose: pose(hautG, hautD, { chest: { r: [-0.04, 0, 0.04] }, head: { r: [-0.1, 0.36, 0] } }) },
    { t: T.canard.plouf + 0.1, pose: pose(BRAS_EN_L_AIR, { head: { r: [0, 0.1, 0.06] } }) },
    { t: 7.5, pose: pose(BRAS_EN_L_AIR, { head: { r: [0.06, 0, -0.14] } }) },
    { t: 8.1, pose: TEND_G, ease: 'inOutCubic' },
    { t: 8.9, pose: pose(TEND_G, { head: { r: [-0.1, -0.3, 0.12] } }) },
    { t: T.canard.duree, pose: REPOS, ease: 'inOutCubic' },
  ],
  osc: [
    ...orteils,
    { joint: 'chest', ch: 'r', axis: 0, amp: 0.05, freq: 4, from: T.canard.plouf + 0.15, to: 7.5, fade: 0.2 },
    { joint: 'armL', ch: 'r', axis: 2, amp: 0.14, freq: 4, from: T.canard.plouf + 0.15, to: 7.5, fade: 0.2 },
    { joint: 'armR', ch: 'r', axis: 2, amp: -0.14, freq: 4, from: T.canard.plouf + 0.15, to: 7.5, fade: 0.2 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: T.canard.pousse, eyes: 'happy', mouth: 'open' },
    { t: 2.2, eyes: 'open', mouth: 'smile' },
    { t: 4.0, eyes: 'open', mouth: 'teeth' },
    { t: T.canard.lache, eyes: 'wide', mouth: 'o' },
    { t: T.canard.plouf + 0.05, eyes: 'happy', mouth: 'open' },
    { t: 8.0, eyes: 'open', mouth: 'smile' },
    { t: 8.6, eyes: 'happy', mouth: 'smile' },
    { t: 9.3, eyes: 'open', mouth: 'smile' },
  ],
  events: [
    { t: T.canard.lache + 0.1, name: 'oreilles' },
    { t: T.canard.plouf + 0.1, name: 'joie' },
  ],
  exitAt: [T.canard.duree],
};

/** Une tape : la patte se lève juste avant, frappe l'eau, rebondit. */
function tapes(): ClipDef['keys'] {
  const out: ClipDef['keys'] = [{ t: 0, pose: REPOS }];
  T.eclabousse.tapes.forEach((t, i) => {
    const droite = i % 2 === 0;
    const penche: Pose = { chest: { r: [0, 0, droite ? 0.07 : -0.07] }, head: { r: [0, 0, droite ? 0.1 : -0.1] } };
    out.push({ t: t - 0.2, pose: pose(droite ? hautD : tapeD, droite ? tapeG : hautG, { head: { r: [0.02, 0, 0] } }) });
    out.push({ t, pose: pose(tapeD, tapeG, penche), ease: 'inQuad' });
  });
  return out;
}

/** Il tape dans l'eau, une patte après l'autre, puis les deux : plouf ! Il rit et s'essuie les yeux. */
export const bain_eclabousse: ClipDef = {
  name: 'bain_eclabousse',
  duration: T.eclabousse.duree,
  loop: false,
  base: S,
  keys: [
    ...tapes(),
    { t: 3.15, pose: BRAS_EN_L_AIR, ease: 'outCubic' },
    { t: T.eclabousse.deux, pose: pose(tapeD, tapeG, { chest: { r: [0.12, 0, 0] }, head: { r: [0.1, 0, 0] } }), ease: 'inQuad' },
    { t: 3.8, pose: BRAS_EN_L_AIR, ease: 'outBack' },
    { t: 4.8, pose: pose(BRAS_EN_L_AIR, { head: { r: [0.04, 0, -0.16] } }) },
    { t: T.eclabousse.yeux, pose: YEUX, ease: 'inOutCubic' },
    { t: 6.3, pose: YEUX },
    { t: 6.75, pose: pose(reposD, reposG, { head: { r: [-0.06, 0, 0.1] } }), ease: 'inOutCubic' },
    { t: T.eclabousse.duree, pose: REPOS },
  ],
  osc: [
    ...orteils,
    { joint: 'chest', ch: 'r', axis: 0, amp: 0.05, freq: 4, from: 3.9, to: 4.9, fade: 0.15 },
    { joint: 'armL', ch: 'r', axis: 0, amp: 0.12, freq: 2.6, from: T.eclabousse.yeux, to: 6.3, fade: 0.15 },
    { joint: 'armR', ch: 'r', axis: 0, amp: 0.12, freq: 2.6, phase: Math.PI, from: T.eclabousse.yeux, to: 6.3, fade: 0.15 },
    { joint: 'head', ch: 'r', axis: 2, amp: 0.05, freq: 2.6, from: T.eclabousse.yeux, to: 6.3, fade: 0.15 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'open' },
    { t: 0.9, eyes: 'happy', mouth: 'open' },
    { t: 3.0, eyes: 'wide', mouth: 'o' },
    { t: T.eclabousse.deux, eyes: 'closed', mouth: 'open' },
    { t: 3.8, eyes: 'happy', mouth: 'open' },
    { t: 5.0, eyes: 'closed', mouth: 'smile' },
    { t: 6.5, eyes: 'open', mouth: 'smile' },
  ],
  events: [
    { t: 3.8, name: 'joie' },
    { t: 4.3, name: 'oreilles' },
  ],
  exitAt: [T.eclabousse.duree],
};

/** Il prend la douchette, se rince la tête (chapeau et barbe s'en vont), la repose et secoue les oreilles. */
export const bain_rince: ClipDef = {
  name: 'bain_rince',
  duration: T.rince.duree,
  loop: false,
  base: S,
  keys: [
    { t: 0, pose: REPOS },
    { t: T.rince.prend - 0.1, pose: PREND_DOUCHE, ease: 'inOutCubic' },
    { t: T.rince.prend + 0.1, pose: PREND_DOUCHE },
    { t: 1.6, pose: DOUCHE, ease: 'inOutCubic' },
    { t: 2.3, pose: DOUCHE },
    { t: 2.9, pose: DOUCHE_FROTTE, ease: 'inOutCubic' },
    { t: 5.4, pose: DOUCHE_FROTTE },
    { t: T.rince.coupe, pose: DOUCHE, ease: 'inOutCubic' },
    { t: T.rince.rend, pose: PREND_DOUCHE, ease: 'inOutCubic' },
    { t: T.rince.rend + 0.15, pose: PREND_DOUCHE },
    { t: T.rince.secoue + 0.1, pose: pose(reposD, reposG, { chest: { r: [0.06, 0, 0] }, head: { r: [0.12, 0, 0] } }) },
    { t: 8.5, pose: pose(reposD, reposG, { chest: { r: [0.06, 0, 0] }, head: { r: [0.12, 0, 0] } }) },
    { t: 8.9, pose: pose(BRAS_EN_L_AIR, { chest: { r: [0.06, 0, 0] } }), ease: 'outBack' },
    { t: T.rince.duree, pose: REPOS, ease: 'inOutCubic' },
  ],
  osc: [
    ...orteils,
    { joint: 'armR', ch: 'r', axis: 0, amp: 0.2, freq: 2.2, from: 2.9, to: 5.4, fade: 0.25 },
    { joint: 'head', ch: 'r', axis: 2, amp: 0.04, freq: 2.2, from: 2.9, to: 5.4, fade: 0.25 },
    // Il s'ébroue.
    { joint: 'head', ch: 'r', axis: 1, amp: 0.34, freq: 4.2, from: T.rince.secoue + 0.05, to: 8.5, fade: 0.18 },
    { joint: 'head', ch: 'r', axis: 2, amp: 0.12, freq: 4.2, phase: 1.5, from: T.rince.secoue + 0.05, to: 8.5, fade: 0.18 },
    { joint: 'earL1', ch: 'r', axis: 2, amp: 0.3, freq: 4.2, phase: -1.2, from: T.rince.secoue + 0.05, to: 8.6, fade: 0.18 },
    { joint: 'earR1', ch: 'r', axis: 2, amp: 0.3, freq: 4.2, phase: -1.2, from: T.rince.secoue + 0.05, to: 8.6, fade: 0.18 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 1.7, eyes: 'closed', mouth: 'smile' },
    { t: 3.4, eyes: 'closed', mouth: 'open' },
    { t: 5.0, eyes: 'closed', mouth: 'smile' },
    { t: T.rince.coupe, eyes: 'open', mouth: 'smile' },
    { t: T.rince.secoue, eyes: 'closed', mouth: 'teeth' },
    { t: 8.6, eyes: 'happy', mouth: 'open' },
    { t: 9.5, eyes: 'open', mouth: 'smile' },
  ],
  events: [{ t: 8.7, name: 'joie' }],
  exitAt: [T.rince.duree],
};

/** Fin du bain : la serviette arrive sur sa tête, il se frotte, se cache dessous, puis « coucou ! », sec et emmitouflé. */
export const bain_seche: ClipDef = {
  name: 'bain_seche',
  duration: T.seche.duree,
  loop: false,
  base: S,
  keys: [
    { t: 0, pose: pose(reposD, reposG, { head: { r: [-0.12, -0.3, 0.05] } }) },
    { t: 0.7, pose: pose(hautG, hautD, { head: { r: [-0.24, -0.16, 0.05] } }), ease: 'outCubic' },
    { t: T.seche.frotte, pose: SECHE_A, ease: 'inOutCubic' },
    ...[1, 2, 3, 4, 5, 6].map((i) => ({ t: T.seche.frotte + 0.37 * i, pose: i % 2 ? SECHE_B : SECHE_A })),
    { t: T.seche.cache + 0.15, pose: CACHE, ease: 'inOutCubic' },
    { t: 4.7, pose: pose(CACHE, { head: { r: [0.04, 0, 0.05] } }) },
    { t: T.seche.coucou + 0.15, pose: pose(BLOTTI, { head: { r: [-0.08, 0, 0] } }), ease: 'outBack' },
    { t: 6.4, pose: BLOTTI },
    { t: T.seche.duree, pose: pose(BLOTTI, { head: { r: [0, 0, -0.14] } }) },
  ],
  osc: [
    ...orteils,
    { joint: 'armL', ch: 'r', axis: 1, amp: 0.12, freq: 2.6, from: T.seche.frotte, to: 3.5, fade: 0.2 },
    { joint: 'armR', ch: 'r', axis: 1, amp: 0.12, freq: 2.6, phase: Math.PI, from: T.seche.frotte, to: 3.5, fade: 0.2 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'open' },
    { t: 1.0, eyes: 'closed', mouth: 'smile' },
    { t: 1.7, eyes: 'happy', mouth: 'open' },
    { t: 2.8, eyes: 'closed', mouth: 'smile' },
    { t: T.seche.coucou - 0.2, eyes: 'happy', mouth: 'open' },
    { t: 6.4, eyes: 'open', mouth: 'smile' },
  ],
  events: [{ t: T.seche.coucou, name: 'joie' }],
  exitAt: [T.seche.duree],
};

/** Tout propre, blotti dans sa serviette : il se balance, content. */
export const bain_propre: ClipDef = {
  name: 'bain_propre',
  duration: 8,
  loop: true,
  base: S,
  keys: [
    { t: 0, pose: pose(BLOTTI, { head: { r: [0, 0, -0.14] } }) },
    { t: 2, pose: pose(BLOTTI, { chest: { r: [0, 0, 0.05] }, head: { r: [0, 0.06, 0.04] } }) },
    { t: 4, pose: pose(BLOTTI, { chest: { r: [0, 0, -0.05] }, head: { r: [0.02, -0.06, -0.18] } }) },
    { t: 6, pose: pose(BLOTTI, { chest: { r: [0.02, 0, 0.04] }, head: { r: [0.06, 0, 0.02] } }) },
  ],
  osc: orteils,
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 2.4, eyes: 'happy', mouth: 'smile' },
    { t: 4.4, eyes: 'open', mouth: 'smile' },
    { t: 5.6, eyes: 'closed', mouth: 'smile' },
    { t: 7.2, eyes: 'open', mouth: 'smile' },
  ],
  exitAt: [0, 4],
};

/** Clips du bain (mise en scène : scene/stages/bain.ts). */
export const CLIPS_BAIN: Readonly<Record<string, ClipDef>> = {
  bain_eponge,
  bain_tete,
  bain_souffle,
  bain_barbe,
  bain_canard,
  bain_eclabousse,
  bain_rince,
  bain_seche,
  bain_propre,
};
