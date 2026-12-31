import * as THREE from 'three';
import { MeshBuilder } from '../../MeshBuilder';
import { roomToon } from '../../materials';
import { Xf, tiles, wallFrame, LowBuilder } from '../build';
import { C } from '../palette';
import { DOOR_CUI_SAL, DOOR_ENT_CUI, PARTITIONS } from '../structure';
import {
  type RoomCtx,
  type RoomResult,
  Z_BACK,
  flowerPot,
  paintBack,
  paintSide,
  plinthBack,
  plinthSide,
  windowFrame,
} from './common';
import { bunnyChair, chair, kidDrawing } from './furniture';

/**
 * CUISINE / SALLE À MANGER (x −3,55 → 1,55, sol y 0) : frigo, évier sous la fenêtre, cuisinière et casserole,
 * table ronde, chaise du lapin face caméra, chaises des parents, horloge murale à l'heure réelle, suspension.
 */
export function buildCuisine(ctx: RoomCtx): RoomResult {
  const mb = new LowBuilder();
  const x0 = PARTITIONS.entCui + 0.1;
  const x1 = PARTITIONS.cuiSal;
  const mat = roomToon('cuisine');

  // ── Sol en tomettes, murs ──
  tiles(mb, x0, x1, Z_BACK, 2.0, 0, 0.34, C.tomette1, C.tomette2);
  paintBack(mb, x0, x1, 0, 2.6, C.murCuisine);
  paintSide(mb, x0, 1, 0, 2.6, C.murCuisine, [DOOR_ENT_CUI]);
  paintSide(mb, x1, -1, 0, 2.6, C.murCuisine, [DOOR_CUI_SAL]);
  plinthBack(mb, x0, x1, 0, [[0.28, 1.12]]);
  plinthSide(mb, x0, 1, 0, [[-0.62, 0.32]]);
  plinthSide(mb, x1, -1, 0, [[-0.47, 0.47]]);
  // crédence carrelée blanche derrière le plan de travail et la cuisinière
  mb.box(2.1, 0.2, 0.012, '#FFFDF6', { pos: [-1.85, 1.0, Z_BACK + 0.006] });
  mb.box(0.72, 0.5, 0.012, '#FFFDF6', { pos: [-1.15, 1.2, Z_BACK + 0.006] });
  for (let i = 0; i < 8; i++) mb.box(0.008, 0.2, 0.014, '#E8DCC8', { pos: [-2.85 + i * 0.27, 1.0, Z_BACK + 0.008] });
  // frise de petits carreaux bleus sous le plafond
  for (let x = x0 + 0.1; x < x1 - 0.05; x += 0.2) {
    mb.box(0.09, 0.09, 0.01, (Math.round((x - x0) / 0.2) % 2) ? C.bleu : C.sarcelle, { pos: [x, 2.45, Z_BACK + 0.006], rot: [0, 0, Math.PI / 4] });
  }

  // ── Frigo (x −3,5 → −2,9 ; z −1,95 → −1,35 ; h 1,6) ──
  {
    const x = new Xf(mb, [-3.2, 0, -1.65]);
    x.roundedBox(0.6, 1.6, 0.6, 0.07, '#BFE3D4', { pos: [0, 0.8, 0] });
    x.box(0.56, 0.015, 0.02, '#9CCBB8', { pos: [0, 1.08, 0.3] });
    x.roundedBox(0.04, 0.28, 0.04, 0.015, C.blanc, { pos: [0.22, 1.28, 0.32] });
    x.roundedBox(0.04, 0.4, 0.04, 0.015, C.blanc, { pos: [0.22, 0.75, 0.32] });
    const mags = [C.rouge, C.moutarde, C.violet, C.bleu];
    mags.forEach((c, i) => x.cylinder(0.03, 0.03, 0.02, c, { pos: [-0.18 + (i % 2) * 0.12, 1.4 - Math.floor(i / 2) * 0.12, 0.31], rot: [Math.PI / 2, 0, 0] }, 10));
    kidDrawing(x.sub([-0.05, 0.78, 0.305]));
  }
  ctx.shadows.add(-3.2, 0.004, -1.6, 0.4, 0.36, 0.22);

  // ── Plan de travail + évier (x −2,9 → −1,5 ; h 0,9) ──
  {
    const x = new Xf(mb, [-2.2, 0, -1.65]);
    x.box(1.4, 0.82, 0.58, C.blanc, { pos: [0, 0.43, 0] });
    x.box(1.4, 0.06, 0.6, '#E8DCC8', { pos: [0, 0.03, 0.02] });
    for (const dx of [-0.35, 0.35]) {
      x.box(0.62, 0.62, 0.015, '#F6EFE2', { pos: [dx, 0.45, 0.295] });
      x.sphere(0.028, C.sarcelle, { pos: [dx + (dx < 0 ? 0.24 : -0.24), 0.6, 0.31] }, 8, 6);
    }
    x.roundedBox(1.46, 0.06, 0.64, 0.02, C.boisClair, { pos: [0, 0.87, 0.02] });
    // évier : cuve gris-bleu + robinet
    x.roundedBox(0.56, 0.03, 0.38, 0.02, '#D4E6EC', { pos: [0, 0.905, 0.02] });
    x.roundedBox(0.48, 0.02, 0.3, 0.02, '#9FBDC8', { pos: [0, 0.912, 0.02] });
    x.cylinder(0.025, 0.03, 0.22, '#D9E3EA', { pos: [0, 1.0, -0.22] }, 8);
    x.torus(0.08, 0.022, '#D9E3EA', { pos: [0, 1.11, -0.14], rot: [0, Math.PI / 2, 0] }, Math.PI, 6, 10);
    x.sphere(0.03, C.rouge, { pos: [-0.12, 0.95, -0.22] }, 8, 6);
    x.sphere(0.03, C.bleu, { pos: [0.12, 0.95, -0.22] }, 8, 6);
    // corbeille de fruits sur le plan de travail
    x.cylinder(0.13, 0.08, 0.07, C.moutarde, { pos: [0.52, 0.935, 0] }, 12);
    x.sphere(0.055, C.rouge, { pos: [0.49, 0.99, -0.02] }, 8, 6);
    x.sphere(0.05, '#9ED07F', { pos: [0.57, 0.99, 0.03] }, 8, 6);
    x.capsule(0.03, 0.12, C.jaune, { pos: [0.52, 1.0, 0.05], rot: [0, 0.4, 1.3] }, 3, 6);
  }
  ctx.place('place_evier', [-2.2, 0.92, -1.63]);
  ctx.place('place_plan_travail', [-1.75, 0.9, -1.55]);

  // ── Fenêtre au-dessus de l'évier, rideau vichy, géranium ──
  windowFrame(mb, -2.7, -1.7, 1.1, 2.0);
  mb.cylinder(0.012, 0.012, 1.1, C.boisFonce, { pos: [-2.2, 1.62, Z_BACK + 0.07], rot: [0, 0, Math.PI / 2] }, 6);
  for (let i = 0; i < 10; i++) {
    for (let j = 0; j < 4; j++) {
      const c = (i + j) % 2 === 0 ? C.rouge : (i % 2 === 0 || j % 2 === 0) ? '#F6B9AE' : C.creme;
      mb.box(0.1, 0.11, 0.012, c, { pos: [-2.65 + i * 0.1, 1.55 - j * 0.11, Z_BACK + 0.07] });
    }
  }
  flowerPot(mb, -2.55, 1.07, Z_BACK + 0.12, C.rouge, 1.1);

  // ── Cuisinière (x −1,5 → −0,8) + casserole ──
  {
    const x = new Xf(mb, [-1.15, 0, -1.65]);
    x.roundedBox(0.7, 0.88, 0.58, 0.03, C.blanc, { pos: [0, 0.44, 0] });
    x.roundedBox(0.5, 0.36, 0.02, 0.02, '#5A4A52', { pos: [0, 0.42, 0.29] });
    x.box(0.36, 0.2, 0.01, '#8A6A62', { pos: [0, 0.42, 0.302] });
    x.cylinder(0.018, 0.018, 0.4, '#D9E3EA', { pos: [0, 0.66, 0.33], rot: [0, 0, Math.PI / 2] }, 6);
    for (let i = 0; i < 4; i++) x.cylinder(0.025, 0.025, 0.03, C.encre, { pos: [-0.24 + i * 0.16, 0.8, 0.3], rot: [Math.PI / 2, 0, 0] }, 8);
    for (const [bx, bz] of [[-0.17, 0.12], [0.17, 0.12], [-0.17, -0.14], [0.17, -0.14]] as const) {
      x.cylinder(0.1, 0.1, 0.012, '#3E3A48', { pos: [bx, 0.886, bz] }, 14);
    }
    // casserole rouge à pois
    x.cylinder(0.15, 0.14, 0.15, C.rouge, { pos: [-0.17, 0.97, 0.12] }, 16);
    x.cylinder(0.155, 0.155, 0.02, '#C8433A', { pos: [-0.17, 1.05, 0.12] }, 16);
    x.sphere(0.025, C.creme, { pos: [-0.17, 1.075, 0.12] }, 8, 6);
    x.box(0.2, 0.025, 0.04, C.boisFonce, { pos: [0.0, 1.02, 0.12], rot: [0, 0.2, 0] });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      x.sphere(0.018, C.creme, { pos: [-0.17 + Math.cos(a) * 0.15, 0.97, 0.12 + Math.sin(a) * 0.15], scale: [0.4, 1, 1] }, 6, 4);
    }
  }
  ctx.place('place_casserole', [-1.32, 1.08, -1.53]);
  ctx.shadows.add(-1.85, 0.004, -1.55, 1.15, 0.28, 0.16);

  // ── Étagère à bocaux (y 1,9) et barre à ustensiles (y 1,45) ──
  {
    const x = new Xf(mb, [-1.0, 1.9, Z_BACK]);
    x.roundedBox(0.82, 0.04, 0.22, 0.01, C.bois, { pos: [0, 0, 0.11] });
    x.box(0.03, 0.12, 0.03, C.boisFonce, { pos: [-0.33, -0.07, 0.02] });
    x.box(0.03, 0.12, 0.03, C.boisFonce, { pos: [0.33, -0.07, 0.02] });
    const fill = [C.jaune, '#F28C38', '#C98B5B', '#FFFFFF'];
    fill.forEach((c, i) => {
      const jx = -0.3 + i * 0.2;
      const h = 0.18 + (i % 2) * 0.05;
      x.cylinder(0.065, 0.065, h, '#EAF6F7', { pos: [jx, 0.02 + h / 2, 0.11] }, 12);
      x.cylinder(0.058, 0.058, h * 0.7, c, { pos: [jx, 0.02 + h * 0.35 + 0.01, 0.11] }, 12);
      x.cylinder(0.07, 0.07, 0.03, [C.rouge, C.sarcelle, C.moutarde, C.violet][i] ?? C.rouge, { pos: [jx, 0.035 + h, 0.11] }, 12);
    });
    const u = new Xf(mb, [-1.15, 1.45, Z_BACK + 0.06]);
    u.cylinder(0.012, 0.012, 0.6, '#D9E3EA', { rot: [0, 0, Math.PI / 2] }, 6);
    u.cylinder(0.01, 0.01, 0.28, C.boisFonce, { pos: [-0.2, -0.16, 0] }, 5);
    u.sphere(0.05, '#D9E3EA', { pos: [-0.2, -0.32, 0.01], scale: [1, 0.6, 1] }, 8, 6);
    u.cylinder(0.01, 0.01, 0.24, C.rouge, { pos: [0, -0.14, 0] }, 5);
    u.box(0.07, 0.1, 0.015, C.rouge, { pos: [0, -0.3, 0] });
    u.cylinder(0.01, 0.01, 0.16, C.boisFonce, { pos: [0.2, -0.1, 0] }, 5);
    u.sphere(0.045, '#D9E3EA', { pos: [0.2, -0.25, 0], scale: [0.7, 1.4, 0.7] }, 8, 6);
  }

  // ── Table ronde (−0,2 ; −0,35), r 0,75, plateau à 0,72, nappe jaune ──
  {
    const x = new Xf(mb, [-0.2, 0, -0.35]);
    x.cylinder(0.3, 0.34, 0.05, C.boisFonce, { pos: [0, 0.025, 0] }, 20);
    x.cylinder(0.07, 0.09, 0.62, C.bois, { pos: [0, 0.35, 0] }, 12);
    x.cylinder(0.75, 0.75, 0.05, C.bois, { pos: [0, 0.69, 0] }, 32);
    x.cylinder(0.78, 0.8, 0.12, '#FFE7A0', { pos: [0, 0.665, 0] }, 32);
    x.torus(0.8, 0.018, C.creme, { pos: [0, 0.605, 0], rot: [Math.PI / 2, 0, 0] }, Math.PI * 2, 5, 32);
    // petit vase avec une fleur, sur le côté
    x.cylinder(0.04, 0.055, 0.12, C.bleu, { pos: [0.42, 0.785, 0.12] }, 10);
    x.cylinder(0.006, 0.006, 0.16, C.fane, { pos: [0.42, 0.9, 0.12] }, 4);
    x.sphere(0.04, C.rose, { pos: [0.42, 0.99, 0.12] }, 8, 6);
    x.sphere(0.018, C.jaune, { pos: [0.42, 0.99, 0.15] }, 6, 4);
  }
  ctx.shadows.add(-0.2, 0.004, -0.35, 0.95, 0.85, 0.2);
  ctx.place('place_table', [-0.2, 0.735, -0.86]);
  ctx.place('place_table_g', [-0.52, 0.735, -0.78]);
  ctx.place('place_table_d', [0.12, 0.735, -0.78]);
  ctx.place('place_table_centre', [-0.2, 0.735, -0.35]);

  // ── Chaises : lapin (face caméra, la table devant lui) et parents ──
  bunnyChair(new Xf(mb, [-0.2, 0, -1.35]));
  ctx.shadows.add(-0.2, 0.004, -1.35, 0.32, 0.3, 0.2);
  chair(new Xf(mb, [-1.2, 0, -0.45], [0, 1.2, 0]), 0.48, C.bois, C.moutarde);
  chair(new Xf(mb, [0.8, 0, -0.45], [0, -1.2, 0]), 0.48, C.bois, C.sarcelle);
  ctx.shadows.add(-1.2, 0.004, -0.45, 0.3, 0.3, 0.18);
  ctx.shadows.add(0.8, 0.004, -0.45, 0.3, 0.3, 0.18);

  // ── Cadre au-dessus de la table, cordon de la suspension ──
  wallFrame(mb, -0.55, 1.95, Z_BACK, 0.38, 0.3, C.moutarde, '#FFF3DC', 'lapin');
  mb.cylinder(0.008, 0.008, 0.12, C.encre, { pos: [-0.2, 2.54, -0.35] }, 4);
  mb.cylinder(0.06, 0.06, 0.02, C.tranche, { pos: [-0.2, 2.59, -0.35] }, 10);

  // ── Horloge murale à l'heure réelle (0,7 ; 2,15 ; −1,96), au-dessus de la coulisse ──
  {
    const x = new Xf(mb, [0.7, 2.15, Z_BACK]);
    x.cylinder(0.25, 0.25, 0.035, '#FFF8EE', { pos: [0, 0, 0.02], rot: [Math.PI / 2, 0, 0] }, 28);
    x.torus(0.255, 0.03, C.rouge, { pos: [0, 0, 0.035] }, Math.PI * 2, 6, 28);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const big = i % 3 === 0;
      x.box(big ? 0.03 : 0.018, big ? 0.06 : 0.035, 0.01, C.encre, {
        pos: [Math.sin(a) * 0.19, Math.cos(a) * 0.19, 0.04],
        rot: [0, 0, -a],
      });
    }
  }
  {
    const g = new THREE.Group();
    g.name = 'horloge_aiguilles';
    g.position.set(0.7, 2.15, Z_BACK + 0.045);
    const h = new LowBuilder().box(0.026, 0.13, 0.008, C.encre, { pos: [0, 0.05, 0] }).mesh(mat, 'aiguille_h');
    const m = new LowBuilder()
      .box(0.016, 0.19, 0.008, C.encre, { pos: [0, 0.08, 0.008] })
      .sphere(0.022, C.rouge, { pos: [0, 0, 0.012] }, 10, 6)
      .mesh(mat, 'aiguille_m');
    g.add(h, m);
    ctx.part('horloge_aiguilles', g);
  }

  // ── Porte de coulisse (arche x 0,3 → 1,1 ; ouverte : rotation.y = −1,4, vers la pièce) ──
  {
    const d = new LowBuilder();
    d.box(0.8, 1.4, 0.05, C.moutarde, { pos: [0.4, 0.7, 0] });
    d.add(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 18, 1, false, Math.PI / 2, Math.PI), C.moutarde, {
      pos: [0.4, 1.4, 0],
      rot: [Math.PI / 2, 0, 0],
    });
    d.box(0.6, 0.5, 0.012, '#E3A83E', { pos: [0.4, 0.5, 0.03] });
    d.box(0.6, 0.5, 0.012, '#E3A83E', { pos: [0.4, 1.12, 0.03] });
    d.sphere(0.04, C.rouge, { pos: [0.68, 0.8, 0.05] }, 8, 6);
    const door = d.mesh(mat, 'coulisse_cuisine');
    door.position.set(0.3, 0, Z_BACK - 0.03);
    ctx.part('coulisse_cuisine', door);
  }

  // ── Suspension (abat-jour conique au-dessus de la table) ──
  {
    const s = new LowBuilder();
    s.lathe([[0.26, -0.09], [0.24, -0.06], [0.08, 0.1], [0.05, 0.12]], C.moutarde, {}, 20);
    s.lathe([[0.07, 0.09], [0.25, -0.09]], '#FFE9B0', {}, 20);
    s.sphere(0.07, '#FFF6D8', { pos: [0, -0.04, 0] }, 12, 8);
    const shade = s.mesh(ctx.mats.lamp, 'suspension');
    // Assez haute pour dégager les oreilles du lapin et de ses parents à table.
    shade.position.set(-0.2, 2.37, -0.35);
    ctx.part('suspension', shade);
  }

  // ── Nappe vichy du dimanche (cachée par défaut) ──
  {
    const n = new LowBuilder();
    const step = 0.13;
    for (let i = -6; i <= 6; i++) {
      for (let j = -6; j <= 6; j++) {
        const px = i * step;
        const pz = j * step;
        if (Math.hypot(px, pz) > 0.79) continue;
        const c = (i + j) % 2 === 0 ? C.rouge : (i % 2 === 0 || j % 2 === 0) ? '#F6B9AE' : C.creme;
        n.box(step, 0.008, step, c, { pos: [px, 0, pz] });
      }
    }
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * Math.PI * 2;
      n.box(0.18, 0.13, 0.012, k % 2 ? C.rouge : C.creme, { pos: [Math.cos(a) * 0.815, -0.065, Math.sin(a) * 0.815], rot: [0, -a + Math.PI / 2, 0] });
    }
    const cloth = n.mesh(mat, 'nappe_dimanche');
    cloth.position.set(-0.2, 0.732, -0.35);
    cloth.visible = false;
    ctx.part('nappe_dimanche', cloth);
  }

  return { id: 'cuisine', mb, lampPos: [-0.2, 1.95, -0.35] };
}
