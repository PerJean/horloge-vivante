import * as THREE from 'three';
import { MeshBuilder } from '../../MeshBuilder';
import { Xf, planks, starShape } from '../build';
import { C } from '../palette';
import { roofY } from '../structure';
import type { RoomCtx } from './common';

const Y = 5.6;

/**
 * GRENIER décoratif (sol y 5,6, sous le toit) : malle au trésor, cheval à bascule, cartons, guirlande de fanions,
 * petite lucarne ronde (oculus, percée dans le pignon). Personne n'y va : il donne de la vie au toit.
 * Versé dans le maillage de la coque (`mb`) : aucun appel de dessin en plus.
 */
export function buildGrenier(ctx: RoomCtx, mb: MeshBuilder): void {
  // plancher (seulement là où le toit laisse de la place)
  planks(mb, -5.2, 5.2, -1.95, 2.0, Y + 0.03, '#C99A6C', '#D6A97A', 0.4);

  // ── Malle au trésor ──
  {
    const x = new Xf(mb, [-2.6, Y, -1.1], [0, 0.25, 0]);
    x.roundedBox(0.9, 0.5, 0.5, 0.04, '#B3704A', { pos: [0, 0.25, 0] });
    // couvercle bombé (demi-cylindre couché selon x)
    x.add(new THREE.CylinderGeometry(0.25, 0.25, 0.9, 14, 1, false, 0, Math.PI), '#C47F55', { pos: [0, 0.5, 0], rot: [0, 0, Math.PI / 2] });
    for (const sx of [-0.3, 0.3]) {
      x.box(0.07, 0.52, 0.52, C.moutarde, { pos: [sx, 0.26, 0] });
      x.torus(0.25, 0.035, C.moutarde, { pos: [sx, 0.5, 0], rot: [0, Math.PI / 2, 0] }, Math.PI, 4, 12);
    }
    x.box(0.12, 0.14, 0.04, C.poignee, { pos: [0, 0.45, 0.26] });
  }
  ctx.shadows.add(-2.6, Y + 0.04, -1.1, 0.6, 0.38, 0.2, 0.25);

  // ── Cheval à bascule ──
  {
    const x = new Xf(mb, [2.2, Y, -0.9], [0, -0.5, 0]);
    for (const sz of [-0.16, 0.16]) x.torus(0.8, 0.035, C.rouge, { pos: [0, 0.82, sz], rot: [0, 0, Math.PI + 0.75] }, 1.65, 4, 16);
    for (const sx of [-0.28, 0.28]) for (const sz of [-0.15, 0.15]) {
      x.cylinder(0.035, 0.035, 0.34, '#F3E9DA', { pos: [sx, 0.2, sz], rot: [0, 0, sx > 0 ? -0.2 : 0.2] }, 6);
    }
    x.capsule(0.15, 0.42, '#F3E9DA', { pos: [0, 0.43, 0], rot: [0, 0, Math.PI / 2] }, 4, 10);
    x.capsule(0.08, 0.2, '#F3E9DA', { pos: [0.34, 0.6, 0], rot: [0, 0, -0.6] }, 3, 8);
    x.roundedBox(0.28, 0.14, 0.16, 0.06, '#F3E9DA', { pos: [0.48, 0.74, 0], rot: [0, 0, -0.35] });
    x.cone(0.04, 0.1, '#F3E9DA', { pos: [0.42, 0.85, 0.05] }, 6);
    x.cone(0.04, 0.1, '#F3E9DA', { pos: [0.42, 0.85, -0.05] }, 6);
    for (let i = 0; i < 4; i++) x.sphere(0.05, C.moutarde, { pos: [0.28 - i * 0.05, 0.72 - i * 0.05, 0], scale: [0.7, 1, 0.5] }, 6, 4);
    x.cylinder(0.05, 0.02, 0.24, C.moutarde, { pos: [-0.3, 0.45, 0], rot: [0, 0, 1.0] }, 6);
    x.sphere(0.02, C.encre, { pos: [0.5, 0.78, 0.075] }, 6, 4);
    x.sphere(0.02, C.encre, { pos: [0.5, 0.78, -0.075] }, 6, 4);
    x.roundedBox(0.22, 0.05, 0.3, 0.02, C.sarcelle, { pos: [0.0, 0.58, 0] });
  }
  ctx.shadows.add(2.2, Y + 0.04, -0.9, 0.6, 0.3, 0.18, -0.5);

  // ── Cartons ──
  {
    const x = new Xf(mb, [-0.9, Y, -1.45]);
    x.box(0.6, 0.45, 0.5, '#D7B48A', { pos: [0, 0.225, 0] });
    x.box(0.6, 0.02, 0.1, '#C49C70', { pos: [0, 0.455, 0] });
    x.box(0.42, 0.34, 0.4, '#E1C29A', { pos: [0.05, 0.63, 0.02], rot: [0, 0.3, 0] });
    x.box(0.42, 0.02, 0.08, '#C49C70', { pos: [0.05, 0.81, 0.02], rot: [0, 0.3, 0] });
    x.box(0.45, 0.3, 0.4, '#D7B48A', { pos: [0.6, 0.15, 0.1], rot: [0, -0.2, 0] });
    x.cylinder(0.12, 0.12, 0.04, '#E86A5A', { pos: [0.6, 0.32, 0.1] }, 12);
  }

  // ── Guirlande de fanions sous le faîtage ──
  const cols = [C.rouge, C.moutarde, C.sarcelle, C.bleu, C.rose, C.violet];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const t = (i + 0.5) / 6;
      const x = side * (0.35 + t * 3.6);
      const y = roofY(x) - 0.55 - Math.sin(t * Math.PI) * 0.18;
      mb.cone(0.11, 0.2, cols[(i + (side > 0 ? 3 : 0)) % cols.length] ?? C.rouge, { pos: [x, y, 0.6], rot: [Math.PI, 0, 0], scale: [1, 1, 0.15] }, 3);
    }
  }
  mb.extrude(starShape(0.14, 0.06), 0.02, C.jaune, { pos: [0, roofY(0) - 0.75, -1.7] });
}
