import { POSES, pose } from '../poses';
import type { ClipDef, Pose } from '../types';

/** Gestes de la sortie en voiture : conduire, faire coucou du volant, dormir, montrer la pancarte. */

/** Assis au volant : les deux pattes devant, sur le volant. */
const volant: Pose = pose(POSES.sit, {
  armL: { r: [-0.72, 0, -0.1] },
  armR: { r: [-0.72, 0, 0.1] },
  forearmL: { r: [-0.25, 0, 0] },
  forearmR: { r: [-0.25, 0, 0] },
});

/** Il conduit : petits coups de volant, oreilles au vent, un regard vers nous. */
export const conduire: ClipDef = {
  name: 'conduire',
  duration: 6,
  loop: true,
  base: volant,
  keys: [
    { t: 0, pose: {} },
    { t: 1.5, pose: { chest: { r: [0, 0, 0.05] }, head: { r: [0, 0.1, 0.06] }, armL: { r: [0.14, 0, 0] }, armR: { r: [-0.14, 0, 0] } } },
    { t: 3, pose: { chest: { r: [0, 0, -0.05] }, head: { r: [0, 0.5, -0.04] }, armL: { r: [-0.14, 0, 0] }, armR: { r: [0.14, 0, 0] } } },
    { t: 4.4, pose: { head: { r: [-0.03, 0.5, 0.05] } } },
  ],
  osc: [
    { joint: 'earL1', ch: 'r', axis: 0, amp: 0.07, freq: 2.3 },
    { joint: 'earR1', ch: 'r', axis: 0, amp: 0.07, freq: 2.3, phase: 1 },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 3.2, eyes: 'happy', mouth: 'open' },
    { t: 4.8, eyes: 'open', mouth: 'smile' },
  ],
  exitAt: [0],
};

/** Coucou du volant, tourné vers nous. */
export const conduire_coucou: ClipDef = {
  name: 'conduire_coucou',
  duration: 2.4,
  loop: false,
  base: volant,
  keys: [
    { t: 0, pose: {} },
    { t: 0.35, pose: { head: { r: [0, 0.55, 0.06] }, armL: { r: [0.6, 0, 2.3] }, forearmL: { r: [-0.2, 0, 0] } }, ease: 'outBack' },
    { t: 1.95, pose: { head: { r: [0, 0.55, -0.04] }, armL: { r: [0.6, 0, 2.3] }, forearmL: { r: [-0.2, 0, 0] } } },
    { t: 2.4, pose: {} },
  ],
  osc: [{ joint: 'forearmL', ch: 'r', axis: 2, amp: 0.4, freq: 2.2, from: 0.35, to: 1.95, fade: 0.15 }],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 0.3, eyes: 'happy', mouth: 'open' },
    { t: 2.1, eyes: 'open', mouth: 'smile' },
  ],
  exitAt: [2.4],
};

/** La nuit, il dort sur son siège, la tête penchée. */
export const dormir_voiture: ClipDef = {
  name: 'dormir_voiture',
  duration: 8.4,
  loop: true,
  base: pose(POSES.sit, {
    head: { r: [0.16, 0.45, 0.24] },
    armL: { r: [0.1, 0, -0.1] },
    armR: { r: [0.1, 0, 0.1] },
    earL2: { r: [0.3, 0, 0] },
    earR1: { r: [-0.25, 0, 0] },
  }),
  keys: [
    { t: 0, pose: {} },
    { t: 4.2, pose: { head: { r: [0.05, 0, 0.03] }, chest: { r: [0.03, 0, 0] } } },
  ],
  faceKeys: [{ t: 0, eyes: 'closed', mouth: 'smile' }],
  layers: { breath: 'sleep', blink: false, look: false, sway: false, ears: 0.25, nose: false },
  exitAt: [0, 4.2],
};

/** Il montre la pancarte du bras droit (à notre gauche), la regarde, puis nous regarde. */
export const montrer_pancarte: ClipDef = {
  name: 'montrer_pancarte',
  duration: 4.2,
  loop: false,
  keys: [
    { t: 0, pose: {} },
    { t: 0.5, pose: { armR: { r: [-0.25, 0, -2.15] }, chest: { r: [0, -0.12, 0.04] }, head: { r: [-0.22, -0.55, 0.05] } }, ease: 'outBack' },
    { t: 1.9, pose: { armR: { r: [-0.25, 0, -2.25] }, chest: { r: [0, -0.12, 0.04] }, head: { r: [-0.25, -0.6, 0.08] } } },
    { t: 2.4, pose: { armR: { r: [-0.25, 0, -2.1] }, chest: { r: [0, -0.06, 0.04] }, head: { r: [0, 0.05, -0.08] } } },
    { t: 3.6, pose: { armR: { r: [-0.25, 0, -2.2] }, chest: { r: [0, -0.06, 0.04] }, head: { r: [0, 0.05, 0.06] } } },
    { t: 4.2, pose: {} },
  ],
  faceKeys: [
    { t: 0, eyes: 'open', mouth: 'smile' },
    { t: 0.5, eyes: 'wide', mouth: 'o' },
    { t: 2.3, eyes: 'happy', mouth: 'open' },
    { t: 3.8, eyes: 'open', mouth: 'smile' },
  ],
  exitAt: [4.2],
};

export const CLIPS_SORTIE: Record<string, ClipDef> = { conduire, conduire_coucou, dormir_voiture, montrer_pancarte };
