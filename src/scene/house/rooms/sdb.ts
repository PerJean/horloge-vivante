import * as THREE from 'three';
import { MeshBuilder } from '../../MeshBuilder';
import { roomToon } from '../../materials';
import { Xf, tiles, wallFrame, LowBuilder } from '../build';
import { C } from '../palette';
import { DOOR_SDB_CH, PARTITIONS } from '../structure';
import {
  type RoomCtx,
  type RoomResult,
  Z_BACK,
  paintBack,
  paintSide,
  plinthBack,
  plinthSide,
  porthole,
} from './common';

const Y = 2.8;

/**
 * SALLE DE BAIN (étage, x −5,95 → −2,25) : lavabo sur le mur GAUCHE (le lapin y est de ¾ face), miroir ovale,
 * tablette avec gobelet, brosse, tube et SABLIER de 2 min, marchepied, baignoire avec canard, serviette rose.
 */
export function buildSdb(ctx: RoomCtx): RoomResult {
  const mb = new LowBuilder();
  const x0 = -5.95;
  const x1 = PARTITIONS.sdbCh;
  const mat = roomToon('sdb');

  tiles(mb, x0, x1, Z_BACK, 2.0, Y, 0.3, C.carreau1, C.carreau2);
  paintBack(mb, x0, x1, Y, Y + 2.6, C.murSdb);
  paintSide(mb, x0, 1, Y, Y + 2.6, C.murSdb);
  paintSide(mb, x1, -1, Y, Y + 2.6, C.murSdb, [DOOR_SDB_CH]);
  // carrelage blanc à mi-hauteur (fond et mur gauche) + frise
  mb.box(x1 - x0, 1.0, 0.015, '#FFFFFF', { pos: [(x0 + x1) / 2, Y + 0.5, Z_BACK + 0.008] });
  mb.box(0.015, 1.0, 3.95, '#FFFFFF', { pos: [x0 + 0.008, Y + 0.5, 0.025] });
  for (let x = x0 + 0.25; x < x1; x += 0.25) mb.box(0.006, 1.0, 0.018, '#D5EEF0', { pos: [x, Y + 0.5, Z_BACK + 0.009] });
  for (let y = 0.25; y < 1.0; y += 0.25) mb.box(x1 - x0, 0.006, 0.018, '#D5EEF0', { pos: [(x0 + x1) / 2, Y + y, Z_BACK + 0.009] });
  for (let z = Z_BACK + 0.25; z < 2.0; z += 0.25) mb.box(0.018, 1.0, 0.006, '#D5EEF0', { pos: [x0 + 0.009, Y + 0.5, z] });
  mb.box(x1 - x0, 0.06, 0.03, C.sarcelle, { pos: [(x0 + x1) / 2, Y + 1.02, Z_BACK + 0.015] });
  mb.box(0.03, 0.06, 3.95, C.sarcelle, { pos: [x0 + 0.015, Y + 1.02, 0.025] });
  plinthBack(mb, x0, x1, Y);
  plinthSide(mb, x1, -1, Y, [[-0.32, 0.62]]);

  // ── Hublot (−3,55 ; 4,35) ──
  porthole(mb, -3.55, 4.35, 0.32);

  // ── Lavabo sur pied, contre le mur gauche (−5,65 ; 2,8 ; −0,9), bord à y 3,5 ──
  {
    const x = new Xf(mb, [-5.62, Y, -0.9]);
    x.lathe([[0.15, 0], [0.1, 0.05], [0.075, 0.3], [0.1, 0.5], [0.13, 0.55], [0.0, 0.55]], '#FFFFFF', {}, 16);
    x.lathe([[0.0, 0.5], [0.14, 0.52], [0.28, 0.6], [0.33, 0.68], [0.34, 0.7], [0.3, 0.7]], '#FFFFFF', {}, 22);
    x.cylinder(0.29, 0.29, 0.01, '#CFEAF0', { pos: [0, 0.665, 0] }, 22);
    x.cylinder(0.04, 0.04, 0.012, '#9FBDC8', { pos: [0, 0.672, 0] }, 10);
    // robinet chromé qui sort du mur
    x.cylinder(0.03, 0.03, 0.16, '#D9E3EA', { pos: [-0.22, 0.8, 0], rot: [0, 0, Math.PI / 2] }, 8);
    x.cylinder(0.022, 0.022, 0.08, '#D9E3EA', { pos: [-0.14, 0.77, 0] }, 8);
    x.sphere(0.035, C.rouge, { pos: [-0.26, 0.88, -0.1] }, 8, 6);
    x.sphere(0.035, C.bleu, { pos: [-0.26, 0.88, 0.1] }, 8, 6);
  }
  ctx.place('place_lavabo', [-5.58, Y + 0.68, -0.9]);
  ctx.shadows.add(-5.6, Y + 0.004, -0.9, 0.28, 0.32, 0.2);

  // ── Miroir ovale (−5,93 ; 4,15 ; −0,9), face +x ──
  {
    const x = new Xf(mb, [x0 + 0.02, 4.18, -0.9], [0, Math.PI / 2, 0]);
    x.torus(0.3, 0.035, C.moutarde, { scale: [0.9, 1.15, 1] }, Math.PI * 2, 6, 28);
    x.cylinder(0.3, 0.3, 0.012, '#CFE9F2', { rot: [Math.PI / 2, 0, 0], scale: [0.9, 1, 1.15] }, 28);
    x.box(0.045, 0.32, 0.006, '#FFFFFF', { pos: [-0.08, 0.05, 0.01], rot: [0, 0, -0.5] });
    x.box(0.025, 0.2, 0.006, '#FFFFFF', { pos: [0.0, 0.12, 0.01], rot: [0, 0, -0.5] });
  }

  // ── Tablette sous le miroir (gobelet + brosse, tube, sablier : objets / parties) ──
  {
    const x = new Xf(mb, [x0 + 0.09, 3.72, -0.88]);
    x.roundedBox(0.17, 0.035, 1.0, 0.012, C.blanc, {});
    x.box(0.03, 0.1, 0.03, C.blanc, { pos: [-0.06, -0.06, -0.38] });
    x.box(0.03, 0.1, 0.03, C.blanc, { pos: [-0.06, -0.06, 0.38] });
  }
  ctx.place('place_tablette', [-5.84, 3.74, -0.9]);

  // ── Sablier de 2 min (partie « sablier » : groupe pivotant en son milieu ; sableHaut / sableBas animables) ──
  {
    const g = new THREE.Group();
    g.name = 'sablier';
    g.position.set(-5.82, 3.74 + 0.16, -0.48);
    const f = new LowBuilder();
    for (const sy of [-0.15, 0.15]) f.cylinder(0.09, 0.09, 0.025, C.bois, { pos: [0, sy, 0] }, 12);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      f.cylinder(0.01, 0.01, 0.3, C.boisFonce, { pos: [Math.cos(a) * 0.075, 0, Math.sin(a) * 0.075] }, 4);
    }
    f.lathe([[0.065, -0.14], [0.06, -0.08], [0.012, 0.0], [0.06, 0.08], [0.065, 0.14]], '#E8F6FA', {}, 14);
    const frame = f.mesh(mat, 'sablier_cadre');
    const top = new LowBuilder().cone(0.055, 0.1, '#F2C14E', { pos: [0, -0.05, 0], rot: [Math.PI, 0, 0] }, 12).mesh(mat, 'sableHaut');
    top.position.y = 0.13;
    const bot = new LowBuilder().cone(0.055, 0.1, '#F2C14E', { pos: [0, 0.05, 0] }, 12).mesh(mat, 'sableBas');
    bot.position.y = -0.135;
    bot.scale.setScalar(0.05);
    g.add(frame, top, bot);
    ctx.part('sablier', g);
    ctx.part('sableHaut', top);
    ctx.part('sableBas', bot);
  }

  // ── Marchepied (−5,2 ; 2,8 ; −0,9), dessus à 3,05 ──
  {
    const x = new Xf(mb, [-5.2, Y, -0.9]);
    x.roundedBox(0.46, 0.25, 0.42, 0.04, C.moutarde, { pos: [0, 0.125, 0] });
    for (const sz of [-0.1, 0, 0.1]) x.box(0.36, 0.006, 0.04, '#E3A83E', { pos: [0, 0.252, sz] });
    x.box(0.2, 0.08, 0.012, '#E3A83E', { pos: [0, 0.12, 0.212] });
  }
  ctx.shadows.add(-5.2, Y + 0.004, -0.9, 0.32, 0.3, 0.22);

  // ── Baignoire (x −4,3 → −2,8 ; z −1,95 → −1,2 ; bord à 3,4) sur pieds dorés, mousse et canard ──
  {
    const x = new Xf(mb, [-3.55, Y, -1.575]);
    const L = 1.5;
    const D = 0.75;
    x.roundedBox(L, 0.08, D, 0.03, '#FFFFFF', { pos: [0, 0.12, 0] });
    x.roundedBox(L, 0.52, 0.08, 0.035, '#FFFFFF', { pos: [0, 0.34, D / 2 - 0.04] });
    x.roundedBox(L, 0.52, 0.08, 0.035, '#FFFFFF', { pos: [0, 0.34, -D / 2 + 0.04] });
    x.roundedBox(0.08, 0.52, D, 0.035, '#FFFFFF', { pos: [-L / 2 + 0.04, 0.34, 0] });
    x.roundedBox(0.08, 0.52, D, 0.035, '#FFFFFF', { pos: [L / 2 - 0.04, 0.34, 0] });
    x.box(L - 0.12, 0.02, 0.012, C.rose, { pos: [0, 0.48, D / 2 + 0.001] });
    for (const sx of [-0.6, 0.6]) for (const sz of [-0.25, 0.25]) x.sphere(0.05, C.poignee, { pos: [sx, 0.05, sz], scale: [1, 1.2, 1] }, 8, 6);
    // eau et mousse
    x.box(L - 0.14, 0.02, D - 0.14, '#BFE9F0', { pos: [0, 0.5, 0] });
    for (let i = 0; i < 9; i++) {
      const a = i * 2.1;
      x.sphere(0.07 + (i % 3) * 0.02, '#FFFFFF', { pos: [-0.5 + (i / 8) * 1.0, 0.52, Math.sin(a) * 0.18], scale: [1, 0.6, 1] }, 8, 6);
    }
    // robinet de la baignoire et flacons
    x.cylinder(0.025, 0.025, 0.25, '#D9E3EA', { pos: [L / 2 - 0.1, 0.65, -D / 2 + 0.04] }, 8);
    x.torus(0.06, 0.02, '#D9E3EA', { pos: [L / 2 - 0.1, 0.77, -D / 2 + 0.1], rot: [0, Math.PI / 2, 0] }, Math.PI, 4, 8);
    x.cylinder(0.05, 0.05, 0.16, C.violet, { pos: [-0.45, 0.66, -D / 2 + 0.04] }, 10);
    x.cylinder(0.04, 0.04, 0.12, C.rose, { pos: [-0.3, 0.64, -D / 2 + 0.04] }, 10);
    x.cylinder(0.025, 0.025, 0.03, '#FFFFFF', { pos: [-0.45, 0.755, -D / 2 + 0.04] }, 8);
  }
  ctx.shadows.add(-3.55, Y + 0.004, -1.55, 0.85, 0.42, 0.2);
  {
    // canard jaune qui flotte (animé par update)
    const d = new LowBuilder();
    d.sphere(0.08, C.jaune, { scale: [1.25, 0.8, 1] }, 12, 8);
    d.sphere(0.055, C.jaune, { pos: [0.06, 0.08, 0] }, 10, 8);
    d.cone(0.025, 0.05, '#F28C38', { pos: [0.12, 0.075, 0], rot: [0, 0, -Math.PI / 2] }, 8);
    d.sphere(0.01, C.encre, { pos: [0.09, 0.1, 0.035] }, 6, 4);
    d.sphere(0.01, C.encre, { pos: [0.09, 0.1, -0.035] }, 6, 4);
    const duck = d.mesh(mat, 'canard');
    duck.position.set(-3.1, Y + 0.56, -1.5);
    duck.rotation.y = 0.6;
    ctx.part('canard', duck);
  }
  ctx.place('place_bain', [-3.55, Y + 0.52, -1.55]);

  // ── Crochet et serviette rose (objet « serviette ») ──
  mb.cylinder(0.02, 0.02, 0.08, C.poignee, { pos: [-5.0, 4.0, Z_BACK + 0.04], rot: [Math.PI / 2, 0, 0] }, 6);
  mb.sphere(0.03, C.poignee, { pos: [-5.0, 4.0, Z_BACK + 0.085] }, 8, 6);
  ctx.place('place_crochet', [-5.0, 4.0, Z_BACK + 0.07]);

  // ── Tapis de bain, cadre ──
  mb.roundedBox(0.7, 0.014, 0.5, 0.007, C.rose, { pos: [-4.8, Y + 0.008, -0.5] });
  mb.roundedBox(0.58, 0.016, 0.38, 0.007, '#FFFFFF', { pos: [-4.8, Y + 0.009, -0.5] });
  wallFrame(mb, -4.75, 4.55, Z_BACK, 0.34, 0.34, C.sarcelle, '#E8F4FB', 'poisson');

  // ── Plafonnier (globe) ──
  mb.cylinder(0.06, 0.06, 0.02, C.tranche, { pos: [-4.1, 5.39, -0.6] }, 10);
  ctx.lamps.dome(0.16, '#FFF3D0', { pos: [-4.1, 5.39, -0.6], rot: [Math.PI, 0, 0] }, 14, 6);

  return { id: 'sdb', mb, lampPos: [-4.2, 4.85, -0.55] };
}
