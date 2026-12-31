import * as THREE from 'three';
import { MeshBuilder } from '../../MeshBuilder';
import { roomToon } from '../../materials';
import { Xf, planks, starShape, wallFrame, LowBuilder } from '../build';
import { C } from '../palette';
import { DOOR_CUI_SAL, FRENCH_DOOR, PARTITIONS } from '../structure';
import {
  type RoomCtx,
  type RoomResult,
  Z_BACK,
  bookRow,
  paintBack,
  paintSide,
  plinthBack,
  plinthSide,
  wainscotBack,
  windowFrame,
} from './common';
import { pottedPlant } from './furniture';

/**
 * SALON / COIN JEUX (x 1,65 → 5,95, sol y 0) : bibliothèque, bocal à poisson, fauteuil de lecture, lampadaire,
 * tapis rond, coffre à jouets, plante, porte-fenêtre vers le jardin, sapin saisonnier.
 */
export function buildSalon(ctx: RoomCtx): RoomResult {
  const mb = new LowBuilder();
  const x0 = PARTITIONS.cuiSal + 0.1;
  const x1 = 5.95;
  const mat = roomToon('salon');

  planks(mb, x0, x1, Z_BACK, 2.0, 0, C.parquet1, C.parquet2);
  paintBack(mb, x0, x1, 0, 2.6, C.murSalon);
  paintSide(mb, x0, 1, 0, 2.6, C.murSalon, [DOOR_CUI_SAL]);
  paintSide(mb, x1, -1, 0, 2.6, C.murSalon, [FRENCH_DOOR]);
  wainscotBack(mb, x0, x1, 0, 0.8, '#FBE2D2', C.tranche);
  // petits pois blancs du papier peint
  for (let i = 0; i < 16; i++) {
    for (let j = 0; j < 4; j++) {
      const px = x0 + 0.22 + i * 0.27 + (j % 2) * 0.135;
      const py = 1.05 + j * 0.38;
      if (px > x1 - 0.1 || (px > 3.35 && px < 4.65 && py > 0.9)) continue;
      mb.cylinder(0.025, 0.025, 0.006, '#FCE3D4', { pos: [px, py, Z_BACK + 0.003], rot: [Math.PI / 2, 0, 0] }, 8);
    }
  }
  plinthBack(mb, x0, x1, 0);
  plinthSide(mb, x0, 1, 0, [[-0.47, 0.47]]);
  plinthSide(mb, x1, -1, 0, [[-1.18, -0.02]]);
  // chambranle intérieur de la porte-fenêtre
  mb.box(0.04, 1.98, 0.07, C.tranche, { pos: [x1 - 0.02, 0.99, -1.19] });
  mb.box(0.04, 1.98, 0.07, C.tranche, { pos: [x1 - 0.02, 0.99, -0.01] });
  mb.box(0.04, 0.07, 1.25, C.tranche, { pos: [x1 - 0.02, 1.94, -0.6] });

  // ── Bibliothèque (x 1,8 → 3,2 ; h 2,0) ──
  {
    const x = new Xf(mb, [2.5, 0, -1.78]);
    x.box(0.05, 2.0, 0.34, C.boisFonce, { pos: [-0.675, 1.0, 0] });
    x.box(0.05, 2.0, 0.34, C.boisFonce, { pos: [0.675, 1.0, 0] });
    x.roundedBox(1.44, 0.06, 0.38, 0.02, C.boisFonce, { pos: [0, 1.99, 0.01] });
    // 2 cm devant le soubassement du mur : à fleur, les deux surfaces scintillaient.
    x.box(1.32, 1.96, 0.02, '#A87A55', { pos: [0, 1.0, -0.14] });
    for (const sy of [0.04, 0.52, 1.0, 1.48]) x.box(1.32, 0.035, 0.32, C.bois, { pos: [0, sy, 0] });
    // globe et avion jouet sur le dessus
    x.cylinder(0.08, 0.1, 0.03, C.boisFonce, { pos: [-0.45, 2.035, 0] }, 12);
    x.cylinder(0.012, 0.012, 0.1, C.poignee, { pos: [-0.45, 2.09, 0] }, 6);
    x.torus(0.15, 0.012, C.poignee, { pos: [-0.45, 2.27, 0], rot: [0, Math.PI / 2, 0.3] }, Math.PI * 1.3, 4, 16);
    x.sphere(0.13, C.bleu, { pos: [-0.45, 2.27, 0] }, 14, 10);
    for (const [a, b, s] of [[0.5, 0.3, 0.07], [2.2, -0.2, 0.06], [3.8, 0.5, 0.05]] as const) {
      x.sphere(s, C.vert, { pos: [-0.45 + Math.cos(a) * 0.11, 2.27 + b * 0.2, Math.sin(a) * 0.11], scale: [1, 0.7, 1] }, 8, 6);
    }
    x.capsule(0.045, 0.22, C.rouge, { pos: [0.4, 2.1, 0], rot: [0, 0, Math.PI / 2] }, 3, 8);
    x.box(0.08, 0.012, 0.36, C.creme, { pos: [0.42, 2.11, 0] });
    x.box(0.06, 0.1, 0.012, C.creme, { pos: [0.26, 2.13, 0] });
  }
  let seed = 1;
  for (const sy of [0.06, 0.54, 1.02, 1.5]) {
    const end = bookRow(mb, 1.86, sy, -1.76, 10, seed++);
    if (sy > 0.5 && end < 3.0) mb.sphere(0.07, seed % 2 ? '#C98B5B' : C.rose, { pos: [3.05, sy + 0.08, -1.74] }, 10, 8);
  }
  ctx.place('place_bibliotheque', [2.5, 1.04, -1.66]);

  // ── Fenêtre et rideaux ──
  windowFrame(mb, 3.5, 4.5, 1.0, 2.0);
  mb.cylinder(0.015, 0.015, 1.6, C.boisFonce, { pos: [4.0, 2.22, Z_BACK + 0.1], rot: [0, 0, Math.PI / 2] }, 6);
  for (const sx of [3.3, 4.7]) {
    for (let k = 0; k < 3; k++) {
      mb.cylinder(0.05, 0.06, 1.25, C.rose, { pos: [sx + (k - 1) * 0.06, 1.6, Z_BACK + 0.1 + (k % 2) * 0.02] }, 8);
    }
    mb.torus(0.09, 0.018, C.moutarde, { pos: [sx, 1.35, Z_BACK + 0.11], rot: [Math.PI / 2, 0, 0] }, Math.PI * 2, 4, 12);
  }

  // ── Console sous la fenêtre + bocal à poisson (4,0 ; 0,95 ; −1,78) ──
  {
    const x = new Xf(mb, [4.0, 0, -1.79]);
    x.roundedBox(1.0, 0.05, 0.32, 0.02, C.blanc, { pos: [0, 0.725, 0] });
    for (const sx of [-0.44, 0.44]) x.box(0.05, 0.7, 0.28, C.blanc, { pos: [sx, 0.35, 0] });
    x.box(0.88, 0.03, 0.28, C.blanc, { pos: [0, 0.2, 0] });
    x.cylinder(0.13, 0.15, 0.03, '#C98B5B', { pos: [0, 0.765, 0] }, 14);
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9;
      x.sphere(0.035, [C.rose, C.bleu, C.jaune, C.creme][i % 4] ?? C.creme, { pos: [Math.cos(a) * 0.08, 0.8, Math.sin(a) * 0.06] }, 6, 4);
    }
    x.cylinder(0.008, 0.008, 0.16, C.fane, { pos: [0.06, 0.88, -0.03] }, 4);
    x.sphere(0.03, C.feuillage, { pos: [0.06, 0.97, -0.03], scale: [0.6, 1.4, 0.6] }, 6, 4);
    // petits livres posés sur l'étagère basse
    x.box(0.24, 0.05, 0.18, C.violet, { pos: [-0.2, 0.24, 0] });
    x.box(0.22, 0.05, 0.17, C.moutarde, { pos: [-0.2, 0.29, 0], rot: [0, 0.2, 0] });
  }
  {
    // poisson rouge (tourne dans le bocal, animé par update)
    const fish = new LowBuilder();
    fish.sphere(0.045, '#F28C38', { scale: [1.5, 1, 0.8] }, 10, 8);
    fish.cone(0.04, 0.06, '#F28C38', { pos: [-0.08, 0, 0], rot: [0, 0, Math.PI / 2], scale: [1, 1, 0.3] }, 6);
    fish.sphere(0.01, C.encre, { pos: [0.045, 0.012, 0.025] }, 6, 4);
    fish.sphere(0.01, C.encre, { pos: [0.045, 0.012, -0.025] }, 6, 4);
    const fm = fish.mesh(mat, 'poisson_corps');
    fm.position.set(0.08, 0, 0);
    fm.rotation.y = -Math.PI / 2;
    const g = new THREE.Group();
    g.name = 'poisson';
    g.position.set(4.0, 0.95, -1.78);
    g.add(fm);
    ctx.part('poisson', g);
    const bowl = new LowBuilder();
    bowl.add(new THREE.SphereGeometry(0.2, 18, 12, 0, Math.PI * 2, 0.6, Math.PI - 0.6), '#BDE8F2');
    bowl.torus(0.115, 0.012, '#EAF8FB', { pos: [0, 0.165, 0], rot: [Math.PI / 2, 0, 0] }, Math.PI * 2, 4, 20);
    const bm = bowl.mesh(ctx.mats.glass, 'bocal');
    bm.position.set(4.0, 0.95, -1.78);
    bm.renderOrder = 2;
    ctx.part('bocal', bm);
  }

  // ── Fauteuil de lecture (4,7 ; −1,15), cap −0,45, plaid moutarde ──
  {
    const x = new Xf(mb, [4.7, 0, -1.15], [0, -0.45, 0]);
    for (const sx of [-0.36, 0.36]) for (const sz of [-0.3, 0.3]) x.cylinder(0.035, 0.025, 0.1, C.boisFonce, { pos: [sx, 0.05, sz] }, 6);
    x.roundedBox(0.9, 0.24, 0.78, 0.08, C.sarcelle, { pos: [0, 0.22, 0] });
    x.roundedBox(0.64, 0.1, 0.62, 0.05, '#7CC4BA', { pos: [0, 0.37, 0.05] });
    x.roundedBox(0.9, 0.66, 0.22, 0.1, C.sarcelle, { pos: [0, 0.64, -0.3], rot: [-0.12, 0, 0] });
    x.roundedBox(0.52, 0.4, 0.08, 0.04, '#7CC4BA', { pos: [0, 0.68, -0.17], rot: [-0.12, 0, 0] });
    for (const sx of [-0.4, 0.4]) x.roundedBox(0.15, 0.32, 0.74, 0.07, C.sarcelle, { pos: [sx, 0.48, 0.0] });
    // plaid moutarde sur l'accoudoir droit
    x.roundedBox(0.2, 0.025, 0.56, 0.01, C.moutarde, { pos: [0.4, 0.655, 0.0] });
    x.box(0.025, 0.3, 0.56, C.moutarde, { pos: [0.495, 0.5, 0.0] });
    for (let i = 0; i < 4; i++) x.box(0.03, 0.31, 0.03, '#E3A83E', { pos: [0.5, 0.5, -0.2 + i * 0.13] });
  }
  ctx.shadows.add(4.7, 0.004, -1.12, 0.6, 0.5, 0.22, -0.45);
  ctx.place('place_fauteuil', [4.7, 0.42, -1.1]);

  // ── Guéridon avec tasse ──
  {
    const x = new Xf(mb, [3.92, 0, -1.02]);
    x.cylinder(0.16, 0.18, 0.03, C.boisFonce, { pos: [0, 0.015, 0] }, 12);
    x.cylinder(0.03, 0.03, 0.46, C.bois, { pos: [0, 0.25, 0] }, 8);
    x.cylinder(0.22, 0.22, 0.04, C.bois, { pos: [0, 0.49, 0] }, 18);
    x.cylinder(0.07, 0.07, 0.01, C.creme, { pos: [0.06, 0.515, 0.05] }, 12);
    x.cylinder(0.045, 0.038, 0.07, C.creme, { pos: [0.06, 0.555, 0.05] }, 10);
    x.torus(0.025, 0.008, C.creme, { pos: [0.11, 0.56, 0.05] }, Math.PI * 2, 4, 8);
    x.cylinder(0.04, 0.04, 0.005, '#8C5A3C', { pos: [0.06, 0.588, 0.05] }, 10);
  }
  ctx.shadows.add(3.92, 0.004, -1.02, 0.26, 0.26, 0.18);
  ctx.place('place_gueridon', [3.86, 0.51, -1.08]);

  // ── Lampadaire (5,55 ; 0 ; −1,75) : pied statique, abat-jour = partie « lampadaire » ──
  mb.cylinder(0.16, 0.18, 0.04, C.encre, { pos: [5.55, 0.02, -1.75] }, 14);
  mb.cylinder(0.022, 0.022, 1.45, C.poignee, { pos: [5.55, 0.74, -1.75] }, 6);
  {
    const s = new LowBuilder();
    s.lathe([[0.27, -0.14], [0.14, 0.14]], C.moutarde, {}, 20);
    s.lathe([[0.135, 0.14], [0.265, -0.14]], '#FFE9B0', {}, 20);
    s.torus(0.27, 0.012, C.rouge, { pos: [0, -0.14, 0], rot: [Math.PI / 2, 0, 0] }, Math.PI * 2, 4, 24);
    s.sphere(0.07, '#FFF6D8', { pos: [0, -0.02, 0] }, 10, 8);
    const shade = s.mesh(ctx.mats.lamp, 'lampadaire');
    shade.position.set(5.55, 1.55, -1.75);
    ctx.part('lampadaire', shade);
  }
  ctx.shadows.add(5.55, 0.004, -1.72, 0.25, 0.25, 0.2);

  // ── Tapis rond de jeu (3,2 ; 0,35), anneaux colorés ──
  mb.disc(1.0, C.rose, { pos: [3.2, 0.006, 0.35] }, 40);
  mb.disc(0.78, C.moutarde, { pos: [3.2, 0.009, 0.35] }, 36);
  mb.disc(0.56, C.bleu, { pos: [3.2, 0.012, 0.35] }, 32);
  mb.disc(0.34, C.vert, { pos: [3.2, 0.015, 0.35] }, 28);
  ctx.place('place_tapis', [3.2, 0.02, 0.62]);
  ctx.place('place_tapis_g', [2.72, 0.02, 0.4]);
  ctx.place('place_tapis_d', [3.68, 0.02, 0.4]);

  // ── Coffre à jouets (2,15 ; 1,0), couvercle à pivot arrière (ouvert : rotation.x = −1,9) ──
  {
    const x = new Xf(mb, [2.15, 0, 1.0]);
    x.roundedBox(0.8, 0.46, 0.45, 0.04, C.rouge, { pos: [0, 0.23, 0] });
    x.box(0.82, 0.05, 0.47, '#C8433A', { pos: [0, 0.03, 0] });
    x.extrude(starShape(0.12, 0.055), 0.01, C.jaune, { pos: [0, 0.25, 0.226] });
    for (const sx of [-0.3, 0.3]) x.box(0.06, 0.42, 0.012, C.moutarde, { pos: [sx, 0.24, 0.228] });
  }
  ctx.shadows.add(2.15, 0.004, 1.0, 0.5, 0.32, 0.22);
  {
    const l = new LowBuilder();
    l.roundedBox(0.84, 0.07, 0.47, 0.03, '#C8433A', { pos: [0, 0.035, 0.235] });
    l.roundedBox(0.16, 0.03, 0.05, 0.012, C.moutarde, { pos: [0, 0.02, 0.475] });
    const lid = l.mesh(mat, 'coffre_couvercle');
    lid.position.set(2.15, 0.46, 0.775);
    ctx.part('coffre_couvercle', lid);
  }
  ctx.place('place_coffre', [2.15, 0.3, 1.0]);

  // ── Plante verte ──
  pottedPlant(new Xf(mb, [5.5, 0, 0.5], [0, 0.8, 0], 1.1), 1.0, C.sarcelle);
  ctx.shadows.add(5.5, 0.004, 0.5, 0.35, 0.35, 0.22);

  // ── Cadres ──
  wallFrame(mb, 4.95, 1.62, Z_BACK, 0.28, 0.34, C.boisFonce, '#E8F4FB', 'poisson');
  wallFrame(mb, 5.32, 2.2, Z_BACK, 0.3, 0.26, C.moutarde, '#E8F4FB', 'soleil');

  // ── Porte-fenêtre (2 battants ; ouverts : G rotation.y = −1,5, D = +1,5) ──
  {
    const g = new THREE.Group();
    g.name = 'porte_fenetre';
    const leaf = (sign: 1 | -1, name: string, z: number): THREE.Mesh => {
      const l = new LowBuilder();
      const w = 0.58;
      const zc = (sign * w) / 2;
      l.box(0.05, 1.88, 0.06, C.tranche, { pos: [0, 0.94, sign * 0.03] });
      l.box(0.05, 1.88, 0.06, C.tranche, { pos: [0, 0.94, sign * (w - 0.03)] });
      for (const ry of [0.05, 0.62, 1.25, 1.85]) l.box(0.05, ry < 0.1 ? 0.1 : 0.05, w, C.tranche, { pos: [0, ry, zc] });
      l.box(0.02, 0.45, w - 0.08, C.sarcelle, { pos: [0, 0.32, zc] });
      l.box(0.035, 1.25, 0.025, C.tranche, { pos: [0, 1.24, zc] });
      l.sphere(0.03, C.poignee, { pos: [-0.05, 0.95, sign * (w - 0.07)] }, 8, 6);
      const m = l.mesh(mat, name);
      m.position.set(6.03, 0, z);
      g.add(m);
      ctx.part(name, m);
      return m;
    };
    leaf(1, 'porte_fenetreG', -1.15);
    leaf(-1, 'porte_fenetreD', -0.05);
    ctx.part('porte_fenetre', g);
  }

  // ── Sapin de Noël (visible du 1er décembre au 6 janvier, géré par House.update) ──
  {
    const s = new LowBuilder();
    s.cylinder(0.16, 0.12, 0.22, C.rouge, { pos: [0, 0.11, 0] }, 12);
    s.cylinder(0.05, 0.05, 0.15, C.tronc, { pos: [0, 0.28, 0] }, 6);
    const tiers: [number, number, number][] = [[0.5, 0.55, 0.55], [0.4, 0.5, 0.88], [0.28, 0.45, 1.18]];
    for (const [r, h, y] of tiers) s.cone(r, h, '#4E8F6E', { pos: [0, y, 0] }, 12);
    s.extrude(starShape(0.11, 0.05), 0.03, C.jaune, { pos: [0, 1.5, -0.015] });
    const balls = [C.rouge, C.jaune, C.bleu, C.rose, C.creme, C.rouge, C.violet, C.jaune, C.bleu, C.rouge];
    balls.forEach((c, i) => {
      const t = i / balls.length;
      const y = 0.45 + t * 0.85;
      const r = 0.47 - t * 0.33;
      const a = i * 2.4;
      s.sphere(0.04, c, { pos: [Math.cos(a) * r, y, Math.sin(a) * r * 0.9 + 0.05] }, 8, 6);
    });
    const tree = s.mesh(mat, 'sapin');
    tree.position.set(5.35, 0, 1.25);
    tree.visible = false;
    ctx.part('sapin', tree);
  }

  return { id: 'salon', mb, lampPos: [5.25, 1.45, -1.4] };
}
