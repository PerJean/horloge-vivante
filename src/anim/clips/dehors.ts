import { POSES, pose } from '../poses';
import type { JointName } from '../../scene/contracts';
import type { ClipDef, FaceKey, JointPose, Oscillator, Pose, PoseKey, Vec3 } from '../types';
import { eatSpoon } from './repas';

/**
 * Clips de l'ÉCOLE et de l'ÉGLISE : le lapin ET les autres personnages (copains, maîtresse, Papa, Maman).
 * Tous les personnages ont le même squelette : un clip se joue sur n'importe lequel d'entre eux
 * (les adultes ont des bras un peu plus longs, l'échelle est portée par root).
 * Importer les clips génériques depuis './generic' (pas depuis './index' : import circulaire).
 *
 * Les instants partagés avec la mise en scène (ballon, marelle, toboggan, lumignon) sont exportés
 * (BALLON_T, MARELLE_T, TOBOGGAN_T, CIERGE_T) : scene/stages/dehors.ts déplace le ballon, les copains
 * et allume le lumignon d'après le temps de ces clips (juste aussi dans une capture figée).
 */

// ───────────────────────────── Outils ─────────────────────────────

const PAIRS: Partial<Record<JointName, JointName>> = {
  earL1: 'earR1',
  earR1: 'earL1',
  earL2: 'earR2',
  earR2: 'earL2',
  armL: 'armR',
  armR: 'armL',
  forearmL: 'forearmR',
  forearmR: 'forearmL',
  legL: 'legR',
  legR: 'legL',
  footL: 'footR',
  footR: 'footL',
};

const mirV = (v: Vec3 | undefined, sx: number, sy: number, sz: number): Vec3 | undefined =>
  v ? [v[0] * sx, v[1] * sy, v[2] * sz] : undefined;

/** Pose symétrique (gauche ↔ droite) : on échange les membres et on retourne les rotations y et z. */
export function mirror(p: Pose): Pose {
  const out: { [k: string]: unknown } = {};
  for (const k of Object.keys(p) as (JointName | 'face')[]) {
    if (k === 'face') {
      out.face = p.face;
      continue;
    }
    const j = p[k] as JointPose;
    const m: { r?: Vec3; p?: Vec3; s?: Vec3 } = {};
    const r = mirV(j.r, 1, -1, -1);
    const q = mirV(j.p, -1, 1, 1);
    if (r) m.r = r;
    if (q) m.p = q;
    if (j.s) m.s = j.s;
    out[PAIRS[k] ?? k] = m;
  }
  return out as Pose;
}

/** Clip symétrique (clés, base, oscillateurs). */
export function mirrorClip(c: ClipDef, name: string): ClipDef {
  return {
    ...c,
    name,
    base: c.base ? mirror(c.base) : undefined,
    keys: c.keys.map((k) => ({ ...k, pose: mirror(k.pose) })),
    osc: c.osc?.map((o) => {
      const joint = PAIRS[o.joint] ?? o.joint;
      // r : y et z changent de signe ; p : x change de signe.
      const flip = (o.ch === 'r' && o.axis !== 0) || (o.ch === 'p' && o.axis === 0);
      return { ...o, joint, amp: flip ? -o.amp : o.amp };
    }),
  };
}

/**
 * Clip bouclé DÉCALÉ dans le temps : à l'instant t, il montre le clip d'origine à t + shift.
 * Sert au partenaire du jeu de ballon (il lance quand le lapin attrape).
 */
export function shiftedClip(c: ClipDef, name: string, shift: number): ClipDef {
  const D = c.duration;
  const w = (t: number): number => {
    const m = (t - shift) % D;
    return m < 0 ? m + D : m;
  };
  const osc: Oscillator[] = [];
  for (const o of c.osc ?? []) {
    const from = o.from ?? 0;
    const to = o.to ?? D;
    if (from === 0 && to === D) {
      osc.push({ ...o, phase: (o.phase ?? 0) + 2 * Math.PI * o.freq * shift });
      continue;
    }
    const a = w(from);
    const b = a + (to - from);
    // La phase suit le décalage : sin(2πf(t' − a) + φ) avec t' = t − shift.
    if (b <= D) osc.push({ ...o, from: a, to: b });
    else {
      osc.push({ ...o, from: a, to: D, fade: 0 });
      osc.push({ ...o, from: 0, to: b - D, fade: 0, phase: (o.phase ?? 0) + 2 * Math.PI * o.freq * (D - a) });
    }
  }
  const keys = c.keys
    .filter((k) => k.t < D)
    .map((k) => ({ ...k, t: w(k.t) }))
    .sort((a, b) => a.t - b.t);
  return {
    ...c,
    name,
    keys,
    faceKeys: c.faceKeys?.map((f) => ({ ...f, t: w(f.t) })).sort((a, b) => a.t - b.t),
    events: c.events?.map((e) => ({ ...e, t: w(e.t) })).sort((a, b) => a.t - b.t),
    osc,
    exitAt: [0],
  };
}

/** Bouche qui parle : ouverte / sourire en alternance entre t0 et t1. */
function talk(t0: number, t1: number, step = 0.2, open: FaceKey['mouth'] = 'open'): FaceKey[] {
  const out: FaceKey[] = [];
  let k = 0;
  for (let t = t0; t < t1 - 1e-6; t += step) out.push({ t: Math.round(t * 1000) / 1000, mouth: k++ % 2 === 0 ? open : 'smile' });
  out.push({ t: t1, mouth: 'smile' });
  return out;
}

/** Garde la même cuillère que eatSpoon (le lapin et les copains ne la lâchent pas en bavardant). */
const SPOON = eatSpoon.props ?? [];

// ───────────────────────────── Poses du haut du corps ─────────────────────────────

/**
 * Grand coucou de la patte droite (lisible de loin). Avec la grosse tête, un bras levé à la verticale resterait
 * DANS la silhouette de la tête : le bras part en diagonale vers l'extérieur, un peu étiré (squash & stretch),
 * le buste et la tête penchent de l'autre côté. Angles cherchés numériquement : patte à 0,41 sur le côté, à
 * hauteur des yeux.
 */
const WAVE_HIGH: Pose = {
  hips: { p: [0, 0.012, 0] },
  chest: { r: [-0.04, 0.1, -0.12] },
  head: { r: [-0.08, 0.1, -0.14] },
  armR: { r: [0.11, 0, -2.02], s: [1.2, 1.2, 1.2] },
  forearmR: { r: [0.32, 0, 0] },
  armL: { r: [0, 0, 0.18] },
  tail: { r: [0.2, 0.2, 0] },
};

/** Joie : bras en V au-dessus de la tête. */
const ARMS_V: Pose = {
  head: { r: [-0.12, 0, 0.05] },
  armL: { r: [-0.25, 0, 1.75] },
  armR: { r: [-0.25, 0, -1.75] },
  forearmL: { r: [0, 0, 0.35] },
  forearmR: { r: [0, 0, -0.35] },
  earL1: { r: [-0.15, 0, -0.1] },
  earR1: { r: [-0.15, 0, 0.1] },
  tail: { r: [0.3, 0, 0] },
};

/** Accroupi avant un bond, en l'air, réception (hanches ; les jambes suivent). */
const CROUCH: Pose = { hips: { p: [0, -0.03, 0], s: [1.06, 0.91, 1.06] }, chest: { r: [0.12, 0, 0] } };
const AIR = (h: number): Pose => ({
  hips: { p: [0, h, 0], s: [0.97, 1.06, 0.97] },
  legL: { r: [0.3, 0, 0.05] },
  legR: { r: [0.3, 0, -0.05] },
  footL: { r: [0.5, 0, 0] },
  footR: { r: [0.5, 0, 0] },
  earL1: { r: [0.25, 0, 0] },
  earR1: { r: [0.25, 0, 0] },
});
const LAND: Pose = { hips: { p: [0, 0, 0], s: [1.04, 0.95, 1.04] }, earL1: { r: [-0.2, 0, 0] }, earR1: { r: [-0.2, 0, 0] } };

/** Suite de `n` petits bonds sur place, avec une pose du haut du corps. */
function hopKeys(t0: number, n: number, period: number, upper: Pose, h = 0.11): PoseKey[] {
  const keys: PoseKey[] = [];
  for (let i = 0; i < n; i++) {
    const t = t0 + i * period;
    keys.push({ t, pose: pose(upper, CROUCH) });
    keys.push({ t: t + period * 0.42, pose: pose(upper, AIR(h)), ease: 'outQuad' });
    keys.push({ t: t + period * 0.8, pose: pose(upper, LAND), ease: 'inQuad' });
  }
  return keys;
}

// ───────────────────────────── Cour : arrivée, sortie ─────────────────────────────

/** Grand coucou aux copains (2,6 s). */
export const eco_coucou: ClipDef = {
  name: 'eco_coucou',
  duration: 2.6,
  loop: false,
  keys: [
    { t: 0, pose: {} },
    { t: 0.3, pose: WAVE_HIGH, ease: 'outBack' },
    { t: 2.15, pose: WAVE_HIGH },
    { t: 2.6, pose: {} },
  ],
  osc: [
    { joint: 'forearmR', ch: 'r', axis: 2, amp: 0.5, freq: 2.2, from: 0.3, to: 2.15, fade: 0.12 },
    { joint: 'armR', ch: 'r', axis: 2, amp: 0.12, freq: 2.2, phase: 1.2, from: 0.3, to: 2.15, fade: 0.12 },
    { joint: 'hips', ch: 'p', axis: 1, amp: 0.012, freq: 2.2, from: 0.3, to: 2.15, fade: 0.15 },
    { joint: 'head', ch: 'r', axis: 2, amp: 0.05, freq: 1.1, from: 0.3, to: 2.15, fade: 0.15 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 0.25, eyes: 'happy', mouth: 'open' },
    { t: 2.2, eyes: 'open', mouth: 'smile' },
  ],
  events: [{ t: 0.35, name: 'joie' }],
  exitAt: [2.6],
};

/** Le même, de la patte gauche (copains : pas tous pareils). */
export const eco_coucouG: ClipDef = mirrorClip(eco_coucou, 'eco_coucouG');

/** Sautille de joie : trois petits bonds, bras en V (2,2 s). */
export const eco_sautille: ClipDef = {
  name: 'eco_sautille',
  duration: 2.2,
  loop: false,
  keys: [{ t: 0, pose: {} }, ...hopKeys(0.15, 3, 0.6, ARMS_V, 0.12), { t: 2.2, pose: {} }],
  osc: [{ joint: 'head', ch: 'r', axis: 2, amp: 0.08, freq: 1.6, from: 0.15, to: 1.95, fade: 0.2 }],
  faceKeys: [
    { t: 0, eyes: 'happy', mouth: 'open' },
    { t: 2.0, eyes: 'open', mouth: 'smile' },
  ],
  events: [
    { t: 0.2, name: 'joie' },
    { t: 0.8, name: 'oreilles' },
    { t: 1.4, name: 'oreilles' },
  ],
  exitAt: [2.2],
};

/** Pattes sur les bretelles du cartable, fier, se balance sur les talons (boucle 3 s). */
const STRAPS: Pose = {
  chest: { r: [-0.05, 0, 0] },
  head: { r: [-0.08, 0, 0.06] },
  armL: { r: [-0.7, 0, -0.35] },
  armR: { r: [-0.7, 0, 0.35] },
  forearmL: { r: [-1.9, 0, 0] },
  forearmR: { r: [-1.9, 0, 0] },
};
export const eco_bretelles: ClipDef = {
  name: 'eco_bretelles',
  duration: 3,
  loop: true,
  keys: [
    { t: 0, pose: pose(STRAPS, { hips: { p: [0, 0.006, 0] } }) },
    { t: 1.5, pose: pose(STRAPS, { hips: { p: [0, 0.006, 0] }, head: { r: [0, 0, -0.12] } }) },
  ],
  osc: [
    { joint: 'hips', ch: 'p', axis: 1, amp: 0.006, freq: 1 },
    { joint: 'chest', ch: 'r', axis: 0, amp: 0.05, freq: 1 },
  ],
  faceKeys: [
    { t: 0, eyes: 'happy', mouth: 'smile' },
    { t: 1.2, eyes: 'open' },
  ],
  exitAt: [0, 1.5],
};

/** Maîtresse : mains jointes devant elle, accueille les enfants (boucle 6 s). */
const CLASPED: Pose = {
  armL: { r: [-0.55, 0, -0.42] },
  armR: { r: [-0.55, 0, 0.42] },
  forearmL: { r: [-0.95, 0, 0] },
  forearmR: { r: [-0.95, 0, 0] },
};
export const maitresse_accueil: ClipDef = {
  name: 'maitresse_accueil',
  duration: 6,
  loop: true,
  keys: [
    { t: 0, pose: pose(CLASPED, { head: { r: [0.06, 0, 0.1] } }) },
    { t: 3, pose: pose(CLASPED, { head: { r: [0.02, 0, -0.06] }, chest: { r: [0, 0, -0.03] } }) },
  ],
  osc: [{ joint: 'head', ch: 'r', axis: 0, amp: 0.05, freq: 0.8, from: 3.2, to: 5.2, fade: 0.4 }],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 3.3, eyes: 'happy' },
    { t: 4.6, eyes: 'open' },
  ],
  exitAt: [0, 3],
};

/**
 * Maîtresse : grand coucou, la patte bien AU-DESSUS de sa tête (sinon, à côté d'un copain, on croirait
 * qu'elle lui tapote la tête), l'autre main posée sur la taille (2,6 s).
 */
const TEACHER_WAVE: Pose = {
  chest: { r: [-0.03, 0.08, 0.05] },
  head: { r: [-0.06, 0.12, 0.1] },
  armR: { r: [-0.15, 0, -2.45] },
  forearmR: { r: [0, 0, -0.3] },
  armL: { r: [-0.4, 0, -0.3] },
  forearmL: { r: [-0.9, 0, 0] },
};
export const maitresse_coucou: ClipDef = {
  name: 'maitresse_coucou',
  duration: 2.6,
  loop: false,
  keys: [
    { t: 0, pose: CLASPED },
    { t: 0.4, pose: TEACHER_WAVE, ease: 'outBack' },
    { t: 2.1, pose: TEACHER_WAVE },
    { t: 2.6, pose: CLASPED },
  ],
  osc: [
    { joint: 'forearmR', ch: 'r', axis: 2, amp: 0.4, freq: 1.8, from: 0.4, to: 2.1, fade: 0.15 },
    { joint: 'armR', ch: 'r', axis: 2, amp: 0.08, freq: 1.8, phase: 1.2, from: 0.4, to: 2.1, fade: 0.15 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 0.35, eyes: 'happy', mouth: 'open' },
    { t: 2.2, eyes: 'open', mouth: 'smile' },
  ],
  exitAt: [2.6],
};

// ───────────────────────────── Classe (assis au pupitre) ─────────────────────────────

/**
 * Les élèves sont assis de ¾, tournés vers le tableau (à gauche de l'image) : leur côté GAUCHE est vers la
 * caméra. Tous les gestes lisibles (main levée, crayon, dessin) se font donc de la patte GAUCHE ; la droite est
 * cachée par la grosse tête. Base « à table » : jambes sous le pupitre (même hauteur que la table de cantine).
 */
const DESK: Pose = POSES.sitTable;

/** Écoute la maîtresse : tête penchée, petits hochements (boucle 6 s ; le regard est donné par la mise en scène). */
export const classe_ecoute: ClipDef = {
  name: 'classe_ecoute',
  duration: 6,
  loop: true,
  base: DESK,
  keys: [
    { t: 0, pose: { head: { r: [0.02, 0, 0.1] }, chest: { r: [0.03, 0, 0] } } },
    { t: 3, pose: { head: { r: [0.04, 0, -0.07] }, chest: { r: [0.05, 0, 0] } } },
  ],
  osc: [
    { joint: 'head', ch: 'r', axis: 0, amp: 0.035, freq: 0.5 },
    { joint: 'legL', ch: 'r', axis: 0, amp: 0.12, freq: 0.6 },
    { joint: 'legR', ch: 'r', axis: 0, amp: 0.12, freq: 0.6, phase: Math.PI },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 3.4, mouth: 'neutral' },
    { t: 4.6, mouth: 'smile' },
  ],
  exitAt: [0, 3],
};

/**
 * Main GAUCHE levée (patte qui s'agite : « moi ! moi ! »), il se soulève de sa chaise. Comme pour le coucou,
 * le bras part en diagonale, étiré, le buste penché de l'autre côté : la patte sort de la silhouette de la tête
 * (0,43 sur le côté, à hauteur des yeux ; angles cherchés numériquement).
 */
const HAND_UP: Pose = {
  hips: { p: [0, 0.04, 0.04] },
  body: { s: [0.98, 1.04, 0.98] },
  chest: { r: [-0.08, -0.08, 0.22] },
  head: { r: [-0.1, 0, 0.18] },
  armL: { r: [0.84, 0.09, 1.92], s: [1.25, 1.25, 1.25] },
  forearmL: { r: [0.82, 0, 0] },
  armR: { r: [-0.1, 0, 0.1] },
  forearmR: { r: [-0.5, 0, 0] },
  earL1: { r: [-0.1, 0, 0] },
  earR1: { r: [-0.1, 0, 0] },
};
/** Il répond : patte gauche à mi-hauteur, paume ouverte. */
const ANSWER: Pose = {
  chest: { r: [-0.04, -0.05, 0] },
  head: { r: [-0.06, 0, -0.06] },
  armL: { r: [-0.55, 0, 0.75] },
  forearmL: { r: [-0.9, 0, 0] },
};

export const CLASSE_T = { duration: 5.2, up: 0.35, star: 0.9, down: 3.4 } as const;

/** Lève la main (5,2 s) : bras tendu, rebonds sur la chaise, puis répond à la maîtresse. */
export const classe_leve_main: ClipDef = {
  name: 'classe_leve_main',
  duration: CLASSE_T.duration,
  loop: false,
  base: DESK,
  keys: [
    { t: 0, pose: {} },
    { t: CLASSE_T.up, pose: HAND_UP, ease: 'outBack' },
    { t: CLASSE_T.down, pose: HAND_UP },
    { t: 3.85, pose: ANSWER },
    { t: 4.7, pose: pose(ANSWER, { head: { r: [0, 0, -0.1] } }) },
    { t: 5.2, pose: {} },
  ],
  osc: [
    { joint: 'forearmL', ch: 'r', axis: 2, amp: 0.25, freq: 3, from: CLASSE_T.up, to: CLASSE_T.down, fade: 0.15 },
    { joint: 'hips', ch: 'p', axis: 1, amp: 0.016, freq: 2.6, from: CLASSE_T.up, to: CLASSE_T.down, fade: 0.15 },
    { joint: 'head', ch: 'r', axis: 2, amp: 0.05, freq: 1.3, from: CLASSE_T.up, to: CLASSE_T.down, fade: 0.2 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 0.3, eyes: 'wide', mouth: 'open' },
    { t: 1.4, eyes: 'happy', mouth: 'open' },
    { t: 2.6, eyes: 'wide', mouth: 'open' },
    { t: 3.4, eyes: 'open' },
    ...talk(3.7, 4.6, 0.18),
    { t: 4.7, eyes: 'happy', mouth: 'smile' },
  ],
  events: [
    { t: 0.4, name: 'joie' },
    { t: CLASSE_T.star, name: 'etoile' },
  ],
  exitAt: [CLASSE_T.duration],
};

/**
 * Penché sur le pupitre, il écrit de la patte gauche sur le côté gauche du pupitre (côté caméra : sous sa
 * grosse tête, la patte serait cachée), la tête tournée vers sa feuille ; puis relève la tête, content
 * (boucle 8 s). Les bras sont courts : il s'avance au bord de sa chaise (hips.p.z). Angles cherchés
 * numériquement : patte à 0,31 devant lui, 0,12 au-dessus du plateau, la pointe du crayon (0,17) sur le pupitre.
 */
const WRITE: Pose = {
  hips: { p: [0, 0, 0.16], r: [0.06, 0, 0] },
  chest: { r: [0.2, 0.12, 0] },
  head: { r: [0.3, 0.3, -0.05] },
  armL: { r: [-0.44, -0.03, -0.43] },
  forearmL: { r: [0.83, 0, 0] },
  armR: { r: [-0.35, 0, 0.3] },
  forearmR: { r: [-0.5, 0, 0] },
};
/** Longueur du crayon le long de l'avant-bras (mise en scène) : un gros crayon de couleur, lisible de loin. */
export const CRAYON_L = 0.17;
const LOOK_UP: Pose = { chest: { r: [-0.25, 0, 0] }, head: { r: [-0.35, -0.1, 0.12] } };
export const classe_ecrit: ClipDef = {
  name: 'classe_ecrit',
  duration: 8,
  loop: true,
  base: DESK,
  keys: [
    { t: 0, pose: WRITE },
    { t: 4.8, pose: pose(WRITE, { head: { r: [0.04, -0.08, 0] } }) },
    { t: 5.3, pose: pose(WRITE, LOOK_UP), ease: 'outBack' },
    { t: 6.6, pose: pose(WRITE, LOOK_UP) },
    { t: 7.2, pose: WRITE },
  ],
  osc: [
    { joint: 'armL', ch: 'r', axis: 1, amp: 0.12, freq: 2.2, from: 0, to: 4.9, fade: 0.2 },
    { joint: 'forearmL', ch: 'r', axis: 0, amp: 0.1, freq: 5.5, from: 0, to: 4.9, fade: 0.2 },
    { joint: 'head', ch: 'r', axis: 2, amp: 0.04, freq: 0.8, from: 0, to: 4.9, fade: 0.3 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'o' },
    { t: 5.2, eyes: 'happy', mouth: 'smile' },
    { t: 6.8, eyes: 'open', mouth: 'o' },
  ],
  events: [{ t: 5.3, name: 'joie' }],
  layers: { look: false },
  exitAt: [0],
};

/**
 * Montre son dessin (4,4 s) : il se tourne vers nous et brandit sa feuille de la patte droite, du côté de la
 * maîtresse (devant lui, elle cacherait sa tête ; à gauche, la souris), l'autre patte sur le cœur, fier.
 * La feuille (mise en scène) est posée au-dessus de la patte droite de DESSIN_T.show à DESSIN_T.hide.
 */
export const DESSIN_T = { show: 0.3, hide: 3.9, duration: 4.4 } as const;
const SHOW: Pose = {
  hips: { p: [0, 0.03, 0.05], r: [0, 0.45, 0] },
  body: { s: [0.98, 1.03, 0.98] },
  chest: { r: [-0.1, 0.05, -0.06] },
  head: { r: [-0.06, -0.12, -0.12] },
  armR: { r: [0.15, 0, -2.0] },
  forearmR: { r: [-0.2, 0, -0.25] },
  armL: { r: [-0.6, 0, -0.35] },
  forearmL: { r: [-1.0, 0, 0] },
};
export const classe_montre: ClipDef = {
  name: 'classe_montre',
  duration: DESSIN_T.duration,
  loop: false,
  base: DESK,
  keys: [
    { t: 0, pose: {} },
    { t: 0.45, pose: SHOW, ease: 'outBack' },
    { t: 3.7, pose: pose(SHOW, { head: { r: [0, 0, -0.18] } }) },
    { t: DESSIN_T.duration, pose: {} },
  ],
  osc: [
    { joint: 'armR', ch: 'r', axis: 2, amp: 0.1, freq: 1.4, from: 0.5, to: 3.6, fade: 0.2 },
    { joint: 'hips', ch: 'p', axis: 1, amp: 0.012, freq: 2.8, from: 0.5, to: 3.6, fade: 0.2 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 0.4, eyes: 'happy', mouth: 'open' },
    { t: 2.2, eyes: 'wide', mouth: 'smile' },
    { t: 2.9, eyes: 'happy', mouth: 'open' },
    { t: 4.0, eyes: 'open', mouth: 'smile' },
  ],
  events: [
    { t: 0.5, name: 'joie' },
    { t: 1.5, name: 'oreilles' },
  ],
  layers: { look: false },
  exitAt: [DESSIN_T.duration],
};

/** Regarde la maîtresse en hochant la tête, content (boucle 5 s). */
export const classe_regarde: ClipDef = {
  name: 'classe_regarde',
  duration: 5,
  loop: true,
  base: DESK,
  keys: [
    { t: 0, pose: { chest: { r: [0.06, 0, 0] }, head: { r: [-0.06, 0, 0.08] } } },
    { t: 2.5, pose: { chest: { r: [0.06, 0, 0] }, head: { r: [-0.04, 0, -0.04] } } },
  ],
  osc: [
    { joint: 'head', ch: 'r', axis: 0, amp: 0.07, freq: 1.4, from: 1, to: 2.4, fade: 0.2 },
    { joint: 'legL', ch: 'r', axis: 0, amp: 0.15, freq: 0.8 },
    { joint: 'legR', ch: 'r', axis: 0, amp: 0.15, freq: 0.8, phase: Math.PI },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 1.0, eyes: 'happy' },
    { t: 2.6, eyes: 'open' },
  ],
  exitAt: [0, 2.5],
};

/** Rit en classe, assis (pattes sur le ventre). */
const CLASS_LAUGH = (h: number): Pose => ({
  chest: { r: [-0.1, 0, 0] },
  head: { r: [-0.18, 0, h] },
  armL: { r: [-0.2, 0, -0.25] },
  armR: { r: [-0.2, 0, 0.25] },
  forearmL: { r: [-0.8, 0, 0] },
  forearmR: { r: [-0.8, 0, 0] },
});
export const classe_rit: ClipDef = {
  name: 'classe_rit',
  duration: 2.2,
  loop: false,
  base: DESK,
  keys: [
    { t: 0, pose: {} },
    { t: 0.25, pose: CLASS_LAUGH(0.12), ease: 'outBack' },
    { t: 1.8, pose: pose(CLASS_LAUGH(-0.1), { chest: { r: [0.04, 0, 0] }, head: { r: [0.08, 0, 0] } }) },
    { t: 2.2, pose: {} },
  ],
  osc: [
    { joint: 'chest', ch: 'r', axis: 0, amp: 0.07, freq: 5, from: 0.2, to: 1.8, fade: 0.1 },
    { joint: 'hips', ch: 'p', axis: 1, amp: 0.008, freq: 5, from: 0.2, to: 1.8, fade: 0.1 },
  ],
  faceKeys: [
    { t: 0, eyes: 'happy', mouth: 'open' },
    { t: 1.9, eyes: 'open', mouth: 'smile' },
  ],
  events: [
    { t: 0.1, name: 'joie' },
    { t: 0.8, name: 'oreilles' },
  ],
  exitAt: [2.2],
};

/** Maîtresse : bras tendu vers le tableau, elle montre les lettres une à une en expliquant (boucle 6 s). */
const BOOK: Pose = { armL: { r: [-1.05, 0, -0.5] }, forearmL: { r: [-1.25, 0, 0] } };
const POINT = (dx: number, dy: number): Pose =>
  pose(BOOK, {
    chest: { r: [0, -0.12, 0.04] },
    head: { r: [-0.05, -0.1, 0] },
    armR: { r: [-0.3 + dx, 0, -1.5 + dy] },
    forearmR: { r: [0, 0, -0.12] },
  });
export const maitresse_montre: ClipDef = {
  name: 'maitresse_montre',
  duration: 6,
  loop: true,
  keys: [
    { t: 0, pose: POINT(0, 0) },
    { t: 1.4, pose: POINT(0, 0) },
    { t: 1.8, pose: POINT(-0.22, -0.05) },
    { t: 3.0, pose: POINT(-0.22, -0.05) },
    { t: 3.4, pose: POINT(-0.44, 0.0) },
    { t: 4.4, pose: POINT(-0.44, 0.0) },
    {
      t: 4.9,
      pose: pose(BOOK, { chest: { r: [0, 0.12, 0] }, head: { r: [0.02, 0.15, 0.08] }, armR: { r: [-0.7, 0, -0.5] }, forearmR: { r: [-0.6, 0, 0] } }),
    },
    {
      t: 5.6,
      pose: pose(BOOK, { chest: { r: [0, 0.12, 0] }, head: { r: [0.02, 0.15, 0.08] }, armR: { r: [-0.7, 0, -0.5] }, forearmR: { r: [-0.6, 0, 0] } }),
    },
  ],
  osc: [{ joint: 'forearmR', ch: 'r', axis: 2, amp: 0.06, freq: 2.5, from: 0.2, to: 4.4, fade: 0.1 }],
  faceKeys: [{ t: 0, eyes: 'open' }, ...talk(0.2, 4.4, 0.24), { t: 4.9, eyes: 'happy', mouth: 'smile' }, { t: 5.8, eyes: 'open' }],
  exitAt: [0],
};

/** Maîtresse : se tourne vers le lapin qui lève la main, patte ouverte vers lui, hoche la tête (5,2 s). */
const ASK: Pose = pose(BOOK, {
  chest: { r: [0, 0.18, 0] },
  head: { r: [0.04, 0.1, 0.1] },
  armR: { r: [-1.0, 0.3, -0.35] },
  forearmR: { r: [-0.35, 0, 0] },
});
export const maitresse_interroge: ClipDef = {
  name: 'maitresse_interroge',
  duration: CLASSE_T.duration,
  loop: false,
  keys: [
    { t: 0, pose: POINT(0, 0) },
    { t: 0.9, pose: POINT(0, 0) },
    { t: 1.5, pose: ASK },
    { t: 4.6, pose: ASK },
    { t: 5.2, pose: POINT(0, 0) },
  ],
  osc: [{ joint: 'head', ch: 'r', axis: 0, amp: 0.06, freq: 1.2, from: 3.8, to: 4.8, fade: 0.2 }],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 1.5, eyes: 'happy', mouth: 'open' },
    { t: 2.1, mouth: 'smile' },
    { t: 3.7, eyes: 'open' },
    { t: 4.0, eyes: 'happy', mouth: 'smile' },
  ],
  exitAt: [CLASSE_T.duration],
};

// ───────────────────────────── Récré : ballon (au pied) ─────────────────────────────

/**
 * Football à deux : le lapin a le ballon au pied, prend son élan, tire ; le ballon roule jusqu'au copain qui
 * l'arrête du pied, tire à son tour ; le lapin l'arrête (boucle). Le ballon roule au sol, juste devant le pied
 * droit de chacun (BALLON_PIED, repère de root) : la mise en scène le fait rouler d'après ces instants.
 */
export const BALLON_T = { T: 3.2, kick: 0.8, stopCopain: 1.55, kickCopain: 2.4, stop: 3.15 } as const;
/** Centre du ballon arrêté, dans le repère de root (devant le pied droit, rotation `turn` comprise par la mise en scène). */
export const BALLON_PIED: readonly [number, number, number] = [-0.1, 0.16, 0.42];

/** Pied droit posé contre le ballon, bras écartés pour l'équilibre. */
const FOOT_STOP: Pose = {
  hips: { p: [0.02, 0, 0] },
  chest: { r: [0.06, 0, 0.03] },
  head: { r: [0.12, 0, 0] },
  legR: { r: [-0.55, 0, 0] },
  footR: { r: [-0.25, 0, 0] },
  armL: { r: [-0.1, 0, 0.55] },
  armR: { r: [-0.1, 0, -0.45] },
};
/** Élan : la jambe droite part en arrière, le poids sur la gauche. */
const FOOT_BACK: Pose = {
  hips: { p: [0.035, 0.01, -0.01] },
  chest: { r: [-0.08, 0, 0.06] },
  head: { r: [0.08, 0, 0.04] },
  legR: { r: [0.85, 0, -0.05] },
  footR: { r: [0.6, 0, 0] },
  armL: { r: [-0.4, 0, 0.75] },
  armR: { r: [0.35, 0, -0.6] },
};
/** Tir : la jambe fouette vers l'avant. */
const FOOT_KICK: Pose = {
  hips: { p: [0.02, 0.025, 0.03] },
  chest: { r: [0.1, 0, 0] },
  head: { r: [0.02, 0, 0] },
  legR: { r: [-1.05, 0, 0.05] },
  footR: { r: [-0.35, 0, 0] },
  armL: { r: [0.3, 0, 0.6] },
  armR: { r: [-0.6, 0, -0.5] },
};
/** Attend le ballon : un peu accroupi, bras écartés, prêt. */
const FOOT_READY: Pose = {
  hips: { p: [0, -0.015, 0] },
  chest: { r: [0.1, 0, 0] },
  head: { r: [0.04, 0, 0] },
  armL: { r: [-0.35, 0, 0.45] },
  armR: { r: [-0.35, 0, -0.45] },
  forearmL: { r: [-0.4, 0, 0] },
  forearmR: { r: [-0.4, 0, 0] },
};

/** `turn` : rotation du corps (hanches) vers le partenaire, le personnage restant de ¾ face caméra. */
function makeBallon(name: string, turn: number): ClipDef {
  const B = BALLON_T;
  return {
    name,
    duration: B.T,
    loop: true,
    base: { hips: { r: [0, turn, 0] } },
    keys: [
      { t: 0, pose: FOOT_STOP },
      { t: 0.3, pose: pose(FOOT_STOP, { head: { r: [-0.08, 0, 0] } }) },
      { t: 0.65, pose: FOOT_BACK, ease: 'inOutCubic' },
      { t: B.kick, pose: FOOT_KICK, ease: 'inQuad' },
      { t: 1.15, pose: FOOT_KICK },
      { t: 1.6, pose: FOOT_READY },
      { t: 2.3, pose: FOOT_READY },
      { t: 2.75, pose: pose(FOOT_READY, { hips: { p: [0, -0.01, 0] }, chest: { r: [0.06, 0, 0] } }) },
      { t: B.stop, pose: FOOT_STOP, ease: 'outQuad' },
    ],
    osc: [
      { joint: 'hips', ch: 'p', axis: 0, amp: 0.02, freq: 1.4, from: 1.6, to: 2.9, fade: 0.2 },
      { joint: 'chest', ch: 'r', axis: 2, amp: 0.05, freq: 1.4, from: 1.6, to: 2.9, fade: 0.2 },
    ],
    faceKeys: [
      { t: 0, eyes: 'happy', mouth: 'smile' },
      { t: 0.45, eyes: 'open', mouth: 'o' },
      { t: B.kick, eyes: 'happy', mouth: 'open' },
      { t: 1.4, eyes: 'open', mouth: 'smile' },
      { t: 2.45, eyes: 'wide', mouth: 'open' },
      { t: B.stop, eyes: 'happy', mouth: 'open' },
    ],
    events: [
      { t: B.kick, name: 'joie' },
      { t: B.stop, name: 'oreilles' },
    ],
    exitAt: [0],
  };
}

/** Rotation du corps vers le partenaire (radians, hanches). */
export const BALLON_TURN = { droite: 0.55, gauche: -0.55 } as const;
/** Le lapin joue avec le renard (à sa gauche, côté +x) ou avec la souris (à sa droite, côté −x). */
export const ballon_droite: ClipDef = makeBallon('ballon_droite', BALLON_TURN.droite);
export const ballon_gauche: ClipDef = makeBallon('ballon_gauche', BALLON_TURN.gauche);
/** Le partenaire : le même jeu, décalé d'une demi-période (il tire quand le lapin vient de tirer). */
export const ballon_copain: ClipDef = shiftedClip(makeBallon('ballon_copain0', 0), 'ballon_copain', BALLON_T.T / 2);

/** But ! Il saute de joie, bras en V, le ballon à ses pieds (2,4 s). */
export const ballon_victoire: ClipDef = {
  name: 'ballon_victoire',
  duration: 2.4,
  loop: false,
  keys: [{ t: 0, pose: FOOT_STOP }, ...hopKeys(0.3, 3, 0.62, ARMS_V, 0.12), { t: 2.4, pose: {} }],
  faceKeys: [
    { t: 0, eyes: 'happy', mouth: 'open' },
    { t: 2.2, eyes: 'happy', mouth: 'smile' },
  ],
  events: [
    { t: 0.35, name: 'joie' },
    { t: 1.0, name: 'oreilles' },
    { t: 1.6, name: 'oreilles' },
  ],
  exitAt: [2.4],
};

/** Le copain applaudit (bravo !), 2,4 s. */
const CLAP_OPEN: Pose = {
  chest: { r: [-0.04, 0, 0] },
  head: { r: [-0.08, 0, 0.08] },
  armL: { r: [-1.25, 0, 0.05] },
  armR: { r: [-1.25, 0, -0.05] },
  forearmL: { r: [-0.6, 0, 0] },
  forearmR: { r: [-0.6, 0, 0] },
};
export const eco_applaudit: ClipDef = {
  name: 'eco_applaudit',
  duration: 2.4,
  loop: false,
  keys: [
    { t: 0, pose: {} },
    { t: 0.25, pose: CLAP_OPEN, ease: 'outBack' },
    { t: 2.0, pose: CLAP_OPEN },
    { t: 2.4, pose: {} },
  ],
  osc: [
    { joint: 'armL', ch: 'r', axis: 2, amp: -0.3, freq: 3.2, from: 0.25, to: 2.0, fade: 0.1 },
    { joint: 'armR', ch: 'r', axis: 2, amp: 0.3, freq: 3.2, from: 0.25, to: 2.0, fade: 0.1 },
    { joint: 'hips', ch: 'p', axis: 1, amp: 0.012, freq: 1.6, from: 0.25, to: 2.0, fade: 0.2 },
  ],
  faceKeys: [
    { t: 0, eyes: 'happy', mouth: 'open' },
    { t: 2.1, eyes: 'open', mouth: 'smile' },
  ],
  events: [{ t: 0.3, name: 'joie' }],
  exitAt: [2.4],
};

// ───────────────────────────── Récré : marelle (souris) ─────────────────────────────

/**
 * Marelle : 7 bonds à cloche-pied (ou pieds écartés sur les cases doubles) jusqu'au ciel, demi-tour sauté,
 * 7 bonds pour revenir, demi-tour, petite pause. La mise en scène déplace root d'une case à l'autre pendant
 * la phase en l'air de chaque bond (MARELLE_T).
 */
export const MARELLE_T = {
  start: 0.4,
  hop: 0.55,
  n: 7,
  turn: 0.7,
  /** Cases doubles (pieds écartés) : indices des bonds (0 = première case). */
  wide: [3, 5, 6] as readonly number[],
  get back(): number {
    return this.start + this.n * this.hop + this.turn;
  },
  get duration(): number {
    return this.back + this.n * this.hop + this.turn + 0.6;
  },
} as const;

const ONE_FOOT: Pose = { legR: { r: [0.7, 0, -0.05] }, footR: { r: [0.9, 0, 0] }, armL: { r: [-0.3, 0, 0.7] }, armR: { r: [-0.3, 0, -0.7] } };
const TWO_FEET: Pose = { legL: { r: [0, 0, 0.3] }, legR: { r: [0, 0, -0.3] }, armL: { r: [-0.2, 0, 0.9] }, armR: { r: [-0.2, 0, -0.9] } };

function marelleKeys(): PoseKey[] {
  const M = MARELLE_T;
  const keys: PoseKey[] = [{ t: 0, pose: TWO_FEET }];
  const leg = (t0: number): void => {
    for (let i = 0; i < M.n; i++) {
      const up = M.wide.includes(i) ? TWO_FEET : ONE_FOOT;
      const t = t0 + i * M.hop;
      keys.push({ t, pose: pose(up, CROUCH) });
      keys.push({ t: t + M.hop * 0.45, pose: pose(up, AIR(0.12)), ease: 'outQuad' });
      keys.push({ t: t + M.hop * 0.85, pose: pose(up, LAND), ease: 'inQuad' });
    }
    // Demi-tour sauté, bras en V.
    const tt = t0 + M.n * M.hop;
    keys.push({ t: tt + 0.05, pose: pose(ARMS_V, CROUCH) });
    keys.push({ t: tt + M.turn * 0.45, pose: pose(ARMS_V, AIR(0.16)), ease: 'outQuad' });
    keys.push({ t: tt + M.turn * 0.9, pose: pose(TWO_FEET, LAND), ease: 'inQuad' });
  };
  leg(M.start);
  leg(M.back);
  keys.push({ t: M.duration - 0.1, pose: TWO_FEET });
  return keys;
}

export const marelle: ClipDef = {
  name: 'marelle',
  duration: MARELLE_T.duration,
  loop: true,
  keys: marelleKeys(),
  osc: [{ joint: 'head', ch: 'r', axis: 2, amp: 0.06, freq: 0.9 }],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: MARELLE_T.start + MARELLE_T.n * MARELLE_T.hop, eyes: 'happy', mouth: 'open' },
    { t: MARELLE_T.back + 0.3, eyes: 'open', mouth: 'smile' },
    { t: MARELLE_T.back + MARELLE_T.n * MARELLE_T.hop, eyes: 'happy', mouth: 'open' },
    { t: MARELLE_T.duration - 0.4, eyes: 'open', mouth: 'smile' },
  ],
  events: [
    { t: MARELLE_T.start + MARELLE_T.n * MARELLE_T.hop + 0.1, name: 'joie' },
    { t: MARELLE_T.back + MARELLE_T.n * MARELLE_T.hop + 0.1, name: 'joie' },
  ],
  layers: { look: false },
  exitAt: [0],
};

// ───────────────────────────── Récré : toboggan (renard) ─────────────────────────────

/**
 * Toboggan : grimpe à l'échelle, s'assoit en haut, glisse (« youpi ! »), se relève et court reprendre sa place
 * au pied de l'échelle. La mise en scène suit ces instants pour déplacer root (TOBOGGAN_T).
 */
export const TOBOGGAN_T = { climb: 1.7, sit: 2.3, slide: 3.3, up: 3.8, cheer: 5.4, run: 8.2, duration: 8.8 } as const;

const CLIMB_A: Pose = {
  chest: { r: [0.18, 0, 0] },
  armL: { r: [-2.4, 0, -0.1] },
  armR: { r: [-1.6, 0, 0.1] },
  forearmL: { r: [-0.5, 0, 0] },
  forearmR: { r: [-0.7, 0, 0] },
  legL: { r: [-0.7, 0, 0] },
  legR: { r: [0.1, 0, 0] },
};
const CLIMB_B: Pose = mirror(CLIMB_A);
const SLIDE_SIT: Pose = pose(POSES.sitFloor, {
  hips: { p: [0, 0.02, 0] },
  armL: { r: [0.3, 0, 1.2] },
  armR: { r: [0.3, 0, -1.2] },
  forearmL: { r: [0, 0, 0.3] },
  forearmR: { r: [0, 0, -0.3] },
  head: { r: [-0.1, 0, 0] },
});
const RUN_A: Pose = { chest: { r: [0.15, 0, 0] }, armL: { r: [0.6, 0, 0.2] }, armR: { r: [-0.7, 0, -0.2] }, legL: { r: [-0.5, 0, 0] }, legR: { r: [0.4, 0, 0] } };
const RUN_B: Pose = mirror(RUN_A);

function tobogganKeys(): PoseKey[] {
  const T = TOBOGGAN_T;
  const keys: PoseKey[] = [{ t: 0, pose: CLIMB_B }];
  for (let i = 1; i <= 5; i++) keys.push({ t: (T.climb * i) / 5, pose: i % 2 ? CLIMB_A : CLIMB_B });
  keys.push({ t: T.sit, pose: pose(POSES.sitFloor, { head: { r: [-0.05, 0, 0.08] } }) });
  keys.push({ t: T.sit + 0.25, pose: SLIDE_SIT, ease: 'outBack' });
  keys.push({ t: T.slide, pose: SLIDE_SIT });
  keys.push({ t: T.up, pose: pose(ARMS_V, { hips: { p: [0, 0.02, 0] } }), ease: 'outBack' });
  // En bas : deux sauts de joie face à nous, bras en V (« encore ! »), avant de repartir en courant.
  keys.push(...hopKeys(T.up + 0.1, 2, 0.7, ARMS_V, 0.1));
  keys.push({ t: T.cheer, pose: ARMS_V });
  const n = 7;
  for (let i = 0; i < n; i++) {
    const t = T.cheer + 0.2 + ((T.run - T.cheer - 0.2) * i) / n;
    keys.push({ t, pose: pose(i % 2 ? RUN_A : RUN_B, { hips: { p: [0, 0.06, 0] } }) });
    keys.push({ t: t + (T.run - T.cheer - 0.2) / n / 2, pose: pose(i % 2 ? RUN_A : RUN_B, { hips: { p: [0, -0.01, 0] } }) });
  }
  keys.push({ t: T.duration - 0.2, pose: CLIMB_B });
  return keys;
}

export const toboggan: ClipDef = {
  name: 'toboggan',
  duration: TOBOGGAN_T.duration,
  loop: true,
  keys: tobogganKeys(),
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: TOBOGGAN_T.sit, eyes: 'happy', mouth: 'open' },
    { t: TOBOGGAN_T.up, eyes: 'happy', mouth: 'open' },
    { t: TOBOGGAN_T.cheer, eyes: 'open', mouth: 'smile' },
  ],
  events: [
    { t: TOBOGGAN_T.sit + 0.1, name: 'joie' },
    { t: TOBOGGAN_T.slide, name: 'oreilles' },
    { t: TOBOGGAN_T.up + 0.2, name: 'joie' },
  ],
  layers: { look: false },
  exitAt: [0],
};

// ───────────────────────────── Cantine (assis à table) ─────────────────────────────

/** Mange à la cuillère : le clip réglé de la cuisine (repas.ts). */
export const cantine_mange: ClipDef = eatSpoon;

const TABLE_REST: Pose = {
  armL: { r: [-0.55, 0, -0.1] },
  forearmL: { r: [-0.5, 0, 0] },
  armR: { r: [-0.2, 0.6, -0.1] },
  forearmR: { r: [0.1, 0.6, 0] },
};

/** Bavarde avec son voisin de droite (la souris) : se tourne, parle avec la patte (4 s). */
const CHAT: Pose = pose(TABLE_REST, {
  chest: { r: [0, -0.22, 0] },
  head: { r: [-0.04, -0.1, -0.08] },
  armR: { r: [-0.75, 0.35, -0.45] },
  forearmR: { r: [-0.95, 0.4, 0] },
});
export const cantine_bavarde: ClipDef = {
  name: 'cantine_bavarde',
  duration: 4,
  loop: false,
  base: POSES.sitTable,
  keys: [
    { t: 0, pose: TABLE_REST },
    { t: 0.45, pose: CHAT, ease: 'outBack' },
    { t: 3.4, pose: pose(CHAT, { head: { r: [0, 0, 0.06] } }) },
    { t: 4, pose: TABLE_REST },
  ],
  osc: [
    { joint: 'armR', ch: 'r', axis: 2, amp: 0.14, freq: 1.6, from: 0.5, to: 3.3, fade: 0.2 },
    { joint: 'head', ch: 'r', axis: 0, amp: 0.04, freq: 1.2, from: 0.5, to: 3.3, fade: 0.2 },
  ],
  faceKeys: [{ t: 0, eyes: 'open', mouth: 'smile' }, ...talk(0.5, 3.2, 0.2), { t: 3.3, eyes: 'happy', mouth: 'smile' }],
  exitAt: [4],
  props: SPOON,
};

/** La souris écoute le lapin (à sa gauche, côté +x) en hochant la tête (4 s). */
export const cantine_ecoute: ClipDef = {
  name: 'cantine_ecoute',
  duration: 4,
  loop: false,
  base: POSES.sitTable,
  keys: [
    { t: 0, pose: TABLE_REST },
    { t: 0.5, pose: pose(TABLE_REST, { chest: { r: [0, 0.2, 0] }, head: { r: [0.02, 0.12, 0.1] } }) },
    { t: 3.4, pose: pose(TABLE_REST, { chest: { r: [0, 0.2, 0] }, head: { r: [0.02, 0.12, 0.06] } }) },
    { t: 4, pose: TABLE_REST },
  ],
  osc: [{ joint: 'head', ch: 'r', axis: 0, amp: 0.06, freq: 1.3, from: 1.2, to: 3.2, fade: 0.2 }],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 1.6, eyes: 'happy' },
    { t: 2.6, eyes: 'open', mouth: 'o' },
    { t: 3.2, mouth: 'smile' },
  ],
  exitAt: [4],
  props: SPOON,
};
/** Le même, tourné vers la droite (côté −x). */
export const cantine_ecouteD: ClipDef = mirrorClip(cantine_ecoute, 'cantine_ecouteD');

/** Le renard raconte une histoire drôle, bras grands ouverts (4 s). */
const TELL: Pose = pose(TABLE_REST, {
  chest: { r: [-0.06, -0.15, 0] },
  head: { r: [-0.08, -0.12, -0.08] },
  armL: { r: [-0.6, 0, 1.0] },
  forearmL: { r: [-0.3, 0, 0.3] },
  armR: { r: [-0.6, 0.2, -1.0] },
  forearmR: { r: [-0.3, 0, -0.3] },
});
export const cantine_raconte: ClipDef = {
  name: 'cantine_raconte',
  duration: 4,
  loop: false,
  base: POSES.sitTable,
  keys: [
    { t: 0, pose: TABLE_REST },
    { t: 0.4, pose: TELL, ease: 'outBack' },
    { t: 1.6, pose: pose(TELL, { armL: { r: [0, 0, 0.3] }, armR: { r: [0, 0, -0.3] }, chest: { r: [-0.05, 0, 0] } }) },
    { t: 2.6, pose: TELL },
    { t: 3.4, pose: pose(TELL, { head: { r: [-0.06, 0, 0.1] } }) },
    { t: 4, pose: TABLE_REST },
  ],
  osc: [{ joint: 'hips', ch: 'p', axis: 1, amp: 0.006, freq: 2.4, from: 0.4, to: 3.4, fade: 0.2 }],
  faceKeys: [{ t: 0, eyes: 'open', mouth: 'smile' }, ...talk(0.4, 3.3, 0.18), { t: 3.4, eyes: 'happy', mouth: 'open' }],
  exitAt: [4],
  props: SPOON,
};

/** Rit à table : tête en arrière, épaules qui sautent, cuillère en main (2,4 s). */
const TABLE_LAUGH: Pose = pose(TABLE_REST, {
  chest: { r: [-0.12, 0, 0] },
  head: { r: [-0.22, 0, 0.12] },
  armL: { r: [0.1, 0, -0.1] },
  forearmL: { r: [-0.6, 0, 0] },
});
export const cantine_rit: ClipDef = {
  name: 'cantine_rit',
  duration: 2.4,
  loop: false,
  base: POSES.sitTable,
  keys: [
    { t: 0, pose: TABLE_REST },
    { t: 0.25, pose: TABLE_LAUGH, ease: 'outBack' },
    { t: 1.9, pose: pose(TABLE_LAUGH, { head: { r: [0.06, 0, -0.2] } }) },
    { t: 2.4, pose: TABLE_REST },
  ],
  osc: [
    { joint: 'chest', ch: 'r', axis: 0, amp: 0.07, freq: 5, from: 0.2, to: 1.9, fade: 0.1 },
    { joint: 'hips', ch: 'p', axis: 1, amp: 0.008, freq: 5, from: 0.2, to: 1.9, fade: 0.1 },
    { joint: 'legL', ch: 'r', axis: 0, amp: 0.2, freq: 2.5, from: 0.2, to: 1.9, fade: 0.1 },
    { joint: 'legR', ch: 'r', axis: 0, amp: 0.2, freq: 2.5, phase: Math.PI, from: 0.2, to: 1.9, fade: 0.1 },
  ],
  faceKeys: [
    { t: 0, eyes: 'happy', mouth: 'open' },
    { t: 2.0, eyes: 'open', mouth: 'smile' },
  ],
  events: [
    { t: 0.1, name: 'joie' },
    { t: 0.9, name: 'oreilles' },
  ],
  exitAt: [2.4],
  props: SPOON,
};

// ───────────────────────────── Église (assis sur le banc) ─────────────────────────────

/** Pattes jointes sur les genoux. */
const LAP: Pose = {
  armL: { r: [-0.25, 0, -0.38] },
  armR: { r: [-0.25, 0, 0.38] },
  forearmL: { r: [-0.55, 0, 0] },
  forearmR: { r: [-0.55, 0, 0] },
};

/** Écoute calmement (le regard vers l'autel est donné par la mise en scène), boucle 8 s. */
export const eglise_ecoute: ClipDef = {
  name: 'eglise_ecoute',
  duration: 8,
  loop: true,
  base: POSES.sit,
  keys: [
    { t: 0, pose: pose(LAP, { head: { r: [-0.04, 0, 0.05] } }) },
    { t: 4, pose: pose(LAP, { head: { r: [-0.02, 0, -0.04] }, chest: { r: [0.02, 0, 0] } }) },
  ],
  osc: [
    { joint: 'legL', ch: 'r', axis: 0, amp: 0.05, freq: 0.35 },
    { joint: 'legR', ch: 'r', axis: 0, amp: 0.05, freq: 0.35, phase: Math.PI },
  ],
  faceKeys: [{ t: 0, eyes: 'open', mouth: 'smile' }],
  layers: { breath: 'sleep' },
  exitAt: [0, 4],
};

/** Chante : bouche en « o », doux balancement de gauche à droite (boucle 4 s). */
export const eglise_chante: ClipDef = {
  name: 'eglise_chante',
  duration: 4,
  loop: true,
  base: POSES.sit,
  keys: [
    { t: 0, pose: pose(LAP, { head: { r: [-0.1, 0, 0] }, chest: { r: [-0.03, 0, 0] } }) },
    { t: 2, pose: pose(LAP, { head: { r: [-0.12, 0, 0] }, chest: { r: [-0.03, 0, 0] } }) },
  ],
  osc: [
    { joint: 'chest', ch: 'r', axis: 2, amp: 0.07, freq: 0.5 },
    { joint: 'head', ch: 'r', axis: 2, amp: 0.08, freq: 0.5, phase: 0.6 },
    { joint: 'hips', ch: 'r', axis: 2, amp: 0.025, freq: 0.5 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'o' },
    { t: 0.5, mouth: 'open' },
    { t: 1.0, eyes: 'happy', mouth: 'o' },
    { t: 1.75, mouth: 'open' },
    { t: 2.0, eyes: 'open', mouth: 'o' },
    { t: 2.5, mouth: 'open' },
    { t: 3.0, mouth: 'o' },
    { t: 3.5, eyes: 'happy', mouth: 'open' },
  ],
  exitAt: [0, 2],
};

/**
 * Tend la patte gauche vers Maman (à sa gauche, côté +x) : main dans la main, la regarde (9 s).
 * Angles réglés numériquement : les pattes du lapin et de Maman (banc, écart 1,0) se rejoignent.
 */
const HOLD_L: Pose = {
  ...LAP,
  chest: { r: [0, 0.08, -0.05] },
  head: { r: [-0.1, 0.12, -0.08] },
  armL: { r: [-0.12, 0.58, 0.25] },
  forearmL: { r: [-0.21, 0, 0] },
};
export const eglise_main: ClipDef = {
  name: 'eglise_main',
  duration: 9,
  loop: false,
  base: POSES.sit,
  keys: [
    { t: 0, pose: LAP },
    { t: 0.9, pose: HOLD_L },
    { t: 8.2, pose: pose(HOLD_L, { head: { r: [0.05, -0.05, 0.02] } }) },
    { t: 9, pose: LAP },
  ],
  osc: [
    { joint: 'legL', ch: 'r', axis: 0, amp: 0.1, freq: 0.6, from: 1, to: 8, fade: 0.5 },
    { joint: 'legR', ch: 'r', axis: 0, amp: 0.1, freq: 0.6, phase: Math.PI, from: 1, to: 8, fade: 0.5 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 1.2, eyes: 'happy' },
    { t: 3.4, eyes: 'open' },
    { t: 5.5, eyes: 'happy' },
  ],
  exitAt: [9],
};

/** Maman lui tend la patte droite (le lapin est à sa droite, côté −x), penchée vers lui. */
const MOM_HOLD: Pose = {
  ...LAP,
  hips: { p: [-0.06, 0, 0] },
  chest: { r: [0, -0.06, 0.25] },
  head: { r: [0.1, -0.2, 0.12] },
  armR: { r: [-0.25, -0.46, -0.53] },
  forearmR: { r: [0.3, 0, 0] },
};
export const eglise_mamanMain: ClipDef = {
  name: 'eglise_mamanMain',
  duration: 9,
  loop: false,
  base: POSES.sit,
  keys: [
    { t: 0, pose: LAP },
    { t: 0.9, pose: MOM_HOLD },
    { t: 8.2, pose: MOM_HOLD },
    { t: 9, pose: LAP },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 1.6, eyes: 'happy' },
    { t: 4.2, eyes: 'open' },
  ],
  exitAt: [9],
};

/** Se blottit contre Maman : penché vers elle, yeux fermés de bonheur (9 s). */
const SNUG: Pose = pose(LAP, {
  hips: { p: [0.07, 0, 0], r: [0, 0, -0.05] },
  chest: { r: [0.02, 0.1, -0.2] },
  head: { r: [0.02, 0.15, -0.25] },
  armL: { r: [-0.2, 0, 0.2] },
});
export const eglise_blotti: ClipDef = {
  name: 'eglise_blotti',
  duration: 9,
  loop: false,
  base: POSES.sit,
  keys: [
    { t: 0, pose: LAP },
    { t: 1.2, pose: SNUG },
    { t: 8.0, pose: pose(SNUG, { head: { r: [0, 0, 0.04] } }) },
    { t: 9, pose: LAP },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 1.3, eyes: 'happy' },
    { t: 7.8, eyes: 'open' },
  ],
  exitAt: [9],
};

/** Maman se penche vers lui et pose son bras autour de ses épaules. */
const MOM_HUG: Pose = pose(LAP, {
  hips: { p: [-0.04, 0, 0] },
  chest: { r: [0.02, -0.12, 0.14] },
  head: { r: [0.08, -0.18, 0.18] },
  armR: { r: [-0.3, 0, -1.25] },
  forearmR: { r: [-0.4, 0, -0.5] },
});
export const eglise_mamanBlotti: ClipDef = {
  name: 'eglise_mamanBlotti',
  duration: 9,
  loop: false,
  base: POSES.sit,
  keys: [
    { t: 0, pose: LAP },
    { t: 1.3, pose: MOM_HUG },
    { t: 7.9, pose: MOM_HUG },
    { t: 9, pose: LAP },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 1.5, eyes: 'happy' },
    { t: 7.6, eyes: 'open' },
  ],
  exitAt: [9],
};

// ───────────────────────────── Église : le lumignon ─────────────────────────────

/**
 * Allume un lumignon (9,5 s) : prend le long cierge fin, l'approche d'un lumignon déjà allumé (la mèche
 * prend), puis du lumignon neuf (qui s'allume, CIERGE_T.light → lit), recule, souffle le cierge, le repose
 * et joint les pattes sous le menton, émerveillé.
 */
export const CIERGE_T = { take: 0.5, catch: 1.9, light: 3.6, lit: 4.5, blow: 5.6, put: 6.4, duration: 9.5 } as const;

/** Longueur du cierge fin le long de l'avant-bras (mise en scène). */
export const TAPER_L = 0.34;
const TAPER_REST: Pose = { armR: { r: [-0.9, 0, 0.25] }, forearmR: { r: [-0.7, 0, 0] }, armL: { r: [-0.3, 0, -0.1] } };
/** Mèche du cierge sur un lumignon allumé (rang du fond, à sa gauche) : angles réglés numériquement. */
const TAPER_BACK: Pose = {
  chest: { r: [0, 0.4, 0] },
  head: { r: [0.15, 0.1, 0] },
  armR: { r: [-2.07, 0.4, 0.94] },
  forearmR: { r: [-0.17, 0, 0] },
  armL: { r: [-0.3, 0, -0.1] },
};
/** Mèche sur le lumignon neuf (rang de devant, droit devant lui). */
const TAPER_NEW: Pose = {
  chest: { r: [0, 0.05, 0] },
  head: { r: [0.22, 0.05, 0] },
  armR: { r: [-0.85, 1.26, -0.4] },
  forearmR: { r: [-1.03, 0, 0] },
  armL: { r: [-0.4, 0, -0.15] },
};
const WONDER: Pose = {
  chest: { r: [-0.04, 0, 0] },
  head: { r: [0.06, 0, 0.12] },
  armL: { r: [-1.15, 0, -0.55] },
  armR: { r: [-1.15, 0, 0.55] },
  forearmL: { r: [-1.55, 0, 0] },
  forearmR: { r: [-1.55, 0, 0] },
  earL1: { r: [0.12, 0, 0] },
  earR1: { r: [0.12, 0, 0] },
};

/** Émerveillé, tourné vers nous (hanches −0,95 : de ¾ face caméra, la flamme à sa gauche), tête vers elle. */
const WONDER_TURNED: Pose = pose(WONDER, { hips: { r: [0, -0.95, 0] }, head: { r: [-0.04, 0.15, 0.14] } });

export const cierge_allume: ClipDef = {
  name: 'cierge_allume',
  duration: CIERGE_T.duration,
  loop: false,
  keys: [
    { t: 0, pose: {} },
    { t: CIERGE_T.take, pose: TAPER_REST },
    { t: 1.4, pose: TAPER_BACK },
    { t: 2.3, pose: TAPER_BACK },
    { t: 3.0, pose: TAPER_NEW },
    { t: CIERGE_T.lit + 0.3, pose: TAPER_NEW },
    { t: 5.3, pose: pose(TAPER_REST, { head: { r: [-0.05, 0, 0] } }) },
    { t: CIERGE_T.blow + 0.4, pose: pose(TAPER_REST, { head: { r: [-0.05, 0, 0] } }) },
    { t: CIERGE_T.put + 0.2, pose: {} },
    { t: 7.3, pose: WONDER, ease: 'outBack' },
    // Puis il se tourne vers nous, la flamme à côté de lui (cierge_admire reprend cette pose).
    { t: 8.6, pose: WONDER_TURNED, ease: 'inOutCubic' },
    { t: CIERGE_T.duration, pose: WONDER_TURNED },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 1.2, eyes: 'open', mouth: 'o' },
    { t: CIERGE_T.catch, eyes: 'wide', mouth: 'o' },
    { t: 2.6, eyes: 'open', mouth: 'neutral' },
    { t: CIERGE_T.light, eyes: 'wide', mouth: 'o' },
    { t: CIERGE_T.lit, eyes: 'happy', mouth: 'open' },
    { t: 5.2, eyes: 'open', mouth: 'smile' },
    { t: CIERGE_T.blow, eyes: 'open', mouth: 'o' },
    { t: CIERGE_T.blow + 0.5, mouth: 'smile' },
    { t: 7.2, eyes: 'wide', mouth: 'o' },
    { t: 8.4, eyes: 'happy', mouth: 'smile' },
  ],
  events: [
    { t: CIERGE_T.lit, name: 'joie' },
    { t: 7.3, name: 'oreilles' },
  ],
  exitAt: [CIERGE_T.duration],
};

/**
 * Émerveillé devant sa flamme : il s'est tourné vers nous (hanches), la flamme à sa gauche ; pattes jointes
 * sous le menton, la tête penchée vers la flamme, yeux grands ouverts (boucle 8 s). Vers 4,6 s il lève le nez
 * vers Maman, debout juste derrière lui, et sourit (ADMIRE_MAMAN).
 */
export const cierge_admire: ClipDef = {
  name: 'cierge_admire',
  duration: 8,
  loop: true,
  keys: [
    { t: 0, pose: WONDER_TURNED },
    { t: 2.0, pose: pose(WONDER_TURNED, { head: { r: [-0.04, 0.18, 0.24] } }) },
    { t: 3.6, pose: pose(WONDER_TURNED, { head: { r: [-0.06, 0.12, 0.06] } }) },
    { t: 4.6, pose: pose(WONDER_TURNED, { head: { r: [-0.22, -0.25, -0.1] }, chest: { r: [-0.08, -0.1, 0] } }) },
    { t: 6.6, pose: pose(WONDER_TURNED, { head: { r: [-0.22, -0.25, -0.1] }, chest: { r: [-0.08, -0.1, 0] } }) },
  ],
  osc: [{ joint: 'hips', ch: 'r', axis: 2, amp: 0.02, freq: 0.5 }],
  faceKeys: [
    { t: 0, eyes: 'wide', mouth: 'o' },
    { t: 1.6, eyes: 'happy', mouth: 'smile' },
    { t: 3.0, eyes: 'wide', mouth: 'smile' },
    { t: 5.0, eyes: 'happy', mouth: 'smile' },
    { t: 6.8, eyes: 'open', mouth: 'smile' },
  ],
  exitAt: [0],
};
/** Instant de cierge_admire où il lève les yeux vers Maman (la mise en scène tourne son regard). */
export const ADMIRE_MAMAN = { from: 4.6, to: 6.9 } as const;

/** Maman, debout derrière lui, patte sur le cœur, le regarde avec tendresse (boucle 6 s). */
export const maman_cierge: ClipDef = {
  name: 'maman_cierge',
  duration: 6,
  loop: true,
  keys: [
    { t: 0, pose: { chest: { r: [0.04, 0, 0] }, head: { r: [0.12, 0, 0.12] }, armL: { r: [-1.0, 0, -0.55] }, forearmL: { r: [-1.35, 0, 0] }, armR: { r: [-0.2, 0, 0.1] } } },
    { t: 3, pose: { chest: { r: [0.06, 0, 0] }, head: { r: [0.16, 0, 0.04] }, armL: { r: [-1.0, 0, -0.55] }, forearmL: { r: [-1.35, 0, 0] }, armR: { r: [-0.2, 0, 0.1] } } },
  ],
  osc: [{ joint: 'head', ch: 'r', axis: 0, amp: 0.04, freq: 0.7, from: 3.2, to: 5.4, fade: 0.3 }],
  faceKeys: [
    { t: 0, eyes: 'happy', mouth: 'smile' },
    { t: 2.0, eyes: 'open' },
    { t: 4.2, eyes: 'happy' },
  ],
  layers: { breath: 'sleep' },
  exitAt: [0, 3],
};

// ───────────────────────────── Catalogue ─────────────────────────────

export const CLIPS_DEHORS: Record<string, ClipDef> = {
  eco_coucou,
  eco_coucouG,
  eco_sautille,
  eco_bretelles,
  eco_applaudit,
  maitresse_accueil,
  maitresse_coucou,
  classe_ecoute,
  classe_leve_main,
  classe_ecrit,
  classe_montre,
  classe_regarde,
  classe_rit,
  maitresse_montre,
  maitresse_interroge,
  ballon_droite,
  ballon_gauche,
  ballon_copain,
  ballon_victoire,
  marelle,
  toboggan,
  cantine_bavarde,
  cantine_ecoute,
  cantine_ecouteD,
  cantine_raconte,
  cantine_rit,
  eglise_ecoute,
  eglise_chante,
  eglise_main,
  eglise_mamanMain,
  eglise_blotti,
  eglise_mamanBlotti,
  cierge_allume,
  cierge_admire,
  maman_cierge,
};
