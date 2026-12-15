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

/** Bras gauche : [épaule x, y, z, coude x]. */
const bL = (q: readonly number[]): Pose => ({ armL: { r: [q[0] ?? 0, q[1] ?? 0, q[2] ?? 0] }, forearmL: { r: [q[3] ?? 0, 0, 0] } });
/** Bras droit : [épaule x, y, z, coude x]. */
const bR = (q: readonly number[]): Pose => ({ armR: { r: [q[0] ?? 0, q[1] ?? 0, q[2] ?? 0] }, forearmR: { r: [q[3] ?? 0, 0, 0] } });
/** Symétrique d'un bras (gauche ↔ droite). */
const mir = (q: readonly number[]): number[] => [q[0] ?? 0, -(q[1] ?? 0), -(q[2] ?? 0), q[3] ?? 0];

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
    [-0.47, 0, 0.18, 0.5],
    [-0.52, 0, -0.06, -0.3],
  ] as [number, number, number, number][],
  xylo: [0, 0.18, 0.34] as V3,
  train: [0, 0, 0.05] as V3,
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
const regardePile: Pose = { head: { r: [0.1, 0.55, 0.0] }, neck: { r: [0, 0.2, 0] } };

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

/** Clips du groupe (inventaire, tests). */
export const CLIPS_JEUX: Record<string, ClipDef> = {
  jouer_tour,
};
