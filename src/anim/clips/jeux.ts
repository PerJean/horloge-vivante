import { POSES, pose } from '../poses';
import type { ClipDef, Pose } from '../types';

/**
 * Clips du SALON et du JARDIN : jouer (tour de cubes, petit train, xylophone), lire, temps libre,
 * jouer dehors (balançoire, bulles, flocons).
 * Importer les clips génériques depuis './generic' (pas depuis './index' : import circulaire).
 *
 * Les jouets sont posés et animés par la mise en scène (scene/stages/jeux.ts) aux instants de `JEUX_T`,
 * à partir de la disposition `JOUER_LAYOUT` (repère de root du lapin assis sur le tapis). Les angles des
 * bras ont été réglés numériquement (IK hors ligne : la patte sur le cube, la boule de la baguette sur la lame).
 */

type V3 = [number, number, number];

// ───────────────────────────── Outils de pose ─────────────────────────────

/**
 * Bras : [épaule x, y, z, coude x, puis (facultatif) décalage de l'épaule x, y, z]. L'épaule avance un peu
 * quand il faut atteindre loin (bras très courts) : invisible dans le corps rond.
 */
const arm = (q: readonly number[]): { r: V3; p: V3 } => ({ r: [q[0] ?? 0, q[1] ?? 0, q[2] ?? 0], p: [q[4] ?? 0, q[5] ?? 0, q[6] ?? 0] });
const bL = (q: readonly number[]): Pose => ({ armL: arm(q), forearmL: { r: [q[3] ?? 0, 0, 0] } });
const bR = (q: readonly number[]): Pose => ({ armR: arm(q), forearmR: { r: [q[3] ?? 0, 0, 0] } });
/** Symétrique d'un bras (gauche ↔ droite). */
const mir = (q: readonly number[]): number[] => [q[0] ?? 0, -(q[1] ?? 0), -(q[2] ?? 0), q[3] ?? 0, -(q[4] ?? 0), q[5] ?? 0, q[6] ?? 0];
/** Tête : menton (x > 0 baissé), cap (y > 0 vers sa gauche), penchée (z). */
const tete = (x: number, y = 0, z = 0): Pose => ({ head: { r: [x, y * 0.75, z] }, neck: { r: [0, y * 0.25, 0] } });
/** Oreilles dressées (attention, surprise) ; en arrière (effort). */
const OREILLES_HAUT: Pose = { earL1: { r: [0.14, 0, 0.08] }, earR1: { r: [0.14, 0, -0.08] }, earL2: { r: [-0.15, 0, 0] }, earR2: { r: [-0.12, 0, 0] } };
const OREILLES_ARRIERE: Pose = { earL1: { r: [-0.5, 0, -0.1] }, earR1: { r: [-0.5, 0, 0.1] } };

/** Penché (assis par terre) : côté (z, < 0 = vers sa gauche), avant (x), soulevé (y), torsion (y). */
const lean = (side: number, fwd: number, up = 0, twist = 0): Pose => ({
  hips: { r: [fwd, twist, side], p: [0, up, 0] },
  chest: { r: [0.05, twist, side * 0.4] },
});

// ───────────────────────────── JOUER : disposition et repères ─────────────────────────────

/**
 * Disposition des jouets dans le repère de root (lapin assis sur le tapis, face caméra, +x = sa gauche).
 *  - pile de 4 cubes derrière lui à gauche, tour construite devant à gauche (cube de 0,16, origine = dessous) ;
 *  - xylophone posé sur ses jambes ; rail du petit train (r 0,75) centré sur lui.
 */
export const JOUER_LAYOUT = {
  pile: [0.46, 0, -0.08] as V3,
  tour: [0.4, 0, 0.2] as V3,
  cube: 0.16,
  /** Où retombent les cubes de la tour (étage 0…3) quand elle s'écroule ; cap (rad). */
  chute: [
    [0.56, 0, 0.27, 0.9],
    [0.38, 0, 0.52, -0.6],
    [0.93, 0, 0.12, 1.7],
    [0.8, 0, 0.62, -1.2],
  ] as [number, number, number, number][],
  /** Cubes de décor (inutilisés par la tour) : position, cap. */
  decor: [
    [0.8, 0, -0.4, 0.5],
    [0.8, 0.16, -0.4, 0.2],
  ] as [number, number, number, number][],
  /** Où attendent les cubes quand on joue à autre chose (petite pyramide derrière lui à gauche). */
  tas: [0.84, 0, -0.42] as V3,
  /** Xylophone : devant ses pieds quand il en joue ; à sa droite sinon (position, cap). */
  xylo: [0, 0, 0.47, 0] as [number, number, number, number],
  xyloRange: [-0.93, 0, 0.02, 0.5] as [number, number, number, number],
  /** Circuit du petit train : centre, rayon, écart entre deux voitures (rad), grossissement des voitures. */
  train: { z: 0.05, r: 0.6, ecart: 0.52, taille: 1.3 },
  /** Ouverture du coffre à jouets (à sa droite, vers nous) et point où il lâche les jouets. */
  coffre: [-1.05, 0.3, 0.85] as V3,
} as const;

/** Prise d'un cube dans la patte (repère de la prise handL) : le cube pend au bout de la patte. */
export const CUBE_GRIP = { pos: [0, -0.18, 0.02] as V3 };

/** Tour de cubes : instants (s) du clip `jouer_tour`. */
const TS = 0.3;
const TSTEP = 2.4;
export const TOUR_T = {
  /** Le k-ième cube (0…3) est pris à prend(k) dans la pile et posé à pose(k) sur la tour. */
  prend: (k: number): number => TS + TSTEP * k + 0.6,
  pose: (k: number): number => TS + TSTEP * k + 1.4,
  bravo: 10.2,
  vacille: 11.9,
  chute: 13.9,
  chuteDur: 1.0,
  /** Les cubes reviennent sur la pile, un par un (le cube du bas d'abord). */
  range: 18.6,
  rangeStep: 0.45,
  rangeDur: 0.5,
  duree: 23.6,
} as const;

// Poses de la tour (décalages sur POSES.sitFloor), réglées par IK : la prise du cube au centre du cube.
/** Atteintes de la pile (étage 3 → 0) et de la tour (étage 0 → 3). */
const PILE: Pose[] = [
  pose(lean(-0.42, 0.05, 0, 0.2), bL([-0.263, 0.762, 0.637, -0.4])),
  pose(lean(-0.3, 0, 0, 0.25), bL([0.436, 0.672, 0.502, -1.169])),
  pose(lean(-0.2, 0, 0, 0.25), bL([0.097, 0.76, 0.482, -1.48])),
  pose(lean(-0.05, -0.05, 0.04, 0.25), bL([-0.165, 0.535, 0.69, -1.265])),
];
const TOUR: Pose[] = [
  pose(lean(-0.38, 0.28, 0, -0.1), bL([-0.014, 0.6, 0.481, -0.512])),
  pose(lean(-0.22, 0.18, 0, -0.1), bL([0.748, 0.633, 0.544, -1.162])),
  pose(lean(-0.12, 0.1, 0, -0.1), bL([0.523, 0.928, 0.625, -1.528])),
  pose(lean(-0.02, 0.02, 0.05, -0.1), bL([-0.001, 0.862, 0.593, -1.394])),
];
/** Cube soulevé au-dessus des deux piles (porté de la pile à la tour). */
const PORTE_HAUT = pose(lean(-0.15, 0.05, 0.02, 0.05), bL([-1.072, -0.2, 0.823, -0.907]));
const PORTE_BAS = pose(lean(-0.15, 0.05, 0.02, 0.05), bL([-0.373, 0.817, 0.534, -1.669]));

/** Patte droite posée sur la cuisse ; tête penchée vers la tour. */
const regardeTour: Pose = { head: { r: [0.22, 0.35, 0.08] }, neck: { r: [0, 0.12, 0] } };
const regardePile: Pose = { head: { r: [0.1, 0.24, 0.06] }, neck: { r: [0, 0.08, 0] } };

/** Pattes jointes (applaudissement) et écartées. */
const CLAP_L = [-1.223, -0.5, -1.1, 0.18];
const CLAP_OPEN_L = [-0.468, -0.281, -0.525, -0.599];
const CLAP = pose(bL(CLAP_L), bR(mir(CLAP_L)), { head: { r: [-0.08, 0, 0.08] } });
const CLAP_OPEN = pose(bL(CLAP_OPEN_L), bR(mir(CLAP_OPEN_L)), { head: { r: [-0.08, 0, -0.06] } });
/** Pattes sur les joues (« oh non… »). */
const JOUES_L = [-1.003, 0.075, -0.025, -0.348];
const JOUES = pose(bL(JOUES_L), bR(mir(JOUES_L)), { chest: { r: [-0.05, 0, 0] }, head: { r: [-0.05, 0.25, 0] } });

/** Contemple sa tour, content (pattes sur les cuisses, tête penchée). */
const ADMIRE = pose({ head: { r: [0.05, 0.3, -0.12] }, neck: { r: [0, 0.1, 0] }, chest: { r: [0, 0.08, 0] } });

/** Surpris : bras levés, oreilles en arrière. */
const SURPRIS = pose(POSES.happy, {
  hips: { r: [-0.12, 0, 0] },
  head: { r: [-0.12, 0.3, 0] },
  earL1: { r: [-0.55, 0, -0.1] },
  earR1: { r: [-0.55, 0, 0.1] },
  face: { eyes: 'wide', mouth: 'o' },
});
/** Roulé sur le dos, jambes en l'air, pattes sur le ventre : il rit. */
const SUR_LE_DOS = pose({
  hips: { r: [-0.95, 0, 0], p: [0, -0.07, -0.04] },
  head: { r: [0.35, 0, 0] },
  legL: { r: [-0.35, 0, 0.1] },
  legR: { r: [-0.35, 0, -0.1] },
  armL: { r: [-0.9, -0.3, -0.2] },
  armR: { r: [-0.9, 0.3, 0.2] },
  forearmL: { r: [-1.1, 0, 0] },
  forearmR: { r: [-1.1, 0, 0] },
  earL1: { r: [-0.4, 0, -0.25] },
  earR1: { r: [-0.4, 0, 0.25] },
  face: { eyes: 'happy', mouth: 'open' },
});
/** Il rassemble : penché en avant, bras tendus vers la gauche. */
const RASSEMBLE_A = pose(lean(-0.25, 0.3, 0, 0.1), bL([-1.0, 0.3, 0.6, -0.2]), bR([-1.3, 0.5, 0.2, -0.3]), { head: { r: [0.25, 0.3, 0] } });
const RASSEMBLE_B = pose(lean(-0.35, 0.2, 0, 0.35), bL([-0.6, 0.6, 0.9, -0.6]), bR([-1.4, 0.8, 0.3, -0.6]), { head: { r: [0.2, 0.5, 0] } });

function tourKeys(): ClipDef['keys'] {
  const k: ClipDef['keys'] = [{ t: 0, pose: ADMIRE }];
  for (let i = 0; i < 4; i++) {
    const s = TS + TSTEP * i;
    const pick = PILE[3 - i] as Pose;
    const place = TOUR[i] as Pose;
    const porte = i === 1 || i === 2 ? PORTE_BAS : PORTE_HAUT;
    k.push({ t: s + 0.1, pose: pose(ADMIRE, regardePile) });
    k.push({ t: TOUR_T.prend(i), pose: pose(pick, regardePile), ease: 'inOutCubic' });
    k.push({ t: TOUR_T.prend(i) + 0.12, pose: pose(pick, regardePile) });
    k.push({ t: s + 1.0, pose: pose(porte, regardeTour), ease: 'inOutCubic' });
    k.push({ t: TOUR_T.pose(i), pose: pose(place, regardeTour), ease: 'inOutCubic' });
    // petite tape sur le dessus du cube
    k.push({ t: TOUR_T.pose(i) + 0.18, pose: pose(place, regardeTour, { forearmL: { r: [-0.35, 0, 0] } }), ease: 'outQuad' });
    k.push({ t: TOUR_T.pose(i) + 0.34, pose: pose(place, regardeTour), ease: 'inQuad' });
    k.push({ t: s + 2.2, pose: pose(ADMIRE, i % 2 ? { head: { r: [0, 0.05, 0.16] } } : {}), ease: 'inOutCubic' });
  }
  const T = TOUR_T;
  k.push(
    // Bravo ! trois applaudissements
    { t: T.bravo, pose: CLAP_OPEN, ease: 'outBack' },
    { t: T.bravo + 0.25, pose: CLAP, ease: 'inQuad' },
    { t: T.bravo + 0.5, pose: CLAP_OPEN, ease: 'outQuad' },
    { t: T.bravo + 0.75, pose: CLAP, ease: 'inQuad' },
    { t: T.bravo + 1.0, pose: CLAP_OPEN, ease: 'outQuad' },
    { t: T.bravo + 1.25, pose: CLAP, ease: 'inQuad' },
    { t: T.bravo + 1.6, pose: pose(ADMIRE, { head: { r: [-0.05, 0.1, 0.12] } }), ease: 'inOutCubic' },
    // La tour vacille : il retient son souffle
    { t: T.vacille + 0.3, pose: JOUES, ease: 'inOutCubic' },
    { t: T.chute - 0.1, pose: pose(JOUES, { chest: { r: [-0.04, 0, 0] }, head: { r: [-0.04, 0.05, 0] } }) },
    // Patatras !
    { t: T.chute + 0.25, pose: SURPRIS, ease: 'outBack' },
    { t: T.chute + 0.8, pose: SURPRIS },
    { t: T.chute + 1.4, pose: SUR_LE_DOS, ease: 'inOutCubic' },
    { t: T.chute + 3.4, pose: SUR_LE_DOS },
    { t: T.chute + 4.2, pose: pose(POSES.happy, { hips: { r: [0, 0, 0] } }), ease: 'inOutCubic' },
    // Il rassemble les cubes, qui sautent sur la pile
    { t: T.range - 0.2, pose: RASSEMBLE_A, ease: 'inOutCubic' },
    { t: T.range + 0.9, pose: RASSEMBLE_B, ease: 'inOutCubic' },
    { t: T.range + 1.8, pose: pose(RASSEMBLE_B, { head: { r: [0, 0.1, 0.1] } }) },
    { t: T.duree - 1.6, pose: pose(ADMIRE, { head: { r: [-0.06, -0.1, 0.1] } }), ease: 'inOutCubic' },
    { t: T.duree, pose: ADMIRE },
  );
  return k;
}

/**
 * La tour de cubes (≈ 24 s) : il prend les 4 cubes de la pile, un par un, et les empile devant lui (petite
 * tape sur chaque cube) ; trois applaudissements ; la tour vacille, il retient son souffle ; patatras ! il est
 * surpris puis rit en roulant sur le dos ; il rassemble les cubes, qui sautent un par un sur la pile.
 */
export const jouer_tour: ClipDef = {
  name: 'jouer_tour',
  duration: TOUR_T.duree,
  loop: false,
  base: POSES.sitFloor,
  keys: tourKeys(),
  osc: [
    // il se dandine en rythme pendant qu'il construit
    { joint: 'tail', ch: 'r', axis: 1, amp: 0.3, freq: 1.2, from: 0, to: TOUR_T.bravo },
    { joint: 'earR2', ch: 'r', axis: 0, amp: 0.15, freq: 1.2, from: 0, to: TOUR_T.bravo, fade: 0.3 },
    // rire sur le dos : il se balance d'un côté à l'autre, les pieds gigotent
    { joint: 'hips', ch: 'r', axis: 2, amp: 0.14, freq: 1.6, from: TOUR_T.chute + 1.3, to: TOUR_T.chute + 3.6, fade: 0.3 },
    { joint: 'legL', ch: 'r', axis: 0, amp: 0.25, freq: 3.2, from: TOUR_T.chute + 1.3, to: TOUR_T.chute + 3.6, fade: 0.2 },
    { joint: 'legR', ch: 'r', axis: 0, amp: 0.25, freq: 3.2, phase: Math.PI, from: TOUR_T.chute + 1.3, to: TOUR_T.chute + 3.6, fade: 0.2 },
    { joint: 'chest', ch: 'r', axis: 0, amp: 0.06, freq: 5, from: TOUR_T.chute + 1.4, to: TOUR_T.chute + 3.6, fade: 0.2 },
    // la tour vacille : il tremble un peu avec elle
    { joint: 'head', ch: 'r', axis: 2, amp: 0.04, freq: 2.2, from: TOUR_T.vacille, to: TOUR_T.chute, fade: 0.3 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: TOUR_T.pose(0) + 0.2, eyes: 'happy' },
    { t: TOUR_T.pose(0) + 0.9, eyes: 'open' },
    { t: TOUR_T.pose(1) + 0.2, eyes: 'happy', mouth: 'open' },
    { t: TOUR_T.pose(1) + 0.9, eyes: 'open', mouth: 'smile' },
    { t: TOUR_T.pose(2) + 0.2, eyes: 'happy' },
    { t: TOUR_T.pose(2) + 0.9, eyes: 'open' },
    { t: TOUR_T.pose(3) - 0.5, mouth: 'o' },
    { t: TOUR_T.pose(3) + 0.2, eyes: 'happy', mouth: 'open' },
    { t: TOUR_T.vacille + 0.2, eyes: 'wide', mouth: 'o' },
    { t: TOUR_T.chute + 1.2, eyes: 'happy', mouth: 'open' },
    { t: TOUR_T.chute + 4.0, eyes: 'open', mouth: 'smile' },
    { t: TOUR_T.range + 2.4, eyes: 'happy', mouth: 'smile' },
    { t: TOUR_T.duree - 0.8, eyes: 'open' },
  ],
  events: [
    { t: TOUR_T.pose(3) + 0.25, name: 'joie' },
    { t: TOUR_T.bravo + 0.25, name: 'oreilles' },
    { t: TOUR_T.chute + 0.05, name: 'oreilles' },
    { t: TOUR_T.chute + 1.5, name: 'joie' },
    { t: TOUR_T.chute + 2.5, name: 'oreilles' },
    { t: TOUR_T.range + 2.0, name: 'joie' },
  ],
  exitAt: [TOUR_T.duree],
};

// ───────────────────────────── JOUER : on change de jouet ─────────────────────────────

/** Les jouets se mettent en place entre ces deux instants des clips `jouer_vers_*`. */
export const CHANGE_T = { from: 0.7, to: 2.7, duree: 3.4 } as const;

const APPEL = [-0.9, 0.1, 0.55, -0.7];
/** Il appelle les jouets : pattes qui battent la mesure, puis il les suit des yeux. */
function vers(name: string, regard: number): ClipDef {
  return {
    name,
    duration: CHANGE_T.duree,
    loop: false,
    base: POSES.sitFloor,
    keys: [
      { t: 0, pose: {} },
      { t: 0.35, pose: pose(bL(APPEL), bR(mir(APPEL)), OREILLES_HAUT, tete(-0.08, 0, 0.1)), ease: 'outBack' },
      { t: 0.6, pose: pose(CLAP, OREILLES_HAUT), ease: 'inQuad' },
      { t: 0.85, pose: pose(CLAP_OPEN, OREILLES_HAUT), ease: 'outQuad' },
      { t: 1.4, pose: pose(bL(APPEL), bR(mir(APPEL)), OREILLES_HAUT, tete(0.1, regard, 0.05)) },
      { t: 2.6, pose: pose(bL([-0.4, 0, 0.3, -0.5]), bR([-0.4, 0, -0.3, -0.5]), tete(0.2, regard * 0.3, -0.06)) },
      { t: CHANGE_T.duree, pose: ADMIRE },
    ],
    faceKeys: [
      { t: 0, eyes: 'open', mouth: 'smile' },
      { t: 0.3, eyes: 'happy', mouth: 'open' },
      { t: 1.1, eyes: 'wide', mouth: 'o' },
      { t: 2.2, eyes: 'happy', mouth: 'open' },
      { t: 3.1, eyes: 'open', mouth: 'smile' },
    ],
    events: [{ t: 0.55, name: 'joie' }],
    exitAt: [CHANGE_T.duree],
  };
}
export const jouer_vers_tour = vers('jouer_vers_tour', 0.7);
export const jouer_vers_train = vers('jouer_vers_train', -0.7);
export const jouer_vers_xylo = vers('jouer_vers_xylo', -0.6);

// ───────────────────────────── JOUER : le petit train ─────────────────────────────

/**
 * Le petit train (boucle de 16 s) : la patte gauche pousse la locomotive d'avant en arrière, puis d'un grand
 * élan ; le train fait le tour du lapin (il le perd de vue derrière lui, le retrouve de l'autre côté).
 */
export const TRAIN_T = { elan: 5, retour: 12, duree: 16, a0: -0.15, a1: 0.6 } as const;

const TR = [
  pose(lean(-0.36, 0, 0, 0.1), bL([-1.233, -0.095, 1.162, -0.36, 0.048, 0.027, -0.041])),
  pose(lean(-0.36, 0.12), bL([-1.27, -0.068, 0.864, -0.296, 0.069, 0.04, -0.005])),
  pose(lean(-0.36, 0.32, 0, -0.15), bL([-1.514, -0.086, 0.609, -0.298, 0.07, 0.065, 0.009])),
];
const trP = (i: number, h: Pose = {}): Pose => pose(TR[i], { head: { r: [0.05, 0.3, 0.22] } }, bR([-0.2, 0, -0.15, -0.3]), h);
/** Il lève les pattes : « tchou tchou ! » */
const TCHOU = pose(POSES.happy, OREILLES_HAUT);

export const jouer_train: ClipDef = {
  name: 'jouer_train',
  duration: TRAIN_T.duree,
  loop: true,
  base: POSES.sitFloor,
  keys: [
    { t: 0, pose: trP(0) },
    { t: 0.8, pose: trP(1) },
    { t: 1.6, pose: trP(2) },
    { t: 2.2, pose: trP(1) },
    { t: 2.8, pose: trP(0) },
    { t: 3.4, pose: trP(1) },
    { t: 4.0, pose: trP(2) },
    { t: 4.5, pose: trP(1) },
    { t: 5.0, pose: trP(0, { head: { r: [0, 0, 0.08] } }) },
    { t: 6.03, pose: trP(1), ease: 'inQuad' },
    { t: 6.5, pose: trP(2), ease: 'linear' },
    // Parti ! Il le suit des yeux
    { t: 7.1, pose: pose(TCHOU, tete(0.25, 0.25)), ease: 'outBack' },
    { t: 7.8, pose: pose(TCHOU, tete(0.3, -0.25)) },
    { t: 8.6, pose: pose(lean(0.08, 0, 0, -0.1), bL([-0.3, 0, 0.1, -0.3]), bR([-0.3, 0, -0.2, -0.3]), tete(0.2, -0.42, 0.06)) },
    { t: 9.4, pose: pose(lean(0.12, 0, 0, -0.14), bL([-0.3, 0, 0.1, -0.3]), bR([-0.1, 0, -0.3, -0.3]), OREILLES_HAUT, tete(0.02, -0.42, 0.1)) },
    // Où est-il ? De l'autre côté !
    { t: 10.1, pose: pose(lean(0, 0, 0, 0), JOUES, tete(0, -0.1, 0.1)) },
    { t: 10.9, pose: pose(lean(-0.12, 0, 0, 0.14), bL([-0.3, 0, 0.5, -0.3]), bR([-0.3, 0, -0.1, -0.3]), OREILLES_HAUT, tete(0.1, 0.45)) },
    { t: 11.6, pose: trP(0, { head: { r: [0, 0.2, 0] } }) },
    { t: 12.2, pose: trP(0) },
    // Bravo le train !
    { t: 12.9, pose: CLAP_OPEN, ease: 'outBack' },
    { t: 13.15, pose: CLAP, ease: 'inQuad' },
    { t: 13.4, pose: CLAP_OPEN, ease: 'outQuad' },
    { t: 13.65, pose: CLAP, ease: 'inQuad' },
    { t: 13.9, pose: CLAP_OPEN, ease: 'outQuad' },
    { t: 14.15, pose: CLAP, ease: 'inQuad' },
    { t: 14.6, pose: pose(ADMIRE, tete(-0.05, 0, 0.12)) },
    { t: 15.2, pose: pose(ADMIRE, tete(0.05, 0.4)) },
    { t: 16, pose: trP(0) },
  ],
  osc: [
    { joint: 'tail', ch: 'r', axis: 1, amp: 0.35, freq: 1.6 },
    { joint: 'chest', ch: 'p', axis: 1, amp: 0.008, freq: 3, from: 0, to: 4.8, fade: 0.3 },
    { joint: 'head', ch: 'r', axis: 2, amp: 0.05, freq: 1.5, from: 6.8, to: 9.2, fade: 0.3 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 0.4, mouth: 'o' },
    { t: 1.8, mouth: 'smile' },
    { t: 2.9, mouth: 'o' },
    { t: 4.2, mouth: 'smile' },
    { t: 5.1, eyes: 'open', mouth: 'o' },
    { t: 6.8, eyes: 'happy', mouth: 'open' },
    { t: 8.3, eyes: 'open', mouth: 'smile' },
    { t: 9.4, eyes: 'wide', mouth: 'o' },
    { t: 11.0, eyes: 'happy', mouth: 'open' },
    { t: 12.0, eyes: 'open', mouth: 'smile' },
    { t: 12.8, eyes: 'happy', mouth: 'open' },
    { t: 14.7, eyes: 'open', mouth: 'smile' },
  ],
  events: [
    { t: 6.8, name: 'joie' },
    { t: 11.0, name: 'joie' },
    { t: 13.1, name: 'oreilles' },
  ],
  exitAt: [0, 14.8],
};

// ───────────────────────────── JOUER : le xylophone ─────────────────────────────

/** Mélodie (boucle de 12 s) : [instant, lame 0…4 (0 = la grande rouge, à sa droite), patte (0 droite, 1 gauche)]. */
export const XYLO_NOTES: readonly (readonly [number, number, 0 | 1])[] = [
  [0.5, 0, 0], [0.95, 2, 1], [1.4, 1, 0], [1.85, 3, 1], [2.3, 2, 0], [2.75, 4, 1], [3.4, 0, 0], [3.4, 4, 1],
  [4.3, 4, 1], [4.75, 2, 0], [5.2, 3, 1], [5.65, 1, 0], [6.1, 2, 1], [6.55, 0, 0],
  [7.2, 1, 0], [7.42, 3, 1], [7.64, 0, 0], [7.86, 4, 1], [8.08, 1, 0], [8.3, 3, 1], [8.7, 0, 0], [8.7, 4, 1],
];
export const XYLO_T = { bravo: 9.3, duree: 12 } as const;

const XY_BAS_R = [-0.484, 0.002, 0.64, 0.351, -0.018, 0.031, 0.09];
const XY_HAUT_R = [-0.742, 0.108, 0.69, -0.088, -0.051, 0.044, 0.012];
const lerpQ = (a: readonly number[], b: readonly number[], u: number): number[] => a.map((x, i) => x + ((b[i] ?? 0) - x) * u);

function xyloKeys(): ClipDef['keys'] {
  const lib = lean(0, 0.34);
  /** Hauteur des deux pattes (0 = sur la lame, 1 = levée). */
  const p = (r: number, l: number, h: Pose = {}): Pose =>
    pose(lib, bR(lerpQ(XY_BAS_R, XY_HAUT_R, r)), bL(mir(lerpQ(XY_BAS_R, XY_HAUT_R, l))), { head: { r: [-0.18, 0, 0] } }, h);
  const k: ClipDef['keys'] = [{ t: 0, pose: p(0.8, 0.8, tete(0, -0.1)) }];
  const temps = [...new Set(XYLO_NOTES.map((n) => n[0]))];
  temps.forEach((t, i) => {
    const hit = XYLO_NOTES.filter((n) => n[0] === t);
    const r = hit.some((n) => n[2] === 0);
    const l = hit.some((n) => n[2] === 1);
    const swing = tete(r && l ? -0.05 : 0.08, r && l ? 0 : r ? -0.25 : 0.25, r && l ? 0 : r ? -0.1 : 0.1);
    k.push({ t, pose: p(r ? 0 : 1, l ? 0 : 1, swing), ease: 'inQuad' });
    const next = temps[i + 1] ?? t + 0.5;
    k.push({ t: t + (next - t) * 0.45, pose: p(r ? 0.7 : 0.9, l ? 0.7 : 0.9, swing), ease: 'outQuad' });
  });
  k.push(
    // Tada ! baguettes en l'air
    { t: XYLO_T.bravo, pose: pose(POSES.happy, bL([-0.3, 0, 0.35, -0.2]), bR([-0.3, 0, -0.35, -0.2]), OREILLES_HAUT), ease: 'outBack' },
    { t: XYLO_T.bravo + 1.3, pose: pose(POSES.happy, bL([-0.3, 0, 0.25, -0.2]), bR([-0.3, 0, -0.25, -0.2]), OREILLES_HAUT, tete(-0.03, 0, -0.26)) },
    { t: XYLO_T.duree, pose: p(0.8, 0.8, tete(0, -0.1)) },
  );
  return k;
}

export const jouer_xylo: ClipDef = {
  name: 'jouer_xylo',
  duration: XYLO_T.duree,
  loop: true,
  base: POSES.sitFloor,
  keys: xyloKeys(),
  osc: [
    { joint: 'tail', ch: 'r', axis: 1, amp: 0.35, freq: 1.11 },
    { joint: 'footL', ch: 'r', axis: 0, amp: 0.12, freq: 1.11, from: 0, to: XYLO_T.bravo },
    { joint: 'footR', ch: 'r', axis: 0, amp: 0.12, freq: 1.11, phase: Math.PI, from: 0, to: XYLO_T.bravo },
    { joint: 'hips', ch: 'p', axis: 1, amp: 0.012, freq: 3, from: XYLO_T.bravo, to: 10.8, fade: 0.2 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 3.4, eyes: 'happy', mouth: 'open' },
    { t: 4.2, eyes: 'open', mouth: 'smile' },
    { t: 6.6, mouth: 'o' },
    { t: 8.7, eyes: 'happy', mouth: 'open' },
    { t: 11.2, eyes: 'open', mouth: 'smile' },
  ],
  events: [
    { t: 3.45, name: 'oreilles' },
    { t: 8.75, name: 'joie' },
    { t: 9.4, name: 'oreilles' },
  ],
  exitAt: [0, 11],
};

// ───────────────────────────── JOUER : on range ─────────────────────────────

/** Rangement : un jouet toutes les `pas` secondes (11 jouets), dans l'ordre de la mise en scène. */
export const RANGE_T = {
  ouvre: 1.3,
  debut: 2.8,
  pas: 1.9,
  n: 11,
  /** Dans chaque tour : le jouet saute dans les pattes, y reste, puis file dans le coffre. */
  prend: 0.45,
  lance: 1.15,
  tombe: 1.7,
  ferme: 2.8 + 1.9 * 11 + 0.3,
  duree: 2.8 + 1.9 * 11 + 6.5,
} as const;

const RECOIT_L = [-0.635, 0.005, -0.757, 0.35, 0.005, 0.037, 0.093];
const RECOIT = pose(lean(0, 0.08), bL(RECOIT_L), bR(mir(RECOIT_L)));
const RECOIT_BAS = pose(RECOIT, { chest: { r: [0.06, 0, 0] }, armL: { r: [0.14, 0, 0] }, armR: { r: [0.14, 0, 0] } });
/** Élan vers sa gauche, puis il lance vers le coffre, à sa droite. */
const ELAN = pose(RECOIT, { hips: { r: [0, 0.12, -0.08] }, chest: { r: [0, 0.12, 0] } });
const LANCE = pose(
  lean(0.3, 0.14, 0.02, -0.25),
  bL([-0.725, -0.046, -0.691, -0.076, -0.016, 0.021, 0.07]),
  bR([-1.125, 0, 0.295, 0.265, 0.075, 0.101, 0.11]),
);
/** Montre le coffre (à sa droite, vers nous). */
const MONTRE_COFFRE = pose({ chest: { r: [0, -0.15, 0.05] } }, bR([-0.95, 0, -0.55, 0.1, 0, 0.03, 0.04]), bL([-0.3, 0, 0.1, -0.4]));

function rangeKeys(): ClipDef['keys'] {
  const T = RANGE_T;
  const k: ClipDef['keys'] = [
    { t: 0, pose: ADMIRE },
    { t: 0.5, pose: pose(POSES.happy, OREILLES_HAUT), ease: 'outBack' },
    { t: 1.2, pose: pose(MONTRE_COFFRE, OREILLES_HAUT, tete(0.1, -0.45)) },
    { t: 2.2, pose: pose(MONTRE_COFFRE, OREILLES_HAUT, tete(0, -0.1, 0.1)) },
  ];
  for (let i = 0; i < T.n; i++) {
    const s = T.debut + T.pas * i;
    const cote = i < 6 ? 0.55 : i === 6 ? -0.5 : 0.2;
    k.push(
      { t: s, pose: pose(RECOIT, tete(0.15, cote)) },
      { t: s + T.prend, pose: pose(RECOIT_BAS, tete(0.25, 0, i % 2 ? 0.08 : -0.08)), ease: 'inQuad' },
      { t: s + 0.85, pose: pose(ELAN, tete(0.05, 0)) },
      // (le buste tourne déjà vers le coffre : la tête reste vers nous, on voit son visage)
      { t: s + T.lance, pose: pose(LANCE, tete(0.02, 0.24)), ease: 'inQuad' },
      { t: s + 1.5, pose: pose(LANCE, tete(0.06, 0.1)) },
    );
  }
  const f = T.ferme;
  k.push(
    { t: f, pose: pose(MONTRE_COFFRE, tete(0.1, -0.42)) },
    { t: f + 0.9, pose: pose(MONTRE_COFFRE, tete(0.05, -0.36)) },
    { t: f + 1.4, pose: CLAP_OPEN, ease: 'outBack' },
    { t: f + 1.65, pose: CLAP, ease: 'inQuad' },
    { t: f + 1.9, pose: CLAP_OPEN, ease: 'outQuad' },
    { t: f + 2.15, pose: CLAP, ease: 'inQuad' },
    { t: f + 2.4, pose: CLAP_OPEN, ease: 'outQuad' },
    { t: f + 2.65, pose: CLAP, ease: 'inQuad' },
    { t: f + 3.1, pose: pose(POSES.happy, OREILLES_HAUT), ease: 'outBack' },
    { t: f + 4.6, pose: pose(POSES.happy, OREILLES_HAUT, tete(0, 0, -0.26)) },
    { t: T.duree, pose: ADMIRE },
  );
  return k;
}

/** Il range : chaque jouet saute dans ses pattes, hop, dans le coffre ; le couvercle se ferme, bravo ! */
export const jouer_range: ClipDef = {
  name: 'jouer_range',
  duration: RANGE_T.duree,
  loop: false,
  base: POSES.sitFloor,
  keys: rangeKeys(),
  osc: [{ joint: 'tail', ch: 'r', axis: 1, amp: 0.3, freq: 1 / 0.95, from: RANGE_T.debut, to: RANGE_T.ferme }],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 0.4, eyes: 'wide', mouth: 'o' },
    { t: 1.2, eyes: 'open', mouth: 'open' },
    ...Array.from({ length: RANGE_T.n }, (_, i) => [
      { t: RANGE_T.debut + RANGE_T.pas * i, eyes: 'open' as const, mouth: 'smile' as const },
      { t: RANGE_T.debut + RANGE_T.pas * i + RANGE_T.lance, eyes: 'happy' as const, mouth: 'open' as const },
    ]).flat(),
    { t: RANGE_T.ferme, eyes: 'open', mouth: 'o' },
    { t: RANGE_T.ferme + 1.2, eyes: 'happy', mouth: 'open' },
    { t: RANGE_T.duree - 0.6, eyes: 'open', mouth: 'smile' },
  ],
  events: [
    { t: 0.45, name: 'oreilles' },
    { t: RANGE_T.ferme + 1.5, name: 'joie' },
    { t: RANGE_T.ferme + 3.1, name: 'oreilles' },
  ],
  exitAt: [RANGE_T.duree],
};

/** Tout est rangé : fier, il montre le coffre fermé, applaudit, nous fait coucou (boucle de 14 s). */
export const jouer_fini: ClipDef = {
  name: 'jouer_fini',
  duration: 14,
  loop: true,
  base: POSES.sitFloor,
  keys: [
    { t: 0, pose: ADMIRE },
    { t: 1.8, pose: pose(tete(0.04, -0.1, 0.12)) },
    { t: 3.0, pose: pose(MONTRE_COFFRE, tete(0.08, -0.42)) },
    { t: 4.4, pose: pose(MONTRE_COFFRE, tete(-0.03, 0.1, 0.12)) },
    { t: 5.4, pose: CLAP_OPEN },
    { t: 5.65, pose: CLAP, ease: 'inQuad' },
    { t: 5.9, pose: CLAP_OPEN, ease: 'outQuad' },
    { t: 6.15, pose: CLAP, ease: 'inQuad' },
    { t: 7.0, pose: ADMIRE },
    { t: 9.2, pose: pose(tete(0.02, 0.15, -0.1)) },
    { t: 9.7, pose: POSES.wave, ease: 'outBack' },
    { t: 11.2, pose: POSES.wave },
    { t: 11.8, pose: pose(tete(0, 0, 0.1)) },
    { t: 14, pose: ADMIRE },
  ],
  osc: [
    { joint: 'forearmR', ch: 'r', axis: 2, amp: 0.38, freq: 2.4, from: 9.7, to: 11.2, fade: 0.1 },
    { joint: 'footL', ch: 'r', axis: 0, amp: 0.12, freq: 1 },
    { joint: 'footR', ch: 'r', axis: 0, amp: 0.12, freq: 1, phase: 1.4 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 4.0, eyes: 'happy', mouth: 'open' },
    { t: 7.0, eyes: 'open', mouth: 'smile' },
    { t: 9.6, eyes: 'happy', mouth: 'open' },
    { t: 11.5, eyes: 'open', mouth: 'smile' },
  ],
  events: [
    { t: 5.5, name: 'joie' },
    { t: 9.7, name: 'joie' },
  ],
  exitAt: [0, 7, 14],
};

// ───────────────────────────── LIRE ─────────────────────────────

/**
 * Le livre est posé dans le repère de root par la mise en scène, selon des « repères de livre »
 * [t, x, y, z (bas de la reliure), bascule x, tour y, ouverture]. Les pattes ont été réglées sur ses bords.
 *  - LU     : pages tournées vers lui, haut du livre basculé vers nous (on voit la couverture et son visage) ;
 *  - MONTRE : pages tournées vers nous, tenu droit devant lui ;
 *  - SERRE  : fermé, à plat contre son ventre, couverture vers nous.
 */
export type BookKey = readonly [number, number, number, number, number, number, number];
type BookAt = readonly [number, number, number, number, number, number];
const PI = Math.PI;
const LU: BookAt = [0, 0.325, 0.3, 0.8, PI, 0.78];
const LU_BAS: BookAt = [0, 0.315, 0.31, 0.95, PI, 0.88];
const MI_TOUR: BookAt = [-0.09, 0.32, 0.36, 0.25, PI / 2, 0.12];
const MONTRE: BookAt = [0, 0.31, 0.335, -0.08, 0, 0.92];
const SERRE: BookAt = [-0.135, 0.3, 0.33, 0.1, PI / 2, 0];
const bk = (t: number, b: BookAt, d: Partial<Record<'y' | 'z' | 'rx' | 'ry' | 'o', number>> = {}): BookKey => [
  t, b[0], b[1] + (d.y ?? 0), b[2] + (d.z ?? 0), b[3] + (d.rx ?? 0), b[4] + (d.ry ?? 0), b[5] + (d.o ?? 0),
];

/** Assis dans le fauteuil, un peu penché, jambes basses : le livre tient au-dessus des pieds. */
const LIRE: Pose = pose(POSES.sit, {
  hips: { r: [0.1, 0, 0] },
  chest: { r: [0.05, 0, 0] },
  legL: { r: [0.45, 0, 0] },
  legR: { r: [0.45, 0, 0] },
});

const LIT_L = [-0.816, -0.142, -0.05, -0.264, 0.003, 0, 0.053];
const LIT_R = [-0.754, -0.019, 0.095, -0.38, -0.002, 0.009, 0.059];
const TIENT_L = [-0.651, -0.005, -0.121, -0.099, 0.007, -0.028, 0.1];
const PIVOTE_L = [-0.952, 0.002, -0.422, 0.189, -0.095, -0.018, 0.101];
/** Il montre le livre : jambes plus basses et buste redressé, les images et le museau restent dégagés. */
const DEGAGE: Pose = { chest: { r: [-0.05, 0, 0] }, legL: { r: [0.25, 0, 0] }, legR: { r: [0.25, 0, 0] } };
const LIT = pose(bL(LIT_L), bR(LIT_R));
const PINCE = pose(bL(LIT_L), bR([-0.992, 0.266, 0.106, -0.328, 0.009, 0.031, 0.098]));
const TOURNE = pose(bL(LIT_L), bR([-1.2, 0.42, 0.436, -0.668, 0.064, 0.032, 0.1]));
const JOUE = pose(bL(LIT_L), bR([-1.283, 0.398, -0.245, -0.651, -0.017, 0.064, 0.077]));
const TIENT = pose(DEGAGE, bL(TIENT_L), bR(mir(TIENT_L)));
const DOIGT_A = pose(DEGAGE, bL(TIENT_L), bR([-0.99, 0.007, 0.182, 0.057, -0.006, 0.021, 0.1]));
const DOIGT_B = pose(DEGAGE, bL(TIENT_L), bR([-1.094, 0, 0.243, 0.357, 0.019, -0.039, 0.107]));
const PIVOTE = pose(bL(PIVOTE_L), bR(mir(PIVOTE_L)));

const lireExit = (d: number): number[] => [d];

/** Il ouvre son livre : d'abord fermé, couverture vers nous, puis grand ouvert. */
export const lire_ouvre: ClipDef = {
  name: 'lire_ouvre',
  duration: 3.4,
  loop: false,
  base: LIRE,
  keys: [
    { t: 0, pose: pose(PIVOTE, tete(-0.05, 0, 0.1)) },
    { t: 0.8, pose: pose(PIVOTE, OREILLES_HAUT, tete(0.06, 0, -0.08)) },
    { t: 1.3, pose: pose(PIVOTE, OREILLES_HAUT, tete(-0.04, 0, 0.1)) },
    { t: 1.6, pose: pose(PIVOTE, tete(0.1)) },
    { t: 2.4, pose: pose(LIT, OREILLES_HAUT, tete(0.24)) },
    { t: 3.4, pose: pose(LIT, tete(0.2, 0.18, 0.04)) },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 1.1, eyes: 'happy', mouth: 'open' },
    { t: 1.8, eyes: 'open', mouth: 'smile' },
    { t: 2.3, eyes: 'wide', mouth: 'o' },
    { t: 3.0, eyes: 'open', mouth: 'smile' },
  ],
  events: [{ t: 1.2, name: 'joie' }],
  exitAt: lireExit(3.4),
};

/** Il lit une double page : la tête suit les images de gauche à droite, puis la patte tourne la page. */
export const lire_page: ClipDef = {
  name: 'lire_page',
  duration: 10,
  loop: false,
  base: LIRE,
  keys: [
    { t: 0, pose: pose(LIT, tete(0.2, 0.18, 0.04)) },
    { t: 1.4, pose: pose(LIT, tete(0.2, 0.06, 0.04)) },
    { t: 1.8, pose: pose(LIT, tete(0.22, 0.24, 0.06)), ease: 'inOutCubic' },
    { t: 3.2, pose: pose(LIT, tete(0.21, 0.08, 0.04)) },
    { t: 3.8, pose: pose(LIT, tete(0.18, 0.04, -0.04)), ease: 'inOutCubic' },
    { t: 5.0, pose: pose(LIT, tete(0.17, -0.1, -0.06)) },
    { t: 5.4, pose: pose(LIT, tete(0.22, 0.16, -0.04)), ease: 'inOutCubic' },
    { t: 6.4, pose: pose(LIT, tete(0.2, -0.08, -0.08)) },
    // La patte droite prend la page et l'accompagne ; la tête suit la feuille
    { t: 7.0, pose: pose(PINCE, tete(0.22, -0.12, -0.06)) },
    { t: 7.8, pose: pose(TOURNE, tete(0.16, 0.02)), ease: 'inOutSine' },
    { t: 8.6, pose: pose(LIT, OREILLES_HAUT, tete(0.17, 0.2, 0.04)) },
    { t: 9.3, pose: pose(LIT, OREILLES_HAUT, tete(0.2, 0.1, 0.08)) },
    { t: 10, pose: pose(LIT, tete(0.2, 0.18, 0.04)) },
  ],
  osc: [
    { joint: 'footL', ch: 'r', axis: 0, amp: 0.14, freq: 0.8 },
    { joint: 'footR', ch: 'r', axis: 0, amp: 0.14, freq: 0.8, phase: PI },
  ],
  faceKeys: [
    // Il lit tout bas : la bouche remue
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 0.5, mouth: 'o' },
    { t: 0.8, mouth: 'smile' },
    { t: 1.2, mouth: 'open' },
    { t: 1.6, mouth: 'smile' },
    { t: 2.2, mouth: 'o' },
    { t: 2.6, mouth: 'open' },
    { t: 3.0, mouth: 'smile' },
    { t: 4.0, mouth: 'o' },
    { t: 4.4, mouth: 'smile' },
    { t: 4.9, mouth: 'open' },
    { t: 5.4, mouth: 'smile' },
    { t: 8.0, eyes: 'wide', mouth: 'o' },
    { t: 9.0, eyes: 'happy', mouth: 'smile' },
    { t: 9.8, eyes: 'open' },
  ],
  exitAt: lireExit(10),
};

/** Oh ! Il se penche sur l'image, la patte sur la joue, les yeux ronds. */
export const lire_etonne: ClipDef = {
  name: 'lire_etonne',
  duration: 5.5,
  loop: false,
  base: LIRE,
  keys: [
    { t: 0, pose: pose(LIT, tete(0.2, 0.18, 0.04)) },
    { t: 0.5, pose: pose(LIT, OREILLES_ARRIERE, { chest: { r: [-0.08, 0, 0] } }, tete(0.05)), ease: 'outBack' },
    { t: 1.2, pose: pose(LIT, OREILLES_HAUT, { chest: { r: [0.05, 0, 0] } }, tete(0.24, 0, 0.12)) },
    { t: 2.0, pose: pose(JOUE, OREILLES_HAUT, tete(0.14, 0, -0.1)) },
    { t: 3.8, pose: pose(JOUE, OREILLES_HAUT, tete(-0.02, -0.05, -0.16)) },
    { t: 4.8, pose: pose(LIT, tete(0.22, 0.1)) },
    { t: 5.5, pose: pose(LIT, tete(0.2, 0.18, 0.04)) },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 0.3, eyes: 'wide', mouth: 'o' },
    { t: 3.6, eyes: 'happy', mouth: 'smile' },
    { t: 4.8, eyes: 'open' },
  ],
  events: [{ t: 0.35, name: 'oreilles' }],
  exitAt: lireExit(5.5),
};

/** L'image est trop drôle : il rit, le livre tressaute dans ses pattes. */
export const LIRE_RIT = { from: 0.6, to: 4.0 } as const;
export const lire_rit: ClipDef = {
  name: 'lire_rit',
  duration: 5.5,
  loop: false,
  base: LIRE,
  keys: [
    { t: 0, pose: pose(LIT, tete(0.2, 0.18, 0.04)) },
    { t: 0.6, pose: pose(LIT, tete(0.22, 0, 0.1)) },
    { t: 1.1, pose: pose(LIT, OREILLES_ARRIERE, { chest: { r: [-0.12, 0, 0] } }, tete(-0.16, 0, 0.12)), ease: 'outBack' },
    { t: 2.1, pose: pose(LIT, { chest: { r: [0.04, 0, 0] } }, tete(0.22, 0, -0.1)) },
    { t: 2.8, pose: pose(LIT, OREILLES_ARRIERE, { chest: { r: [-0.12, 0, 0] } }, tete(-0.16, -0.1, -0.12)), ease: 'outBack' },
    { t: 4.2, pose: pose(LIT, tete(0.1, 0, 0.1)) },
    { t: 5.5, pose: pose(LIT, tete(0.2, 0.18, 0.04)) },
  ],
  osc: [
    { joint: 'hips', ch: 'p', axis: 1, amp: 0.012, freq: 5, from: LIRE_RIT.from, to: LIRE_RIT.to, fade: 0.3 },
    { joint: 'chest', ch: 'r', axis: 0, amp: 0.05, freq: 5, from: LIRE_RIT.from, to: LIRE_RIT.to, fade: 0.3 },
    { joint: 'footL', ch: 'r', axis: 0, amp: 0.3, freq: 3, from: LIRE_RIT.from, to: LIRE_RIT.to, fade: 0.3 },
    { joint: 'footR', ch: 'r', axis: 0, amp: 0.3, freq: 3, phase: PI, from: LIRE_RIT.from, to: LIRE_RIT.to, fade: 0.3 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 0.5, eyes: 'happy', mouth: 'open' },
    { t: 4.4, eyes: 'open', mouth: 'smile' },
  ],
  events: [
    { t: 1.0, name: 'joie' },
    { t: 1.6, name: 'oreilles' },
    { t: 2.8, name: 'oreilles' },
  ],
  exitAt: lireExit(5.5),
};

/** « Regarde ! » : il retourne le livre vers nous et montre l'image du doigt. */
export const lire_montre: ClipDef = {
  name: 'lire_montre',
  duration: 11.5,
  loop: false,
  base: LIRE,
  keys: [
    { t: 0, pose: pose(LIT, tete(0.2, 0.18, 0.04)) },
    { t: 0.7, pose: pose(LIT, OREILLES_HAUT, tete(-0.05, 0, 0.1)), ease: 'outBack' },
    { t: 1.1, pose: pose(LIT, tete(0.1)) },
    { t: 1.6, pose: pose(PIVOTE, tete(0.02)) },
    { t: 2.2, pose: pose(TIENT, OREILLES_HAUT, tete(-0.05, 0, -0.1)) },
    { t: 2.9, pose: pose(TIENT, tete(-0.03, 0, 0.12)) },
    { t: 3.5, pose: pose(DOIGT_A, tete(0.06, -0.3, 0.08)) },
    { t: 3.8, pose: pose(DOIGT_B, tete(0.09, -0.3, 0.08)) },
    { t: 4.1, pose: pose(DOIGT_A, tete(0.06, -0.3, 0.08)) },
    { t: 4.4, pose: pose(DOIGT_B, tete(0.09, -0.3, 0.08)) },
    { t: 4.7, pose: pose(DOIGT_A, tete(0.02, -0.2)) },
    { t: 5.2, pose: pose(DOIGT_A, OREILLES_HAUT, tete(-0.06, 0, 0.14)) },
    { t: 6.6, pose: pose(DOIGT_A, OREILLES_HAUT, tete(-0.05, 0, 0.1)) },
    { t: 7.1, pose: pose(DOIGT_B, tete(0.08, -0.3, -0.05)) },
    { t: 7.5, pose: pose(DOIGT_A, tete(0.06, -0.28, -0.05)) },
    { t: 8.1, pose: pose(TIENT, tete(-0.05, 0, -0.12)) },
    { t: 9.4, pose: pose(TIENT, tete(-0.04, 0, 0.1)) },
    { t: 10.0, pose: pose(PIVOTE, tete(0.1)) },
    { t: 10.6, pose: pose(LIT, tete(0.24)) },
    { t: 11.5, pose: pose(LIT, tete(0.2, 0.18, 0.04)) },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 0.5, eyes: 'wide', mouth: 'open' },
    { t: 1.6, eyes: 'open', mouth: 'smile' },
    { t: 2.2, eyes: 'happy', mouth: 'open' },
    { t: 3.4, eyes: 'open', mouth: 'o' },
    { t: 3.9, mouth: 'open' },
    { t: 4.4, mouth: 'o' },
    { t: 5.0, eyes: 'happy', mouth: 'open' },
    { t: 6.8, eyes: 'open', mouth: 'o' },
    { t: 8.0, eyes: 'happy', mouth: 'open' },
    { t: 9.8, eyes: 'open', mouth: 'smile' },
  ],
  events: [
    { t: 0.6, name: 'oreilles' },
    { t: 5.1, name: 'joie' },
    { t: 8.1, name: 'joie' },
  ],
  exitAt: lireExit(11.5),
};

/** Fini ! Il referme le livre et le serre contre lui, tout content ; un autre livre le remplace. */
export const lire_fin: ClipDef = {
  name: 'lire_fin',
  duration: 4.2,
  loop: false,
  base: LIRE,
  keys: [
    { t: 0, pose: pose(LIT, tete(0.2, 0.18, 0.04)) },
    { t: 0.6, pose: pose(LIT, tete(0.05, 0, 0.06)) },
    { t: 1.5, pose: pose(PIVOTE, tete(-0.1, 0.04, -0.06)) },
    { t: 2.1, pose: pose(PIVOTE, { chest: { r: [0, 0, 0.06] } }, tete(-0.16, 0.08, 0.2)) },
    { t: 2.8, pose: pose(PIVOTE, { chest: { r: [0, 0, -0.06] } }, tete(-0.16, 0.08, -0.16)) },
    { t: 3.5, pose: pose(PIVOTE, { chest: { r: [0, 0, 0.05] } }, tete(-0.14, 0.08, 0.16)) },
    { t: 4.2, pose: pose(PIVOTE, tete(-0.05, 0, 0.1)) },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 0.7, eyes: 'happy', mouth: 'open' },
    { t: 1.6, eyes: 'closed', mouth: 'smile' },
    { t: 3.7, eyes: 'open', mouth: 'smile' },
  ],
  events: [{ t: 1.7, name: 'joie' }],
  exitAt: lireExit(4.2),
};

/** Le livre pendant chaque clip : repères (voir BookKey) et pages tournées [de, à]. */
export const LIRE_LIVRE: ReadonlyMap<ClipDef, { keys: readonly BookKey[]; page?: readonly [number, number] }> = new Map([
  [lire_ouvre, { keys: [bk(0, SERRE), bk(1.6, SERRE), bk(2.4, LU, { o: 0.1 }), bk(3.4, LU)] }],
  [lire_page, { keys: [bk(0, LU), bk(6.4, LU), bk(7.0, LU_BAS), bk(8.6, LU_BAS), bk(9.3, LU), bk(10, LU)], page: [6.95, 8.65] as const }],
  [lire_etonne, { keys: [bk(0, LU), bk(5.5, LU)] }],
  [lire_rit, { keys: [bk(0, LU), bk(5.5, LU)] }],
  [
    lire_montre,
    {
      keys: [
        bk(0, LU), bk(1.1, LU), bk(1.6, MI_TOUR), bk(2.2, MONTRE), bk(2.9, MONTRE, { ry: 0.06 }), bk(3.5, MONTRE, { ry: 0.12 }),
        bk(7.5, MONTRE, { ry: 0.12 }), bk(8.1, MONTRE), bk(8.7, MONTRE, { ry: -0.06 }), bk(9.4, MONTRE), bk(10.0, MI_TOUR), bk(10.6, LU), bk(11.5, LU),
      ],
    },
  ],
  [lire_fin, { keys: [bk(0, LU), bk(0.6, LU), bk(1.5, SERRE), bk(4.2, SERRE)] }],
]);

// ───────────────────────────── JOUER DEHORS : la balançoire ─────────────────────────────

/** Balancement : période (s), nombre d'allers-retours de la boucle, moment calme (s). */
export const BAL_T = { periode: 2.6, n: 16, calme: 31.2, coucou: 33.4, coucouFin: 36.6 } as const;

const BAL_AV_L = [-0.964, -0.005, 0.739, -0.796, -0.003, -0.006, -0.038];
const BAL_AR_L = [-1.236, 0.063, 0.882, -0.968, -0.006, -0.031, -0.072];
/** Vers l'avant : penché en arrière, jambes tendues. Vers l'arrière : penché en avant, jambes repliées. */
const BAL_AV = pose(
  { hips: { r: [-0.22, 0, 0] }, legL: { r: [-0.12, 0, 0], p: [0, 0.02, 0.05] }, legR: { r: [-0.12, 0, 0], p: [0, 0.02, 0.05] } },
  bL(BAL_AV_L), bR(mir(BAL_AV_L)), tete(-0.02),
);
const BAL_AR = pose(
  { hips: { r: [0.18, 0, 0] }, legL: { r: [0.75, 0, 0] }, legR: { r: [0.75, 0, 0] }, footL: { r: [0.4, 0, 0] }, footR: { r: [0.4, 0, 0] } },
  bL(BAL_AR_L), bR(mir(BAL_AR_L)), tete(-0.12),
);
/** Bras droit qui lâche la corde pour faire coucou (remplace la prise). */
const BAL_COUCOU_R = [0.012, 0.305, -1.744, 0.01, -0.061, 0.06, 0.06];

function balKeys(): ClipDef['keys'] {
  const P = BAL_T.periode;
  const k: ClipDef['keys'] = [];
  for (let i = 0; i <= BAL_T.n; i++) {
    const t = i * P;
    const calme = t >= BAL_T.calme && i < BAL_T.n;
    const salue = (x: number): boolean => x > BAL_T.coucou - 0.5 && x < BAL_T.coucouFin;
    const penche = tete(0, 0, i % 2 ? 0.1 : -0.1);
    k.push({ t, pose: calme ? pose(lerpPose(0.35, salue(t)), penche) : BAL_AR });
    if (i < BAL_T.n) k.push({ t: t + P / 2, pose: calme ? pose(lerpPose(0.65, salue(t + P / 2)), penche) : pose(BAL_AV, penche) });
  }
  return k;
}
/** Mélange des deux poses de la balançoire (0 = arrière, 1 = avant), pour le moment calme. */
function lerpPose(u: number, salue: boolean): Pose {
  const q = lerpQ(BAL_AR_L, BAL_AV_L, u);
  return pose(
    { hips: { r: [0.18 - 0.4 * u, 0, 0] }, legL: { r: [0.75 - 0.87 * u, 0, 0] }, legR: { r: [0.75 - 0.87 * u, 0, 0] } },
    bL(q),
    bR(salue ? BAL_COUCOU_R : mir(q)),
    tete(-0.05, 0, salue ? 0.12 : 0),
  );
}

export const dehors_balance: ClipDef = {
  name: 'dehors_balance',
  duration: BAL_T.periode * BAL_T.n,
  loop: true,
  base: POSES.sit,
  keys: balKeys(),
  osc: [{ joint: 'forearmR', ch: 'r', axis: 2, amp: 0.4, freq: 2.2, from: BAL_T.coucou, to: BAL_T.coucouFin - 0.4, fade: 0.2 }],
  faceKeys: Array.from({ length: BAL_T.n }, (_, i) => {
    const t = i * BAL_T.periode;
    if (t >= BAL_T.calme) return [{ t, eyes: 'open' as const, mouth: (i % 2 ? 'open' : 'smile') as 'open' | 'smile' }];
    // Grand rire quand il monte vers nous, « ooh » quand il repart en arrière.
    return [
      { t: t + BAL_T.periode * 0.05, eyes: (i % 3 === 2 ? 'wide' : 'open') as 'wide' | 'open', mouth: (i % 3 === 2 ? 'o' : 'smile') as 'o' | 'smile' },
      { t: t + BAL_T.periode * 0.5, eyes: 'happy' as const, mouth: 'open' as const },
    ];
  }).flat(),
  events: [
    { t: BAL_T.periode * 0.75, name: 'joie' },
    { t: BAL_T.periode * 4.75, name: 'joie' },
    { t: BAL_T.periode * 8.75, name: 'joie' },
    { t: BAL_T.coucou, name: 'joie' },
  ],
  layers: { sway: false, look: false },
  exitAt: [0, BAL_T.calme],
};

// ───────────────────────────── JOUER DEHORS : le potager ─────────────────────────────

/** Objets du potager dans le repère de root (debout derrière le bac). */
export const POTAGER_L = {
  /** Arrosoir posé dans l'herbe à sa droite (poignée du haut) et son cap. */
  arrosoir: [-0.56, 0.31, 0.02] as V3,
  arrosoirCap: -0.25,
  /** Pied de la carotte qu'il va arracher (bord du bac, juste devant lui). */
  carotte: [0, 0.235, 0.37] as V3,
} as const;

export const ARROSE_T = { prend: 1.0, verse: 2.7, stop: 8.4, pose: 10.0, duree: 11.5 } as const;
const ARR_PREND = pose(lean(0.3, 0.1), bR([-1.03, -0.03, -1.089, -0.643, 0.015, 0.004, -0.035]), bL([0, 0, 0.5, -0.4]), tete(0.15, -0.6, 0.05));
const ARR_PORTE = pose(lean(0, 0.02), bR([-1.299, 0.004, 0.544, -0.504, 0.027, 0.009, 0.086]), bL([-0.1, 0, 0.45, -0.7]), tete(0.12, 0, -0.08));
const ARR_A = pose(lean(0.05, 0.05, 0, -0.1), bR([-1.485, -0.004, 0.523, -0.269, 0.044, 0.034, 0.1]), bL([-0.1, 0, 0.55, -0.7]), tete(0.24, -0.1, 0.1));
const ARR_B = pose(lean(-0.05, 0.08, 0, 0.2), bR([-1.28, 0.003, 0.449, -0.756, 0.005, 0.014, 0.018]), bL([0.1, 0, 0.6, -0.6]), tete(0.24, 0.12, -0.1));

/** Il prend l'arrosoir et arrose les carottes en se balançant. */
export const jardin_arrose: ClipDef = {
  name: 'jardin_arrose',
  duration: ARROSE_T.duree,
  loop: false,
  keys: [
    { t: 0, pose: {} },
    { t: ARROSE_T.prend, pose: ARR_PREND },
    { t: ARROSE_T.prend + 0.25, pose: ARR_PREND },
    { t: 2.1, pose: ARR_PORTE },
    { t: 2.8, pose: ARR_A },
    { t: 4.2, pose: ARR_B },
    { t: 5.6, pose: ARR_A },
    { t: 7.0, pose: ARR_B },
    { t: 8.2, pose: ARR_A },
    { t: 8.9, pose: ARR_PORTE },
    { t: ARROSE_T.pose - 0.2, pose: ARR_PREND },
    { t: ARROSE_T.pose + 0.1, pose: ARR_PREND },
    { t: 10.8, pose: pose(POSES.happy, OREILLES_HAUT), ease: 'outBack' },
    { t: ARROSE_T.duree, pose: {} },
  ],
  osc: [
    { joint: 'hips', ch: 'p', axis: 1, amp: 0.012, freq: 1.43, from: 2.8, to: 8.2, fade: 0.3 },
    { joint: 'tail', ch: 'r', axis: 1, amp: 0.35, freq: 1.43, from: 2.8, to: 8.2, fade: 0.3 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 3.0, mouth: 'o' },
    { t: 3.6, mouth: 'smile' },
    { t: 4.4, eyes: 'happy', mouth: 'smile' },
    { t: 5.6, eyes: 'open', mouth: 'o' },
    { t: 6.2, mouth: 'smile' },
    { t: 7.2, eyes: 'happy' },
    { t: 8.4, eyes: 'open' },
    { t: 10.6, eyes: 'happy', mouth: 'open' },
    { t: 11.2, eyes: 'open', mouth: 'smile' },
  ],
  events: [{ t: 10.7, name: 'joie' }],
  exitAt: [ARROSE_T.duree],
};

export const CAROTTE_T = { prise: 1.4, tire: [2.0, 3.5, 5.0] as const, effort: 0.9, pop: 6.4, plante: 14.6, duree: 16.6 } as const;
const TIRE_BAS_L = [-1, -0.007, -1.229, 0.115, 0.023, 0.1, 0.101];
const TIRE_HAUT_L = [-1.359, 0.003, -0.653, -0.044, -0.098, -0.026, 0.101];
const TIRE_BAS = pose(lean(0, 0.32, -0.02), { hips: { p: [0, 0, 0.03] } }, bL(TIRE_BAS_L), bR(mir(TIRE_BAS_L)), tete(-0.05));
const TIRE_HAUT = pose({ hips: { r: [-0.1, 0, 0], p: [0, 0.02, -0.02] }, chest: { r: [0.05, 0, 0] } }, bL(TIRE_HAUT_L), bR(mir(TIRE_HAUT_L)), OREILLES_ARRIERE, tete(-0.08));
const POP_L = [-1.509, 0.017, -0.506, -0.144, -0.074, 0.037, 0.101];
const POP = pose({ hips: { r: [-0.22, 0, 0], p: [0, 0.05, -0.04] }, chest: { r: [0.05, 0, 0] } }, bL(POP_L), bR(mir(POP_L)), OREILLES_HAUT, tete(-0.05));
const FIER = pose(
  { hips: { r: [-0.05, 0, 0] }, chest: { r: [0.05, 0, 0] } },
  bL([0.132, -0.159, 0.17, -1.103, 0.025, 0.012, -0.047]),
  bR([-1.682, 0.066, 0.007, -0.683, -0.009, 0.057, 0.081]),
  OREILLES_HAUT,
);

/** Il tire, il tire… la carotte sort d'un coup ! Il la montre fièrement, puis la remet en terre. */
export const jardin_carotte: ClipDef = {
  name: 'jardin_carotte',
  duration: CAROTTE_T.duree,
  loop: false,
  keys: [
    { t: 0, pose: {} },
    // Il se frotte les pattes
    { t: 0.4, pose: pose(CLAP, tete(0.25)) },
    { t: 0.6, pose: pose(CLAP, { armL: { r: [0.15, 0, 0] }, armR: { r: [-0.15, 0, 0] } }, tete(0.25)) },
    { t: 0.8, pose: pose(CLAP, { armL: { r: [-0.15, 0, 0] }, armR: { r: [0.15, 0, 0] } }, tete(0.25)) },
    { t: CAROTTE_T.prise, pose: TIRE_BAS },
    { t: CAROTTE_T.tire[0], pose: TIRE_BAS },
    ...CAROTTE_T.tire.flatMap((t, i): ClipDef['keys'] => [
      { t: t + 0.35, pose: pose(TIRE_HAUT, i === 1 ? { head: { r: [0, 0, 0.1] } } : { head: { r: [0, 0, -0.08] } }), ease: 'outQuad' },
      { t: t + CAROTTE_T.effort, pose: pose(TIRE_HAUT, { hips: { r: [-0.04, 0, 0] } }) },
      { t: i < 2 ? t + CAROTTE_T.effort + 0.35 : CAROTTE_T.pop, pose: i < 2 ? TIRE_BAS : pose(TIRE_HAUT, { hips: { r: [-0.08, 0, 0] } }) },
    ]),
    { t: CAROTTE_T.pop + 0.25, pose: POP, ease: 'outBack' },
    { t: CAROTTE_T.pop + 1.1, pose: pose(POP, tete(0.05, 0, 0.1)) },
    { t: CAROTTE_T.pop + 1.7, pose: pose(FIER, tete(-0.02, 0, 0.1)), ease: 'outBack' },
    { t: 9.4, pose: pose(FIER, { chest: { r: [0, 0.1, 0] } }, tete(-0.04, 0, -0.12)) },
    { t: 10.6, pose: pose(FIER, { chest: { r: [0, -0.08, 0] } }, tete(-0.02, -0.2, 0.12)) },
    { t: 12.2, pose: pose(FIER, tete(-0.04, 0, -0.08)) },
    // Il la remet en terre et tapote
    { t: 13.6, pose: pose(POP, { hips: { r: [0.25, 0, 0] } }, tete(0.15)) },
    { t: CAROTTE_T.plante, pose: TIRE_BAS },
    { t: CAROTTE_T.plante + 0.6, pose: TIRE_BAS },
    { t: CAROTTE_T.duree, pose: {} },
  ],
  osc: [
    ...CAROTTE_T.tire.map((t) => ({ joint: 'hips' as const, ch: 'r' as const, axis: 2 as const, amp: 0.05, freq: 5, from: t + 0.2, to: t + CAROTTE_T.effort + 0.2, fade: 0.15 })),
    { joint: 'hips', ch: 'p', axis: 1, amp: 0.025, freq: 2.2, from: CAROTTE_T.pop + 1.8, to: 10.4, fade: 0.2 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 0.3, eyes: 'happy', mouth: 'open' },
    { t: CAROTTE_T.prise - 0.2, eyes: 'open', mouth: 'smile' },
    ...CAROTTE_T.tire.flatMap((t) => [
      { t: t + 0.1, eyes: 'closed' as const, mouth: 'o' as const },
      { t: t + CAROTTE_T.effort + 0.1, eyes: 'wide' as const, mouth: 'neutral' as const },
    ]),
    { t: 6.1, eyes: 'closed', mouth: 'o' },
    { t: CAROTTE_T.pop, eyes: 'wide', mouth: 'o' },
    { t: CAROTTE_T.pop + 1.2, eyes: 'happy', mouth: 'open' },
    { t: 10.4, eyes: 'open', mouth: 'open' },
    { t: 11.2, eyes: 'happy', mouth: 'smile' },
    { t: 12.8, eyes: 'open', mouth: 'smile' },
  ],
  events: [
    { t: CAROTTE_T.pop, name: 'oreilles' },
    { t: CAROTTE_T.pop + 1.5, name: 'joie' },
    { t: 10.0, name: 'joie' },
  ],
  exitAt: [CAROTTE_T.duree],
};

// ───────────────────────────── JOUER DEHORS : le bac à sable ─────────────────────────────

/** Objets du bac à sable dans le repère de root (assis, jambes écartées ; le pâté naît entre ses pieds). */
export const SABLE_L = {
  pate: [0, 0, 0.36] as V3,
  /** Hauteur du seau (donc du pâté). */
  h: 0.17,
  /** Seau posé de côté après le démoulage. */
  seauCote: [-0.36, 0.02, 0.46] as V3,
  /** Pelle plantée dans le tas : pointe (en bas) et manche (en haut). */
  pellePointe: [-0.37, 0.05, 0.24] as V3,
  pelleManche: [-0.37, 0.31, 0.19] as V3,
  tas: [-0.36, 0.07, 0.4] as V3,
} as const;

/** Instants du clip `sable_pate`. */
export const SABLE_T = {
  prendPelle: 0.7,
  /** Trois pelletées : début de chacune ; dans la pelletée : la pelle se charge, puis se vide. */
  pelletees: [1.1, 3.0, 4.9] as const,
  charge: 0.55,
  vide: 1.4,
  tape: [7.0, 7.4, 7.8] as const,
  posePelle: 8.8,
  seau: 9.7,
  retourne: [10.0, 10.8] as const,
  tapote: [11.6, 11.95, 12.3] as const,
  leve: [13.3, 14.2] as const,
  cote: 15.1,
  bravo: 15.8,
  splat: 20.6,
  reprend: 23.6,
  duree: 25.6,
} as const;

const JAMBES_ECARTEES: Pose = { legL: { r: [0, 0, 0.42] }, legR: { r: [0, 0, -0.42] } };
const SABLE_BASE: Pose = pose(POSES.sitFloor, JAMBES_ECARTEES);
const PELLE_PREND = pose(lean(0.15, 0.12), bR([-0.326, -0.145, -0.175, -0.356, -0.018, -0.011, 0]), tete(0.15, -0.45, -0.05));
const CREUSE_A = pose(lean(0.32, 0.25), bR([-0.627, -0.131, -0.257, -0.337, -0.025, -0.008, 0.053]), tete(0.05, -0.4, -0.15));
const CREUSE_B = pose(lean(0.28, 0.2), bR([-0.703, -0.229, -0.291, -0.415]), tete(0.05, -0.35, -0.12));
const VERSE = pose(lean(0.02, 0.15), bR([-0.477, 0.579, 0.349, -0.361, -0.01, -0.014, 0.065]), tete(0.22, -0.05));
const VERSE_HAUT = pose(VERSE, { armR: { r: [-0.25, 0, 0] } });
const SEAU_BORD_L = [-0.503, -0.06, -0.533, -0.108, -0.037, -0.034, 0.117];
const SEAU_BORD = pose(lean(0, 0.55), bL(SEAU_BORD_L), bR(mir(SEAU_BORD_L)), tete(-0.28));
const SEAU_HAUT_L = [-0.728, -0.172, -0.527, -0.146, -0.034, -0.012, 0.089];
const SEAU_HAUT = pose(lean(0, 0.1), bL(SEAU_HAUT_L), bR(mir(SEAU_HAUT_L)), tete(0.1));
const TAPOTE_L = [-0.584, 0.019, -0.804, 0.36, -0.044, -0.002, 0.121];
const TAPOTE = pose(lean(0, 0.45), bL(TAPOTE_L), bR(mir(TAPOTE_L)), tete(-0.2));
const TAPOTE_HAUT = pose(TAPOTE, { hips: { r: [-0.06, 0, 0] }, armL: { r: [-0.4, 0, 0] }, armR: { r: [-0.4, 0, 0] } });
const SEAU_COTE = pose(lean(0.32, 0.35, 0, -0.1), bR([-1.005, 0, 0.282, 0.262, 0.014, -0.007, 0.108]), tete(-0.05, -0.15, -0.2));
const ECRASE_HAUT = pose(lean(0, 0.1), bL([-0.89, -0.031, -0.515, -0.388, -0.025, 0.009, 0.043]), bR([-0.878, 0.028, 0.52, -0.406, 0.025, 0.01, 0.044]), OREILLES_HAUT);
const ECRASE_L = [-0.724, 0.009, -0.612, 0.351, -0.078, -0.052, 0.121];
const ECRASE = pose(lean(0, 0.6), bL(ECRASE_L), bR(mir(ECRASE_L)), tete(-0.3));

const ST = SABLE_T;
/**
 * Le pâté de sable (≈ 26 s) : trois pelletées dans le seau, on tasse à la pelle, on retourne le seau, on
 * tapote, on soulève… un beau pâté ! Il applaudit, puis, splatch, il l'écrase et recommence.
 */
export const sable_pate: ClipDef = {
  name: 'sable_pate',
  duration: ST.duree,
  loop: true,
  base: SABLE_BASE,
  keys: [
    { t: 0, pose: tete(0.1, -0.2) },
    { t: ST.prendPelle, pose: PELLE_PREND },
    { t: ST.prendPelle + 0.15, pose: PELLE_PREND },
    ...ST.pelletees.flatMap((s): ClipDef['keys'] => [
      { t: s + 0.35, pose: CREUSE_A },
      { t: s + ST.charge + 0.15, pose: CREUSE_B },
      { t: s + 1.2, pose: VERSE_HAUT },
      { t: s + ST.vide, pose: VERSE },
      { t: s + ST.vide + 0.2, pose: VERSE },
    ]),
    ...ST.tape.flatMap((t): ClipDef['keys'] => [
      { t: t - 0.18, pose: VERSE_HAUT, ease: 'outQuad' },
      { t, pose: VERSE, ease: 'inQuad' },
    ]),
    { t: ST.posePelle - 0.1, pose: PELLE_PREND },
    { t: ST.posePelle + 0.1, pose: PELLE_PREND },
    // Le seau : hop, à l'envers
    { t: ST.seau, pose: SEAU_BORD },
    { t: ST.retourne[0], pose: SEAU_BORD },
    { t: (ST.retourne[0] + ST.retourne[1]) / 2, pose: SEAU_HAUT },
    { t: ST.retourne[1], pose: SEAU_BORD },
    ...ST.tapote.flatMap((t): ClipDef['keys'] => [
      { t: t - 0.17, pose: TAPOTE_HAUT, ease: 'outQuad' },
      { t, pose: TAPOTE, ease: 'inQuad' },
    ]),
    // Attention… on soulève
    { t: ST.leve[0] - 0.3, pose: SEAU_BORD },
    { t: ST.leve[0], pose: SEAU_BORD },
    { t: ST.leve[1], pose: pose(SEAU_HAUT, OREILLES_HAUT) },
    { t: ST.cote, pose: SEAU_COTE },
    { t: ST.bravo, pose: pose(CLAP_OPEN, OREILLES_HAUT), ease: 'outBack' },
    { t: ST.bravo + 0.25, pose: CLAP, ease: 'inQuad' },
    { t: ST.bravo + 0.5, pose: CLAP_OPEN, ease: 'outQuad' },
    { t: ST.bravo + 0.75, pose: CLAP, ease: 'inQuad' },
    { t: ST.bravo + 1.0, pose: CLAP_OPEN, ease: 'outQuad' },
    { t: ST.bravo + 1.25, pose: CLAP, ease: 'inQuad' },
    { t: ST.bravo + 1.7, pose: pose(tete(0.22, 0, 0.12)) },
    { t: 18.8, pose: pose(tete(0.2, 0, -0.12)) },
    // … une idée de coquin
    { t: 19.5, pose: pose(tete(-0.05, 0, 0.12), OREILLES_HAUT) },
    { t: 20.2, pose: ECRASE_HAUT, ease: 'outBack' },
    { t: ST.splat, pose: ECRASE, ease: 'inQuad' },
    { t: ST.splat + 0.4, pose: ECRASE },
    { t: ST.splat + 1.0, pose: pose(POSES.happy, OREILLES_HAUT), ease: 'outBack' },
    { t: ST.splat + 2.2, pose: pose(POSES.happy, tete(0, 0, -0.28)) },
    // Il reprend le seau
    { t: ST.reprend, pose: SEAU_COTE },
    { t: ST.reprend + 0.8, pose: pose(SEAU_HAUT, tete(0.1)) },
    { t: ST.duree, pose: tete(0.1, -0.2) },
  ],
  osc: [
    { joint: 'tail', ch: 'r', axis: 1, amp: 0.3, freq: 1.2 },
    { joint: 'chest', ch: 'r', axis: 0, amp: 0.06, freq: 5, from: ST.splat + 0.7, to: ST.splat + 2.4, fade: 0.2 },
    { joint: 'footL', ch: 'r', axis: 0, amp: 0.25, freq: 3, from: ST.splat + 0.7, to: ST.splat + 2.4, fade: 0.2 },
    { joint: 'footR', ch: 'r', axis: 0, amp: 0.25, freq: 3, phase: PI, from: ST.splat + 0.7, to: ST.splat + 2.4, fade: 0.2 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 2.4, eyes: 'happy' },
    { t: 3.2, eyes: 'open' },
    { t: 4.3, mouth: 'o' },
    { t: 5.0, mouth: 'smile' },
    { t: 6.9, eyes: 'happy', mouth: 'open' },
    { t: 8.2, eyes: 'open', mouth: 'smile' },
    { t: 10.0, eyes: 'open', mouth: 'o' },
    { t: 11.4, eyes: 'happy', mouth: 'open' },
    { t: 12.8, eyes: 'wide', mouth: 'neutral' },
    { t: 13.9, eyes: 'wide', mouth: 'o' },
    { t: 15.5, eyes: 'happy', mouth: 'open' },
    { t: 17.6, eyes: 'open', mouth: 'smile' },
    { t: 19.4, eyes: 'half', mouth: 'smile' },
    { t: 20.2, eyes: 'wide', mouth: 'open' },
    { t: ST.splat + 0.3, eyes: 'happy', mouth: 'open' },
    { t: 23.2, eyes: 'open', mouth: 'smile' },
  ],
  events: [
    { t: 14.2, name: 'oreilles' },
    { t: ST.bravo, name: 'joie' },
    { t: ST.splat, name: 'oreilles' },
    { t: ST.splat + 0.9, name: 'joie' },
  ],
  exitAt: [0, ST.duree],
};

// ───────────────────────────── TEMPS LIBRE (posture ajoutée par la mise en scène) ─────────────────────────────

/** Il fredonne en se balançant, yeux fermés de plaisir (notes de musique : mise en scène). */
export const libre_fredonne: ClipDef = {
  name: 'libre_fredonne',
  duration: 8,
  loop: true,
  keys: [
    { t: 0, pose: pose({ hips: { r: [0, 0, 0.1] }, chest: { r: [0, 0, 0.06] } }, tete(-0.05, 0.1, 0.16)) },
    { t: 1, pose: pose({ hips: { r: [0, 0, -0.1] }, chest: { r: [0, 0, -0.06] } }, tete(-0.05, -0.1, -0.16)) },
    { t: 2, pose: pose({ hips: { r: [0, 0, 0.1] }, chest: { r: [0, 0, 0.06] } }, tete(-0.05, 0.1, 0.16)) },
    { t: 3, pose: pose({ hips: { r: [0, 0, -0.1] }, chest: { r: [0, 0, -0.06] } }, tete(-0.05, -0.1, -0.16)) },
    { t: 4, pose: pose({ hips: { r: [0, 0, 0.1] }, chest: { r: [0, 0, 0.06] } }, tete(-0.1, 0.1, 0.16)) },
    { t: 5, pose: pose({ hips: { r: [0, 0, -0.1] }, chest: { r: [0, 0, -0.06] } }, tete(-0.12, -0.1, -0.16)) },
    { t: 6, pose: pose({ hips: { r: [0, 0, 0.1] }, chest: { r: [0, 0, 0.06] } }, tete(-0.1, 0.1, 0.16)) },
    { t: 7, pose: pose({ hips: { r: [0, 0, -0.1] }, chest: { r: [0, 0, -0.06] } }, tete(-0.05, -0.1, -0.16)) },
  ],
  osc: [
    { joint: 'footL', ch: 'r', axis: 0, amp: 0.2, freq: 1 },
    { joint: 'footR', ch: 'r', axis: 0, amp: 0.2, freq: 1, phase: PI },
    { joint: 'tail', ch: 'r', axis: 1, amp: 0.3, freq: 1 },
  ],
  faceKeys: [
    { t: 0, eyes: 'happy', mouth: 'o' },
    { t: 0.8, mouth: 'smile' },
    { t: 1.1, mouth: 'o' },
    { t: 2.2, mouth: 'open' },
    { t: 2.9, mouth: 'smile' },
    { t: 3.2, mouth: 'o' },
    { t: 4.2, mouth: 'open' },
    { t: 4.9, mouth: 'o' },
    { t: 5.8, mouth: 'smile' },
    { t: 6.2, mouth: 'open' },
    { t: 6.9, mouth: 'smile' },
  ],
  exitAt: [0, 4],
};

/** Il regarde par la porte-fenêtre (à sa gauche), montre quelque chose dehors, fait signe. */
export const libre_fenetre: ClipDef = {
  name: 'libre_fenetre',
  duration: 9,
  loop: false,
  keys: [
    { t: 0, pose: {} },
    { t: 0.6, pose: pose(OREILLES_HAUT, tete(-0.05, 0.3, 0.05)) },
    { t: 1.3, pose: pose({ hips: { r: [0, 0.25, 0] }, chest: { r: [0, 0.2, 0] } }, OREILLES_HAUT, tete(-0.12, 0.45, 0.08)) },
    { t: 3.0, pose: pose({ hips: { r: [0, 0.25, 0] }, chest: { r: [0, 0.2, 0] } }, OREILLES_HAUT, tete(-0.16, 0.5, -0.08)) },
    { t: 3.6, pose: pose({ hips: { r: [0, 0.2, 0] }, chest: { r: [0, 0.1, 0] } }, bL([-1.066, -0.243, 0.4, -0.2, 0.03, 0.06, 0.06]), OREILLES_HAUT, tete(-0.12, 0.4)), ease: 'outBack' },
    { t: 4.6, pose: pose({ hips: { r: [0, 0.2, 0] }, chest: { r: [0, 0.1, 0] } }, bL([-1.066, -0.243, 0.5, -0.1, 0.03, 0.06, 0.06]), OREILLES_HAUT, tete(-0.1, 0.4, 0.1)) },
    // « Tu as vu ? » : il se retourne vers nous, la patte toujours tendue
    { t: 5.4, pose: pose({ hips: { r: [0, 0.1, 0] } }, bL([-1.0, -0.2, 0.55, -0.1, 0.03, 0.06, 0.04]), tete(-0.04, 0, 0.14)) },
    { t: 7.2, pose: pose({ hips: { r: [0, 0.1, 0] } }, bL([-1.0, -0.2, 0.55, -0.1, 0.03, 0.06, 0.04]), tete(-0.04, 0, -0.1)) },
    { t: 9, pose: {} },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 1.2, eyes: 'wide', mouth: 'o' },
    { t: 3.5, eyes: 'open', mouth: 'open' },
    { t: 5.3, eyes: 'happy', mouth: 'open' },
    { t: 7.4, eyes: 'open', mouth: 'smile' },
  ],
  events: [
    { t: 0.5, name: 'oreilles' },
    { t: 5.3, name: 'joie' },
  ],
  exitAt: [9],
};

/** Il attrape son oreille molle, tire dessus, la lâche : boing ! Et il rit. */
export const libre_oreille: ClipDef = (() => {
  const TIENT_OREILLE = bL([-1.506, -0.422, 0.595, -0.292, 0.064, 0.106, 0.013]);
  const pris: Pose = pose(TIENT_OREILLE, { earL1: { r: [0.1, 0, -1.15] }, earL2: { r: [0, 0, -1.25] } }, tete(0, 0, -0.2));
  const tire: Pose = pose(TIENT_OREILLE, { armL: { r: [0.25, 0, 0] }, earL1: { r: [0.1, 0, -1.35] }, earL2: { r: [0, 0, -1.35] } }, tete(0.05, 0.1, -0.3));
  const boing: Pose = { earL1: { r: [0.1, 0, 0.25] }, earL2: { r: [-0.4, 0, 0.1] } };
  return {
    name: 'libre_oreille',
    duration: 9,
    loop: false,
    keys: [
      { t: 0, pose: {} },
      { t: 0.7, pose: pose(tete(-0.12, 0.25, 0.1)) },
      { t: 1.5, pose: pris },
      { t: 2.0, pose: pris },
      { t: 2.4, pose: tire },
      { t: 2.8, pose: pris },
      { t: 3.2, pose: tire },
      { t: 3.8, pose: tire },
      { t: 3.95, pose: pose(boing, bL([-1.2, -0.3, 0.8, -0.6, 0.03, 0.05, 0.02]), tete(-0.05, 0.1, 0.12)), ease: 'outQuad' },
      { t: 4.6, pose: pose(boing, bL([-0.9, -0.2, 0.8, -0.8]), tete(-0.1, 0.25, 0.1)) },
      { t: 5.3, pose: pose(POSES.happy), ease: 'outBack' },
      { t: 7.4, pose: pose(POSES.happy, tete(0, 0, -0.28)) },
      { t: 9, pose: {} },
    ],
    osc: [
      { joint: 'earL1', ch: 'r', axis: 2, amp: 0.4, freq: 3.4, from: 3.9, to: 5.4, fade: 0.1 },
      { joint: 'earL2', ch: 'r', axis: 0, amp: 0.35, freq: 3.4, phase: 1, from: 3.9, to: 5.6, fade: 0.1 },
      { joint: 'hips', ch: 'p', axis: 1, amp: 0.012, freq: 5, from: 5.2, to: 7.2, fade: 0.2 },
    ],
    faceKeys: [
      { t: 0, eyes: 'open', mouth: 'smile' },
      { t: 0.6, mouth: 'o' },
      { t: 2.0, mouth: 'smile' },
      { t: 3.2, eyes: 'closed', mouth: 'smile' },
      { t: 3.9, eyes: 'wide', mouth: 'o' },
      { t: 5.1, eyes: 'happy', mouth: 'open' },
      { t: 7.8, eyes: 'open', mouth: 'smile' },
    ],
    events: [{ t: 5.2, name: 'joie' }],
    exitAt: [9],
  };
})();

/** Coucou à la caméra, plus long que le coucou d'annonce : il se penche, agite la patte, puis envoie un sourire. */
export const libre_coucou: ClipDef = {
  name: 'libre_coucou',
  duration: 5,
  loop: false,
  keys: [
    { t: 0, pose: {} },
    { t: 0.5, pose: pose(POSES.wave, OREILLES_HAUT), ease: 'outBack' },
    { t: 1.8, pose: pose(POSES.wave, tete(0, 0, -0.24)) },
    { t: 3.0, pose: pose(POSES.wave, OREILLES_HAUT) },
    { t: 3.7, pose: pose(JOUES, tete(0.05, -0.25, 0.1)) },
    { t: 4.4, pose: pose(JOUES, tete(0.05, -0.25, -0.1)) },
    { t: 5, pose: {} },
  ],
  osc: [{ joint: 'forearmR', ch: 'r', axis: 2, amp: 0.4, freq: 2.4, from: 0.4, to: 3.0, fade: 0.12 }],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 0.4, eyes: 'happy', mouth: 'open' },
    { t: 3.5, eyes: 'happy', mouth: 'smile' },
    { t: 4.7, eyes: 'open' },
  ],
  events: [{ t: 0.5, name: 'joie' }],
  exitAt: [5],
};

/** Clips du groupe (inventaire, tests). */
export const CLIPS_JEUX: Record<string, ClipDef> = {
  jouer_tour,
  jouer_vers_tour,
  jouer_vers_train,
  jouer_vers_xylo,
  jouer_train,
  jouer_xylo,
  jouer_range,
  jouer_fini,
  lire_ouvre,
  lire_page,
  lire_etonne,
  lire_rit,
  lire_montre,
  lire_fin,
  dehors_balance,
  jardin_arrose,
  jardin_carotte,
  sable_pate,
  libre_fredonne,
  libre_fenetre,
  libre_oreille,
  libre_coucou,
};
