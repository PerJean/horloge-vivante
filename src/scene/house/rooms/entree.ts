import * as THREE from 'three';
import { MeshBuilder } from '../../MeshBuilder';
import { roomToon } from '../../materials';
import { Xf, heartShape, planks, wallFrame, LowBuilder } from '../build';
import { C } from '../palette';
import { DOOR_ENT_CUI, FRONT_DOOR, PARTITIONS } from '../structure';
import {
  type RoomCtx,
  type RoomResult,
  Z_BACK,
  paintBack,
  paintSide,
  plinthBack,
  plinthSide,
  wainscotBack,
} from './common';
import { pottedPlant } from './furniture';

/** ENTRÉE (x −5,95 → −3,65, sol y 0) : porte d'entrée, patère à cartable, banc à chaussures, coucou. */
export function buildEntree(ctx: RoomCtx): RoomResult {
  const mb = new LowBuilder();
  const x0 = -5.95;
  const x1 = PARTITIONS.entCui;
  const mat = roomToon('entree');

  // ── Sol, murs, plinthes ──
  planks(mb, x0, x1, Z_BACK, 2.0, 0, C.parquet1, C.parquet2);
  paintBack(mb, x0, x1, 0, 2.6, C.murEntree);
  paintSide(mb, x0, 1, 0, 2.6, C.murEntree, [FRONT_DOOR]);
  paintSide(mb, x1, -1, 0, 2.6, C.murEntree, [DOOR_ENT_CUI]);
  // rayures verticales douces du papier peint (au-dessus du lambris)
  for (let x = x0 + 0.18; x < x1 - 0.1; x += 0.28) {
    mb.box(0.07, 1.8, 0.004, '#DCEBD2', { pos: [x, 1.7, Z_BACK + 0.002] });
  }
  wainscotBack(mb, x0, x1, 0, 0.75, '#B9D6AC', C.tranche);
  plinthBack(mb, x0, x1, 0);
  plinthSide(mb, x0, 1, 0, [[-0.78, 0.18]]);
  plinthSide(mb, x1, -1, 0, [[-0.62, 0.32]]);

  // ── Chambranle intérieur de la porte d'entrée ──
  mb.box(0.04, 1.25, 0.07, C.tranche, { pos: [x0 + 0.02, 0.625, -0.79] });
  mb.box(0.04, 1.25, 0.07, C.tranche, { pos: [x0 + 0.02, 0.625, 0.19] });
  mb.torus(0.48, 0.035, C.tranche, { pos: [x0 + 0.02, 1.25, -0.3], rot: [0, Math.PI / 2, 0] }, Math.PI, 6, 16);

  // ── Paillasson avec un cœur ──
  mb.roundedBox(0.6, 0.02, 0.9, 0.01, '#C98B5B', { pos: [-5.55, 0.01, -0.3] });
  mb.roundedBox(0.5, 0.022, 0.8, 0.01, '#B37A4E', { pos: [-5.55, 0.012, -0.3] });
  mb.extrude(heartShape(0.13), 0.01, C.rose, { pos: [-5.55, 0.024, -0.3], rot: [-Math.PI / 2, 0, Math.PI / 2] });

  // ── Patère : planche + 3 patères (imperméable, cartable, écharpe) ──
  mb.roundedBox(1.25, 0.13, 0.05, 0.02, C.bois, { pos: [-4.8, 1.47, Z_BACK + 0.025] });
  for (const px of [-5.25, -4.8, -4.35]) {
    mb.cylinder(0.022, 0.022, 0.13, C.boisFonce, { pos: [px, 1.44, Z_BACK + 0.1], rot: [Math.PI / 2, 0, 0] }, 8);
    mb.sphere(0.035, C.moutarde, { pos: [px, 1.44, Z_BACK + 0.17] }, 8, 6);
  }
  // imperméable jaune
  mb.cone(0.21, 0.6, C.jaune, { pos: [-5.25, 1.1, Z_BACK + 0.1], scale: [1, 1, 0.45] }, 14);
  mb.sphere(0.11, C.jaune, { pos: [-5.25, 1.4, Z_BACK + 0.12], scale: [1, 0.9, 0.6] }, 12, 8);
  for (let i = 0; i < 3; i++) mb.sphere(0.018, C.sarcelle, { pos: [-5.25, 1.2 - i * 0.12, Z_BACK + 0.155] }, 6, 4);
  // écharpe rayée
  for (let i = 0; i < 6; i++) {
    const col = i % 2 ? C.creme : C.rouge;
    mb.box(0.09, 0.09, 0.03, col, { pos: [-4.39, 1.36 - i * 0.09, Z_BACK + 0.1] });
    mb.box(0.09, 0.09, 0.03, col, { pos: [-4.3, 1.3 - i * 0.09, Z_BACK + 0.12] });
  }
  ctx.place('place_patere', [-4.8, 1.44, Z_BACK + 0.15]);

  // ── Banc à chaussures (bottes jaunes, chaussures rouges) ──
  {
    const x = new Xf(mb, [-4.8, 0, -1.79]);
    x.roundedBox(1.2, 0.06, 0.32, 0.02, C.bois, { pos: [0, 0.37, 0] });
    x.box(0.06, 0.35, 0.3, C.boisFonce, { pos: [-0.55, 0.175, 0] });
    x.box(0.06, 0.35, 0.3, C.boisFonce, { pos: [0.55, 0.175, 0] });
    x.box(1.1, 0.04, 0.28, C.bois, { pos: [0, 0.1, 0] });
    for (const bx of [-0.38, -0.22]) {
      x.capsule(0.06, 0.12, C.jaune, { pos: [bx, 0.22, 0] }, 3, 8);
      x.roundedBox(0.13, 0.06, 0.2, 0.03, C.jaune, { pos: [bx, 0.15, 0.04] });
    }
    for (const bx of [0.22, 0.38]) x.roundedBox(0.12, 0.07, 0.2, 0.035, C.rouge, { pos: [bx, 0.155, 0.02] });
    // petit panier sur le banc
    x.cylinder(0.12, 0.1, 0.13, '#D9B27C', { pos: [0.35, 0.465, 0] }, 10);
  }
  ctx.place('place_banc', [-4.8, 0.4, -1.75]);
  ctx.shadows.add(-4.8, 0.004, -1.72, 0.68, 0.24, 0.2);

  // ── Horloge à coucou (−3,95 ; 2,05 ; −1,93) ──
  {
    const x = new Xf(mb, [-3.95, 2.05, Z_BACK + 0.09]);
    x.box(0.36, 0.38, 0.16, C.boisFonce, { pos: [0, -0.02, 0] });
    x.box(0.26, 0.05, 0.2, C.boisFonce, { pos: [-0.11, 0.21, 0], rot: [0, 0, 0.6] });
    x.box(0.26, 0.05, 0.2, C.boisFonce, { pos: [0.11, 0.21, 0], rot: [0, 0, -0.6] });
    x.sphere(0.05, C.feuillage3, { pos: [0, 0.29, 0.02] }, 8, 6);
    x.cylinder(0.1, 0.1, 0.02, C.creme, { pos: [0, -0.06, 0.085], rot: [Math.PI / 2, 0, 0] }, 16);
    x.box(0.015, 0.07, 0.01, C.encre, { pos: [0, -0.03, 0.1] });
    x.box(0.05, 0.015, 0.01, C.encre, { pos: [0.02, -0.06, 0.1] });
    x.box(0.07, 0.07, 0.02, '#5A3A28', { pos: [0, 0.1, 0.08] });
    x.box(0.01, 0.4, 0.01, C.poignee, { pos: [0, -0.4, 0.04] });
    x.cylinder(0.05, 0.05, 0.015, C.poignee, { pos: [0, -0.6, 0.04], rot: [Math.PI / 2, 0, 0] }, 12);
    for (const sx of [-0.1, 0.1]) {
      x.box(0.006, 0.3, 0.006, C.encre, { pos: [sx, -0.36, 0.03] });
      x.sphere(0.035, '#8C5A3C', { pos: [sx, -0.55, 0.03], scale: [1, 1.6, 1] }, 8, 6);
    }
  }

  // ── Cadre et fougère ──
  wallFrame(mb, -5.3, 2.12, Z_BACK, 0.34, 0.3, C.bois, '#FFF3DC', 'maison');
  pottedPlant(new Xf(mb, [-4.05, 0, 1.25]), 0.8, C.sarcelle);
  ctx.shadows.add(-4.05, 0.004, 1.25, 0.32, 0.32, 0.22);

  // ── Plafonnier (globe) ──
  mb.cylinder(0.008, 0.008, 0.2, C.encre, { pos: [-4.8, 2.5, -0.3] }, 4);
  mb.cone(0.05, 0.05, C.tranche, { pos: [-4.8, 2.42, -0.3] }, 10);
  ctx.lamps.sphere(0.11, '#FFF3D0', { pos: [-4.8, 2.32, -0.3] }, 14, 10);

  // ── Porte d'entrée (pivot sur la charnière arrière ; ouverte : rotation.y = +1,6) ──
  {
    const d = new LowBuilder();
    d.box(0.06, 1.25, 0.9, C.porte, { pos: [0, 0.625, 0.45] });
    d.add(new THREE.CylinderGeometry(0.45, 0.45, 0.06, 18, 1, false, 0, Math.PI), C.porte, {
      pos: [0, 1.25, 0.45],
      rot: [0, 0, Math.PI / 2],
    });
    for (const sx of [-1, 1]) {
      d.box(0.012, 0.42, 0.28, '#4E9C93', { pos: [sx * 0.034, 0.5, 0.25] });
      d.box(0.012, 0.42, 0.28, '#4E9C93', { pos: [sx * 0.034, 0.5, 0.65] });
      d.torus(0.13, 0.025, C.tranche, { pos: [sx * 0.034, 1.18, 0.45], rot: [0, Math.PI / 2, 0] }, Math.PI * 2, 6, 16);
      d.sphere(0.04, C.poignee, { pos: [sx * 0.07, 0.85, 0.8] }, 8, 6);
    }
    d.cylinder(0.12, 0.12, 0.062, '#CFE9F2', { pos: [0, 1.18, 0.45], rot: [0, 0, Math.PI / 2] }, 16);
    const door = d.mesh(mat, 'porte_entree');
    door.position.set(-6.05, 0, -0.75);
    ctx.part('porte_entree', door);
  }

  return { id: 'entree', mb, lampPos: [-4.8, 2.1, -0.3] };
}
