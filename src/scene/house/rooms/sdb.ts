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

/** Sol de l'étage. */
export const SDB_Y = 2.8;
const Y = SDB_Y;

/**
 * La baignoire : centre (x, z), demi-longueur et demi-profondeur extérieures, hauteurs au-dessus du sol de
 * l'étage. Le bain (scene/stages/bain.ts) y place sa mousse : changer ces nombres déplace tout ensemble.
 */
export const BAIGNOIRE = { x: -3.55, z: -1.53, px: 0.78, pz: 0.42, bord: 0.57, bourrelet: 0.045, eau: 0.53 } as const;
/** Place du canard qui flotte (par rapport au centre de la baignoire, hauteur au-dessus du sol de l'étage). */
export const CANARD_POS: readonly [number, number, number] = [0.5, 0.59, 0.14];

/** Contour de la baignoire (rectangle très arrondi) à l'angle `a`, pour des demi-axes px × pz. */
function contour(a: number, px: number, pz: number): [number, number] {
  const n = 2 / 3.4;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [px * Math.sign(c) * Math.abs(c) ** n, pz * Math.sign(s) * Math.abs(s) ** n];
}

/** Paroi de la baignoire : un profil (retrait, hauteur) promené le long du contour. Le profil monte à l'extérieur. */
function cuve(profil: readonly (readonly [number, number])[], retrait = 0, seg = 36): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const m = profil.length;
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    for (const [d, y] of profil) {
      const [x, z] = contour(a, BAIGNOIRE.px + d + retrait, BAIGNOIRE.pz + d + retrait);
      pos.push(x, y, z);
    }
  }
  for (let i = 0; i < seg; i++) {
    const i1 = (i + 1) % seg;
    for (let j = 0; j < m - 1; j++) {
      const a = i * m + j;
      const b = i1 * m + j;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Surface de l'eau (à plat, centrée). */
function nappeEau(seg = 36): THREE.BufferGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < seg; i++) {
    const [x, z] = contour((i / seg) * Math.PI * 2, BAIGNOIRE.px - 0.03, BAIGNOIRE.pz - 0.03);
    if (i === 0) s.moveTo(x, z);
    else s.lineTo(x, z);
  }
  s.closePath();
  const g = new THREE.ShapeGeometry(s, 1);
  g.rotateX(-Math.PI / 2);
  return g;
}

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

  // ── Baignoire ancienne (rose, bord roulé blanc, pieds dorés) : voir BAIGNOIRE ci-dessus ──
  {
    const B = BAIGNOIRE;
    const x = new Xf(mb, [B.x, Y, B.z]);
    // Cuve rose, évasée vers le haut
    x.add(cuve([[-0.2, 0.09], [-0.1, 0.1], [-0.045, 0.17], [-0.018, 0.3], [-0.006, 0.44], [0, B.bord - 0.03]]), C.rose);
    x.add(cuve([[0.004, 0.3], [0.014, 0.315], [0.016, 0.335], [0.008, 0.35]], -0.014), '#FFE3EA');
    // Bord roulé blanc, puis l'intérieur jusqu'à l'eau
    const r = B.bourrelet;
    x.add(cuve([[0, B.bord - r], [r * 0.75, B.bord - r * 0.65], [r, B.bord], [r * 0.7, B.bord + r * 0.7], [0, B.bord + r], [-r * 0.8, B.bord + r * 0.6], [-r, B.bord], [-r, B.eau - 0.02]]), '#FFFFFF');
    x.add(nappeEau(), '#8AD3EC', { pos: [0, B.eau, 0] });
    for (const sx of [-0.52, 0.52]) {
      for (const sz of [-0.24, 0.27]) {
        x.sphere(0.055, C.poignee, { pos: [sx, 0.045, sz], scale: [1, 0.85, 1] }, 8, 6);
        x.cone(0.05, 0.1, C.poignee, { pos: [sx * 0.97, 0.11, sz * 0.95] }, 8);
      }
    }
    // Robinetterie au bout droit : col de cygne, robinets rouge et bleu, berceau de la douchette
    const rx = 0.6;
    const rz = -B.pz + 0.01;
    const haut = B.bord + r;
    x.cylinder(0.026, 0.03, 0.2, '#D9E3EA', { pos: [rx, haut + 0.08, rz] }, 10);
    x.torus(0.065, 0.021, '#D9E3EA', { pos: [rx - 0.065, haut + 0.18, rz + 0.02], rot: [0, 0.25, 0] }, Math.PI, 6, 10);
    x.cylinder(0.024, 0.024, 0.04, '#D9E3EA', { pos: [rx - 0.128, haut + 0.165, rz + 0.036] }, 8);
    for (const [dx, col] of [[-0.1, C.rouge], [0.1, C.bleu]] as const) {
      x.cylinder(0.014, 0.014, 0.07, '#D9E3EA', { pos: [rx + dx, haut + 0.03, rz] }, 6);
      x.sphere(0.034, col, { pos: [rx + dx, haut + 0.075, rz] }, 8, 6);
    }
    // Flacons sur le bord du fond
    x.cylinder(0.055, 0.055, 0.17, C.violet, { pos: [-0.47, haut + 0.08, rz + 0.005] }, 12);
    x.cylinder(0.056, 0.056, 0.06, '#FFF3DC', { pos: [-0.47, haut + 0.08, rz + 0.005] }, 12);
    x.cylinder(0.026, 0.026, 0.04, '#FFFFFF', { pos: [-0.47, haut + 0.185, rz + 0.005] }, 8);
    x.cylinder(0.043, 0.043, 0.13, C.sarcelle, { pos: [-0.33, haut + 0.06, rz + 0.005] }, 12);
    x.sphere(0.03, C.jaune, { pos: [-0.33, haut + 0.14, rz + 0.005] }, 8, 6);
  }
  ctx.shadows.add(BAIGNOIRE.x, Y + 0.004, BAIGNOIRE.z + 0.02, 0.85, 0.46, 0.2);
  {
    // Un peu de mousse dans la baignoire quand personne ne se baigne (le bain la remplace par la sienne).
    const m = new LowBuilder();
    for (let i = 0; i < 9; i++) {
      const a = i * 2.1;
      m.sphere(0.07 + (i % 3) * 0.02, '#FFFFFF', { pos: [-0.5 + (i / 8) * 0.8, 0, Math.sin(a) * 0.18], scale: [1, 0.6, 1] }, 8, 6);
    }
    const mousse = m.mesh(mat, 'mousse_bain');
    mousse.position.set(BAIGNOIRE.x, Y + BAIGNOIRE.eau + 0.01, BAIGNOIRE.z);
    ctx.part('mousse_bain', mousse);
  }
  {
    // Canard jaune qui flotte. « canard » se balance tout seul (House.update), « canard_flot » le porte :
    // c'est lui que le bain déplace (poussé, plongé, lancé en l'air).
    const d = new LowBuilder();
    d.sphere(0.09, C.jaune, { scale: [1.2, 0.78, 0.95] }, 14, 9);
    d.cone(0.05, 0.1, C.jaune, { pos: [-0.105, 0.045, 0], rot: [0, 0, 0.9], scale: [1, 1, 0.8] }, 8);
    for (const sz of [-1, 1]) d.sphere(0.045, '#F7BE3C', { pos: [-0.01, 0.02, sz * 0.072], scale: [1.3, 0.75, 0.45], rot: [0, 0, 0.25] }, 10, 6);
    d.sphere(0.064, C.jaune, { pos: [0.055, 0.098, 0] }, 14, 9);
    d.sphere(0.02, C.jaune, { pos: [0.04, 0.165, 0], scale: [0.8, 1.2, 0.6] }, 6, 5);
    d.sphere(0.03, '#F28C38', { pos: [0.12, 0.088, 0], scale: [1.1, 0.5, 1] }, 10, 6);
    for (const sz of [-1, 1]) {
      d.sphere(0.0135, C.encre, { pos: [0.098, 0.115, sz * 0.038] }, 8, 6);
      d.sphere(0.0045, '#FFFFFF', { pos: [0.107, 0.12, sz * 0.042] }, 5, 4);
    }
    const duck = d.mesh(mat, 'canard');
    duck.rotation.y = -0.65; // de trois quarts vers nous : on voit ses yeux et son bec
    const flot = new THREE.Group();
    flot.position.set(BAIGNOIRE.x + CANARD_POS[0], Y + CANARD_POS[1], BAIGNOIRE.z + CANARD_POS[2]);
    flot.add(duck);
    ctx.part('canard_flot', flot);
    ctx.part('canard', duck);
  }
  ctx.place('place_bain', [BAIGNOIRE.x, Y + BAIGNOIRE.eau, BAIGNOIRE.z]);
  // Éponge sur le bord, devant à gauche ; douchette couchée au bout droit, reliée au robinet par son flexible.
  const dessus = Y + BAIGNOIRE.bord + BAIGNOIRE.bourrelet;
  ctx.place('place_eponge', [BAIGNOIRE.x - 0.5, dessus + 0.042, BAIGNOIRE.z + 0.385]);
  ctx.place('place_douchette', [BAIGNOIRE.x + 0.66, dessus + 0.03, BAIGNOIRE.z - 0.06]);
  ctx.place('place_robinet', [BAIGNOIRE.x + 0.6, dessus + 0.02, BAIGNOIRE.z - 0.37]);
  {
    const f = new LowBuilder();
    const c = new THREE.CubicBezierCurve3(
      new THREE.Vector3(0.6, 0.02, -0.37),
      new THREE.Vector3(0.63, -0.04, -0.21),
      new THREE.Vector3(0.42, -0.06, -0.1),
      new THREE.Vector3(0.575, 0.03, -0.06),
    );
    f.add(new THREE.TubeGeometry(c, 14, 0.0155, 6), '#C9D5DE');
    const flex = f.mesh(mat, 'flexible');
    flex.position.set(BAIGNOIRE.x, dessus, BAIGNOIRE.z);
    ctx.part('flexible', flex);
  }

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
