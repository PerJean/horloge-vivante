import { POSES, pose } from '../poses';
import type { ClipDef, DriveContext } from '../types';

/**
 * Clips génériques, réutilisables par toutes les activités.
 * Durées en secondes ; les poses sont des décalages par rapport au repos (voir anim/poses.ts).
 */

/** Debout, au repos : petit transfert de poids, tête qui penche. */
export const idle_stand: ClipDef = {
  name: 'idle_stand',
  duration: 6,
  loop: true,
  keys: [
    { t: 0, pose: {} },
    {
      t: 1.6,
      pose: {
        hips: { p: [0.006, 0, 0], r: [0, 0, -0.015] },
        chest: { r: [0, 0.04, 0.02] },
        head: { r: [0.03, 0.08, 0.06] },
        armL: { r: [0, 0, 0.05] },
      },
    },
    { t: 3.2, pose: { head: { r: [-0.02, -0.03, -0.02] } } },
    {
      t: 4.6,
      pose: {
        hips: { p: [-0.006, 0, 0], r: [0, 0, 0.015] },
        chest: { r: [0, -0.04, -0.02] },
        head: { r: [0.02, -0.08, -0.05] },
        armR: { r: [0, 0, -0.05] },
      },
    },
  ],
  exitAt: [0, 3.2],
};

/** Assis sur une chaise : les pieds se balancent (ne touchent pas le sol). */
export const idle_sit: ClipDef = {
  name: 'idle_sit',
  duration: 6,
  loop: true,
  base: POSES.sit,
  keys: [
    { t: 0, pose: {} },
    { t: 2, pose: { head: { r: [0.04, 0.1, 0.07] }, chest: { r: [0, 0.03, 0] } } },
    { t: 4, pose: { head: { r: [0.02, -0.08, -0.05] }, chest: { r: [0, -0.03, 0] } } },
  ],
  osc: [
    { joint: 'legL', ch: 'r', axis: 0, amp: 0.14, freq: 0.75 },
    { joint: 'legR', ch: 'r', axis: 0, amp: 0.14, freq: 0.75, phase: Math.PI },
  ],
  exitAt: [0, 4],
};

/** Assis par terre : orteils qui gigotent, regard qui flâne. */
export const idle_sitFloor: ClipDef = {
  name: 'idle_sitFloor',
  duration: 6,
  loop: true,
  base: POSES.sitFloor,
  keys: [
    { t: 0, pose: {} },
    { t: 2.2, pose: { head: { r: [0.06, 0.12, 0.08] }, chest: { r: [0, 0.04, 0.02] } } },
    { t: 4.2, pose: { head: { r: [0, -0.1, -0.05] }, chest: { r: [0, -0.03, -0.02] } } },
  ],
  osc: [
    { joint: 'footL', ch: 'r', axis: 0, amp: 0.12, freq: 1.1 },
    { joint: 'footR', ch: 'r', axis: 0, amp: 0.12, freq: 1.1, phase: 1.4 },
  ],
  exitAt: [0, 4.2],
};

/** Dort sur le dos (ancre lieBack) : respiration lente, yeux fermés, petit mouvement de tête. */
export const sleep: ClipDef = {
  name: 'sleep',
  duration: 8.4,
  loop: true,
  base: POSES.lieBack,
  keys: [
    { t: 0, pose: {} },
    { t: 4.2, pose: { head: { r: [0.02, 0.03, 0.02] }, armL: { r: [0.04, 0, 0] } } },
  ],
  faceKeys: [{ t: 0, eyes: 'closed', mouth: 'smile' }],
  layers: { breath: 'sleep', blink: false, look: false, sway: false, ears: 0.25, nose: false },
  exitAt: [0, 4.2],
};

/** Coucou de la patte droite (1,2 s), synchronisé avec l'annonce. */
export const wave: ClipDef = {
  name: 'wave',
  duration: 1.2,
  loop: false,
  keys: [
    { t: 0, pose: {} },
    { t: 0.22, pose: POSES.wave, ease: 'outBack' },
    { t: 0.98, pose: POSES.wave },
    { t: 1.2, pose: {} },
  ],
  osc: [
    { joint: 'forearmR', ch: 'r', axis: 2, amp: 0.38, freq: 2.6, from: 0.22, to: 0.98, fade: 0.08 },
    { joint: 'head', ch: 'r', axis: 2, amp: 0.04, freq: 1.3, from: 0.22, to: 0.98, fade: 0.1 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 0.2, eyes: 'happy', mouth: 'open' },
    { t: 1.05, eyes: 'open', mouth: 'smile' },
  ],
  events: [{ t: 0.25, name: 'joie' }],
  exitAt: [1.2],
};

/** Rit (réaction au toucher) : sautille sur place, oreilles qui ballottent, yeux ∩. */
export const laugh: ClipDef = {
  name: 'laugh',
  duration: 1.6,
  loop: false,
  keys: [
    { t: 0, pose: {} },
    { t: 0.18, pose: pose(POSES.happy, { head: { r: [-0.1, 0, 0.1] } }), ease: 'outBack' },
    { t: 1.25, pose: pose(POSES.happy, { head: { r: [-0.04, 0, -0.1] } }) },
    { t: 1.6, pose: {} },
  ],
  osc: [
    { joint: 'hips', ch: 'p', axis: 1, amp: 0.014, freq: 5, from: 0.15, to: 1.3, fade: 0.1 },
    { joint: 'chest', ch: 'r', axis: 0, amp: 0.06, freq: 5, from: 0.15, to: 1.3, fade: 0.1 },
    { joint: 'armL', ch: 'r', axis: 2, amp: 0.12, freq: 5, from: 0.15, to: 1.3, fade: 0.1 },
    { joint: 'armR', ch: 'r', axis: 2, amp: -0.12, freq: 5, from: 0.15, to: 1.3, fade: 0.1 },
  ],
  faceKeys: [
    { t: 0, eyes: 'happy', mouth: 'open' },
    { t: 1.35, eyes: 'open', mouth: 'smile' },
  ],
  events: [
    { t: 0.05, name: 'oreilles' },
    { t: 0.1, name: 'joie' },
    { t: 0.7, name: 'oreilles' },
  ],
  exitAt: [1.6],
};

/** Grand bâillement. */
export const yawn: ClipDef = {
  name: 'yawn',
  duration: 2.6,
  loop: false,
  keys: [
    { t: 0, pose: {} },
    { t: 0.8, pose: POSES.yawn, ease: 'inOutSine' },
    { t: 1.8, pose: pose(POSES.yawn, { head: { r: [-0.05, 0, -0.06] } }) },
    { t: 2.6, pose: {} },
  ],
  faceKeys: [
    { t: 0, eyes: 'half', mouth: 'o' },
    { t: 0.55, eyes: 'closed', mouth: 'yawn' },
    { t: 1.95, eyes: 'half', mouth: 'o' },
    { t: 2.35, eyes: 'open', mouth: 'smile' },
  ],
  events: [{ t: 1.9, name: 'oreilles' }],
  exitAt: [2.6],
};

/** Grand étirement (réveil). */
export const stretch: ClipDef = {
  name: 'stretch',
  duration: 2.8,
  loop: false,
  keys: [
    { t: 0, pose: {} },
    { t: 0.35, pose: { hips: { p: [0, -0.02, 0] }, armL: { r: [-0.4, 0, 0.3] }, armR: { r: [-0.4, 0, -0.3] } } },
    { t: 1.1, pose: POSES.stretch, ease: 'outBack' },
    { t: 1.9, pose: pose(POSES.stretch, { chest: { r: [-0.04, 0, 0] }, body: { s: [0.99, 1.02, 0.99] } }) },
    { t: 2.8, pose: {} },
  ],
  osc: [{ joint: 'chest', ch: 'r', axis: 2, amp: 0.05, freq: 1.4, from: 1.1, to: 1.9, fade: 0.2 }],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 0.5, eyes: 'happy', mouth: 'open' },
    { t: 2.1, eyes: 'open', mouth: 'smile' },
  ],
  exitAt: [2.8],
};

/** Regarde à gauche, à droite, puis la caméra. */
export const look_around: ClipDef = {
  name: 'look_around',
  duration: 7,
  loop: true,
  keys: [
    { t: 0, pose: {} },
    { t: 0.8, pose: { neck: { r: [0, 0.15, 0] }, head: { r: [-0.08, 0.45, 0.06] }, chest: { r: [0, 0.08, 0] } } },
    { t: 2.4, pose: { neck: { r: [0, 0.15, 0] }, head: { r: [-0.1, 0.5, 0.1] }, chest: { r: [0, 0.08, 0] } } },
    { t: 3.3, pose: { neck: { r: [0, -0.15, 0] }, head: { r: [0.05, -0.45, -0.06] }, chest: { r: [0, -0.08, 0] } } },
    { t: 4.9, pose: { neck: { r: [0, -0.15, 0] }, head: { r: [0.02, -0.5, -0.1] }, chest: { r: [0, -0.08, 0] } } },
    { t: 5.8, pose: { head: { r: [0, 0, 0.08] } } },
  ],
  faceKeys: [
    { t: 0, eyes: 'open' },
    { t: 3.0, eyes: 'wide' },
    { t: 3.5, eyes: 'open' },
  ],
  exitAt: [0],
};

/** Cycle de bond sur place (0,42 s) : accroupi, envol, réception. */
export const hop: ClipDef = {
  name: 'hop',
  duration: 0.42,
  loop: true,
  keys: [
    { t: 0, pose: { hips: { s: [1.06, 0.9, 1.06], p: [0, -0.03, 0] }, chest: { r: [0.14, 0, 0] }, armL: { r: [0.2, 0, 0] }, armR: { r: [0.2, 0, 0] } } },
    {
      t: 0.06,
      pose: { hips: { s: [0.97, 1.07, 0.97], p: [0, 0.03, 0] }, legL: { r: [0.35, 0, 0] }, legR: { r: [0.35, 0, 0] }, footL: { r: [0.5, 0, 0] }, footR: { r: [0.5, 0, 0] }, armL: { r: [0.45, 0, 0.2] }, armR: { r: [0.45, 0, -0.2] }, tail: { r: [0.3, 0, 0] } },
      ease: 'outQuad',
    },
    {
      t: 0.2,
      pose: { hips: { s: [0.98, 1.05, 0.98], p: [0, 0.12, 0] }, head: { r: [-0.06, 0, 0] }, legL: { r: [-0.1, 0, 0] }, legR: { r: [-0.1, 0, 0] }, footL: { r: [0.55, 0, 0] }, footR: { r: [0.55, 0, 0] }, armL: { r: [0.5, 0, 0.3] }, armR: { r: [0.5, 0, -0.3] }, tail: { r: [0.35, 0, 0] } },
      ease: 'outQuad',
    },
    {
      t: 0.34,
      pose: { hips: { p: [0, 0.02, 0] }, legL: { r: [-0.3, 0, 0] }, legR: { r: [-0.3, 0, 0] }, armL: { r: [0.2, 0, 0.15] }, armR: { r: [0.2, 0, -0.15] } },
      ease: 'inQuad',
    },
    { t: 0.42, pose: { hips: { s: [1.06, 0.9, 1.06], p: [0, -0.03, 0] }, chest: { r: [0.14, 0, 0] }, armL: { r: [0.2, 0, 0] }, armR: { r: [0.2, 0, 0] } } },
  ],
  layers: { sway: false, look: false },
  exitAt: [0],
};

/**
 * Somnolent, assis dans le lit (histoire) : EXEMPLE de clip piloté par la progression du créneau.
 * Les paupières tombent (1 → 0,4), la tête dodeline de plus en plus, les pointes d'oreilles tombent.
 */
export const drowsy_sitBed: ClipDef = {
  name: 'drowsy_sitBed',
  duration: 8,
  loop: true,
  base: POSES.sitBed,
  keys: [
    { t: 0, pose: {} },
    { t: 4, pose: { head: { r: [0.05, 0.06, 0.06] } } },
  ],
  layers: { breath: 'awake', sway: false },
  exitAt: [0, 4],
  drive(ctx: DriveContext) {
    const p = ctx.progress;
    ctx.eyeOpenness = 1 - 0.6 * p;
    const nod = 0.18 * p * Math.max(0, Math.sin((ctx.t / ctx.duration) * Math.PI * 2));
    ctx.pose.addR('head', 0.1 * p + nod, 0, 0);
    ctx.pose.addR('earL2', 0.25 * p, 0, 0);
    ctx.pose.addR('earR2', 0.6 * p, 0, 0);
    if (p > 0.6) ctx.pose.setFace('half', null);
  },
};
