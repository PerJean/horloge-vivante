import { POSES, pose } from '../poses';
import type { ClipDef, Oscillator, Pose, PoseKey } from '../types';

/**
 * Se brosser les dents, debout sur le marchepied (ancre `sdb.lavabo`, posture `stool`), brosse dans
 * la main droite. Quatre zones : devant, gauche, droite, en bas. Bouche « teeth » (incisives visibles).
 *
 * Événements : `zone1`…`zone4` (début de chaque zone), `mousse` (la mousse grossit, à chaque zone),
 * `joie` (la queue frétille, les oreilles battent la mesure).
 * Sortie propre : début du cycle et mi-cycle.
 *
 * `makeBrushTeeth(zone)` fabrique une variante : `zone` = durée d'une zone (4 s pour la démo,
 * 30 s pour le brossage « en temps réel » de 2 minutes avec le sablier).
 */

/** Patte gauche le long du corps, un peu en avant. */
const leftArm: Pose = { armL: { r: [-0.25, 0, -0.05] }, forearmL: { r: [-0.5, 0, 0] } };

// Angles réglés numériquement : la tête de la brosse sur les dents, la patte devant le visage.
const ZONES: Pose[] = [
  // Devant : brosse à l'horizontale.
  pose(leftArm, { armR: { r: [-1.59, 0.97, 0.16], p: [0.02, 0.03, 0.06] }, forearmR: { r: [-0.17, -0.04, 0] }, head: { r: [0.02, 0, 0] } }),
  // Gauche (côté +x du lapin) : la tête tourne un peu vers sa droite.
  pose(leftArm, { armR: { r: [-1.47, 0.49, 0.44], p: [0.05, 0.02, 0.07] }, forearmR: { r: [-0.37, 0.11, 0] }, head: { r: [0.02, -0.16, -0.05] }, neck: { r: [0, -0.05, 0] } }),
  // Droite : la tête tourne vers sa gauche.
  pose(leftArm, { armR: { r: [-0.77, 1.21, -0.86], p: [-0.02, 0.04, 0.05] }, forearmR: { r: [-0.45, -0.23, 0] }, head: { r: [0.02, 0.16, 0.05] }, neck: { r: [0, 0.05, 0] } }),
  // En bas : menton relevé.
  pose(leftArm, { armR: { r: [-1.35, 0.75, 0.01], p: [0.03, 0.02, 0.07] }, forearmR: { r: [-0.44, 0.18, 0] }, head: { r: [-0.1, 0, 0] } }),
];

export function makeBrushTeeth(zone = 4, name = 'brushTeeth'): ClipDef {
  const Z = zone;
  const D = 4 * Z;
  const tr = Math.min(0.45, Z * 0.15);
  const keys: PoseKey[] = [];
  const osc: Oscillator[] = [];
  ZONES.forEach((zp, i) => {
    const t0 = i * Z;
    keys.push({ t: t0 + (i === 0 ? 0 : tr), pose: zp });
    keys.push({ t: t0 + Z - (i === 3 ? tr : 0.001), pose: zp });
    // Va-et-vient de la brosse (±0,03 u à 4,5 Hz) : horizontal devant / en bas, vertical sur les côtés.
    const vertical = i === 1 || i === 2;
    osc.push({ joint: 'forearmR', ch: 'p', axis: vertical ? 1 : 0, amp: 0.03, freq: 4.5, from: t0 + tr, to: t0 + Z - 0.05, fade: 0.15 });
    // La tête compense légèrement, en opposition.
    osc.push({ joint: 'head', ch: 'r', axis: vertical ? 0 : 1, amp: -0.025, freq: 4.5, from: t0 + tr, to: t0 + Z - 0.05, fade: 0.15 });
  });
  // Les oreilles battent la mesure ; le corps se dandine.
  osc.push({ joint: 'chest', ch: 'r', axis: 2, amp: 0.03, freq: 1.1 });
  osc.push({ joint: 'earR2', ch: 'r', axis: 0, amp: 0.12, freq: 1.1, phase: 0.6 });
  return {
    name,
    duration: D,
    loop: true,
    base: POSES.stool,
    keys,
    osc,
    faceKeys: [
      { t: 0, eyes: 'open', mouth: 'teeth' },
      { t: Z * 0.5, eyes: 'happy' },
      { t: Z * 0.5 + 0.9, eyes: 'open' },
      { t: Z * 2.5, eyes: 'happy' },
      { t: Z * 2.5 + 0.9, eyes: 'open' },
    ],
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
    ],
    exitAt: [0, 2 * Z],
    props: [{ name: 'brosse', socket: 'handR', rot: [1.64, -0.16, -0.61] }],
  };
}

/** Brossage de démonstration : 4 zones de 4 s (cycle de 16 s). */
export const brushTeeth = makeBrushTeeth(4);

/** Brossage « en temps réel » : 4 zones de 30 s = 2 minutes, au rythme du sablier. */
export const brushTeeth2min = makeBrushTeeth(30, 'brushTeeth2min');
