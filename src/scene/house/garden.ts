import * as THREE from 'three';
import { MeshBuilder } from '../MeshBuilder';
import { Xf, blob, faceted, LowBuilder } from './build';
import type { RoomCtx } from './rooms/common';
import { C } from './palette';

/**
 * JARDIN (x 6,3 → 14,2 ; z −4 → 3,5) : terrasse devant la porte-fenêtre, portique avec balançoire (pivot animable),
 * bac à sable, potager avec carottes, pommier avec nichoir, haie, clôture et portillon, fleurs.
 * Tout le statique est fusionné dans un seul maillage (matériau « jardin »).
 */

/** Pivot de la balançoire (barre du portique) ; le siège pend 1,55 plus bas (assise à y 0,45). */
export const SWING_PIVOT: [number, number, number] = [9.0, 2.0, -1.6];
export const SWING_ROPE = 1.55;
/** Potager : centre et rangs de carottes (x de chaque carotte, z de chaque rang). */
export const POTAGER = { x: 12.3, z: 0.8, w: 2.0, d: 1.2 } as const;
export const CARROT_ROWS_Z = [0.45, 0.8, 1.15] as const;
export const CARROT_COLS_X = [11.65, 12.08, 12.52, 12.95] as const;

export function buildGarden(ctx: RoomCtx, mat: THREE.Material): MeshBuilder {
  const mb = new LowBuilder();

  // ── Terrasse en bois devant la porte-fenêtre ──
  {
    const x = new Xf(mb, [6.95, 0, -0.6]);
    for (let i = 0; i < 5; i++) x.box(0.2, 0.06, 1.5, i % 2 ? C.boisClair : '#E3C29A', { pos: [-0.42 + i * 0.21, 0.03, 0] });
    x.box(1.05, 0.03, 1.55, C.boisFonce, { pos: [0, 0.005, 0] });
  }

  // ── Portique (deux A en bois) + barre ──
  {
    const [px, py, pz] = SWING_PIVOT;
    const legs = (lx: number) => {
      for (const sz of [-1, 1]) {
        mb.cylinder(0.06, 0.07, 2.25, C.bois, { pos: [lx, 1.05, pz + sz * 0.42], rot: [sz * 0.36, 0, 0] }, 8);
      }
      mb.box(0.08, 0.08, 0.7, C.boisFonce, { pos: [lx, 0.75, pz] });
    };
    legs(px - 1.05);
    legs(px + 1.05);
    mb.cylinder(0.065, 0.065, 2.4, C.boisFonce, { pos: [px, py + 0.06, pz], rot: [0, 0, Math.PI / 2] }, 10);
    for (const sx of [-1.2, 1.2]) mb.sphere(0.09, C.rouge, { pos: [px + sx, py + 0.06, pz] }, 10, 8);
    ctx.shadows.add(px, 0.005, pz, 1.3, 0.55, 0.16);
  }

  // ── Bac à sable (8,2 ; 1,4), 1,2 × 1,2, seau et pelle ──
  {
    const x = new Xf(mb, [8.2, 0, 1.4]);
    const W = 1.3;
    for (const [sx, sz, rw, rd] of [[0, -W / 2, W + 0.12, 0.12], [0, W / 2, W + 0.12, 0.12], [-W / 2, 0, 0.12, W], [W / 2, 0, 0.12, W]] as const) {
      x.roundedBox(rw, 0.2, rd, 0.03, C.sarcelle, { pos: [sx, 0.1, sz] });
    }
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      x.box(0.16, 0.04, 0.16, C.moutarde, { pos: [(sx * W) / 2, 0.215, (sz * W) / 2] });
    }
    x.box(W - 0.06, 0.1, W - 0.06, C.sable, { pos: [0, 0.05, 0] });
    // petits tas de sable et château
    x.dome(0.22, '#EBD08F', { pos: [-0.25, 0.1, 0.2], scale: [1, 0.5, 1] }, 12, 5);
    x.cylinder(0.08, 0.1, 0.14, '#E5C77F', { pos: [0.28, 0.17, -0.2] }, 8);
    x.cone(0.08, 0.08, '#E5C77F', { pos: [0.28, 0.28, -0.2] }, 8);
    // seau rouge et pelle jaune
    x.cylinder(0.11, 0.08, 0.16, C.rouge, { pos: [0.35, 0.18, 0.3] }, 12);
    x.torus(0.1, 0.008, C.jaune, { pos: [0.35, 0.28, 0.3], rot: [0, 0, 0] }, Math.PI, 3, 10);
    x.box(0.03, 0.02, 0.3, C.jaune, { pos: [-0.2, 0.12, -0.3], rot: [0, 0.5, 0] });
    x.roundedBox(0.1, 0.02, 0.12, 0.01, C.jaune, { pos: [-0.12, 0.12, -0.42], rot: [0, 0.5, 0] });
  }
  ctx.shadows.add(8.2, 0.005, 1.4, 0.9, 0.9, 0.14);

  // ── Potager (12,3 ; 0,8), 2,0 × 1,2 : 3 rangs de carottes, 2 salades ──
  {
    const { x: cx, z: cz, w, d } = POTAGER;
    mb.roundedBox(w + 0.16, 0.18, d + 0.16, 0.04, C.bois, { pos: [cx, 0.09, cz] });
    mb.box(w, 0.06, d, C.terre, { pos: [cx, 0.17, cz] });
    for (const rz of CARROT_ROWS_Z) {
      mb.box(w - 0.1, 0.05, 0.16, '#6A4530', { pos: [cx, 0.21, rz] });
      for (const rx of CARROT_COLS_X) {
        // la carotte « objet » (12,52 ; 0,8) est construite à part : on laisse son emplacement vide
        if (Math.abs(rx - 12.52) < 0.01 && Math.abs(rz - 0.8) < 0.01) continue;
        carrotTop(mb, rx, 0.23, rz);
      }
    }
    // 2 salades au bout
    for (const sz of [0.5, 1.1]) {
      const sx = cx + w / 2 - 0.12;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        mb.sphere(0.09, i % 2 ? '#9ED07F' : '#B8E08F', { pos: [sx + Math.cos(a) * 0.06, 0.28, sz + Math.sin(a) * 0.06], scale: [1, 0.6, 1] }, 8, 5);
      }
      mb.sphere(0.08, '#C9EAA0', { pos: [sx, 0.32, sz] }, 8, 6);
    }
    // petit panneau « carotte »
    mb.cylinder(0.015, 0.015, 0.5, C.boisFonce, { pos: [cx - w / 2 - 0.15, 0.25, cz + d / 2 + 0.05] }, 5);
    mb.roundedBox(0.3, 0.2, 0.03, 0.02, C.boisClair, { pos: [cx - w / 2 - 0.15, 0.5, cz + d / 2 + 0.06] });
    mb.cone(0.04, 0.14, C.carotte, { pos: [cx - w / 2 - 0.15, 0.5, cz + d / 2 + 0.085], rot: [0, 0, -Math.PI / 2 - 0.3], scale: [1, 1, 0.3] }, 6);
  }
  ctx.shadows.add(12.3, 0.005, 0.8, 1.25, 0.8, 0.14);

  // ── Pommier (10,8 ; −2,4), tronc 2,4, houppier de 3 icosaèdres, nichoir ──
  {
    const x = new Xf(mb, [10.8, 0, -2.4]);
    x.cylinder(0.16, 0.24, 2.1, C.tronc, { pos: [0, 1.05, 0] }, 9);
    x.cylinder(0.07, 0.1, 0.9, C.tronc, { pos: [0.35, 1.9, 0.1], rot: [0, 0, -0.7] }, 6);
    x.cylinder(0.07, 0.1, 0.8, C.tronc, { pos: [-0.32, 2.0, 0.0], rot: [0.1, 0, 0.6] }, 6);
    x.add(faceted(new THREE.IcosahedronGeometry(1.15, 1)), C.feuillage, { pos: [0, 2.9, 0], scale: [1.1, 0.85, 1] });
    x.add(faceted(new THREE.IcosahedronGeometry(0.85, 1)), C.feuillage2, { pos: [-0.85, 2.5, 0.25], scale: [1, 0.85, 1] });
    x.add(faceted(new THREE.IcosahedronGeometry(0.8, 1)), C.feuillage3, { pos: [0.9, 2.55, 0.2], scale: [1, 0.85, 1] });
    const apples: [number, number, number][] = [[0.5, 2.4, 0.75], [-0.4, 2.9, 0.95], [0.1, 3.4, 0.85], [-1.1, 2.3, 0.75], [1.2, 2.8, 0.6], [0.8, 3.1, 0.75]];
    for (const p of apples) x.sphere(0.09, C.rouge, { pos: p }, 8, 6);
    // nichoir
    x.box(0.24, 0.26, 0.22, C.bleu, { pos: [0, 1.55, 0.25] });
    x.box(0.2, 0.03, 0.3, C.rouge, { pos: [-0.07, 1.72, 0.25], rot: [0, 0, 0.6] });
    x.box(0.2, 0.03, 0.3, C.rouge, { pos: [0.07, 1.72, 0.25], rot: [0, 0, -0.6] });
    x.cylinder(0.045, 0.045, 0.02, C.encre, { pos: [0, 1.57, 0.365], rot: [Math.PI / 2, 0, 0] }, 10);
  }
  ctx.shadows.add(10.8, 0.005, -2.3, 1.5, 1.2, 0.18);

  // ── Haie au fond (z −3,8), clôture blanche à droite avec le portillon (x 14,2 ; z 0 → 1) ──
  for (let x = 6.6; x < 14.2; x += 0.62) {
    blob(mb, 0.42, (Math.round(x * 3) % 2) ? C.feuillage : C.feuillage3, { pos: [x, 0.38, -3.85], scale: [1, 0.95, 0.8] }, 1);
  }
  for (let z = -3.6; z < 3.3; z += 0.3) {
    if (z > -0.05 && z < 1.05) continue; // portillon
    picket(mb, 14.2, z);
  }
  for (const [z0, z1] of [[-3.6, -0.05], [1.05, 3.3]] as const) {
    for (const y of [0.22, 0.5]) mb.box(0.04, 0.06, z1 - z0, '#FFFFFF', { pos: [14.15, y, (z0 + z1) / 2] });
  }
  // poteaux du portillon
  for (const z of [-0.05, 1.05]) {
    mb.box(0.12, 0.85, 0.12, '#FFFFFF', { pos: [14.2, 0.425, z] });
    mb.sphere(0.08, C.moutarde, { pos: [14.2, 0.9, z] }, 8, 6);
  }
  // clôture avant basse, à droite seulement (le devant reste ouvert vers la caméra)
  for (let x = 12.6; x < 14.2; x += 0.3) picketX(mb, x, 3.3);
  for (const y of [0.22, 0.5]) mb.box(1.6, 0.06, 0.04, '#FFFFFF', { pos: [13.4, y, 3.25] });

  // ── Fleurs le long de la maison et de la haie ──
  const flowerCols = [C.fleurRose, C.fleurJaune, C.fleurBlanche, C.fleurViolette, C.rouge];
  let k = 0;
  for (let x = 6.6; x < 14.0; x += 0.45) {
    if (x > 8.2 && x < 9.8) continue; // derrière le portique
    flower(mb, x + Math.sin(x * 7) * 0.1, -3.25 + Math.cos(x * 5) * 0.12, flowerCols[k++ % flowerCols.length] ?? C.fleurRose);
  }
  for (let z = -1.9; z < 3.2; z += 0.42) {
    if (z > -1.3 && z < 0.1) continue; // terrasse
    flower(mb, 6.5 + Math.sin(z * 9) * 0.06, z, flowerCols[k++ % flowerCols.length] ?? C.fleurJaune);
  }
  for (let z = 1.6; z < 3.1; z += 0.4) flower(mb, 13.7 + Math.sin(z * 5) * 0.12, z, flowerCols[k++ % flowerCols.length] ?? C.fleurRose);

  // ── Petit chemin de dalles : terrasse → portillon (amorce du chemin de l'église) ──
  const slabs: [number, number][] = [[7.7, -0.35], [8.5, -0.2], [9.3, -0.2], [10.1, -0.28], [10.9, -0.42], [11.7, -0.48], [12.5, -0.45], [13.3, -0.25], [13.85, 0.2], [14.6, 0.5]];
  for (const [sx, sz] of slabs) slab(mb, sx, sz);

  // ── Boîte aux lettres devant la maison (−7,3 ; 1,6) ──
  {
    const x = new Xf(mb, [-7.3, 0, 1.6], [0, 0.4, 0]);
    x.cylinder(0.04, 0.05, 0.9, C.boisFonce, { pos: [0, 0.45, 0] }, 6);
    x.roundedBox(0.3, 0.26, 0.42, 0.08, C.moutarde, { pos: [0, 1.0, 0] });
    x.box(0.02, 0.14, 0.03, C.rouge, { pos: [0.16, 1.12, -0.1] });
    x.box(0.02, 0.05, 0.12, C.rouge, { pos: [0.16, 1.19, -0.05] });
  }
  ctx.shadows.add(-7.3, 0.005, 1.6, 0.25, 0.25, 0.16);

  void mat;
  return mb;
}

function carrotTop(mb: MeshBuilder, x: number, y: number, z: number): void {
  mb.cone(0.055, 0.1, C.carotte, { pos: [x, y + 0.02, z], rot: [Math.PI, 0, 0] }, 7);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    mb.cone(0.03, 0.2, C.fane, { pos: [x + Math.cos(a) * 0.03, y + 0.15, z + Math.sin(a) * 0.03], rot: [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35] }, 4);
  }
}

function picket(mb: MeshBuilder, x: number, z: number): void {
  mb.box(0.04, 0.6, 0.1, '#FFFFFF', { pos: [x, 0.3, z] });
  mb.cone(0.07, 0.1, '#FFFFFF', { pos: [x, 0.65, z], rot: [0, Math.PI / 4, 0], scale: [0.4, 1, 1] }, 4);
}

function picketX(mb: MeshBuilder, x: number, z: number): void {
  mb.box(0.1, 0.6, 0.04, '#FFFFFF', { pos: [x, 0.3, z] });
  mb.cone(0.07, 0.1, '#FFFFFF', { pos: [x, 0.65, z], rot: [0, Math.PI / 4, 0], scale: [1, 1, 0.4] }, 4);
}

function flower(mb: MeshBuilder, x: number, z: number, color: THREE.ColorRepresentation): void {
  // économe : tige (3 faces), feuille et corolle en icosaèdres aplatis, cœur jaune
  mb.cylinder(0.012, 0.012, 0.26, C.fane, { pos: [x, 0.13, z] }, 3);
  mb.add(new THREE.IcosahedronGeometry(0.05, 0), C.feuillage, { pos: [x - 0.04, 0.05, z], scale: [1, 0.5, 0.7] });
  mb.add(new THREE.IcosahedronGeometry(0.075, 0), color, { pos: [x, 0.28, z], rot: [0.3, x, 0], scale: [1, 0.55, 1] });
  mb.add(new THREE.OctahedronGeometry(0.03, 0), C.jaune, { pos: [x, 0.31, z + 0.01] });
}

/** Dalle de chemin (heptagone aplati). */
export function slab(mb: MeshBuilder, x: number, z: number, r = 0.33): void {
  mb.cylinder(r, r, 0.04, C.dalle, { pos: [x, 0.0, z], rot: [0, x * 1.3, 0] }, 7);
}

/**
 * Balançoire : pivot (partie « balancoire », rotation.x = balancement) et siège (partie « balancoire_siege »,
 * repère où l'on attache root du lapin : origine = dessus de l'assise).
 */
export function buildSwing(mat: THREE.Material): { pivot: THREE.Group; seat: THREE.Object3D } {
  const pivot = new THREE.Group();
  pivot.name = 'balancoire';
  pivot.position.set(...SWING_PIVOT);
  const m = new LowBuilder();
  // Cordes assez écartées pour que sa grosse tête passe entre elles.
  for (const sx of [-0.4, 0.4]) {
    m.cylinder(0.018, 0.018, SWING_ROPE - 0.04, '#E8DCC8', { pos: [sx, -(SWING_ROPE - 0.04) / 2, 0] }, 5);
    m.torus(0.035, 0.012, C.encre, { pos: [sx, 0, 0], rot: [0, Math.PI / 2, 0] }, Math.PI * 2, 4, 8);
  }
  m.roundedBox(0.98, 0.06, 0.3, 0.025, C.rouge, { pos: [0, -SWING_ROPE - 0.03, 0] });
  m.roundedBox(0.89, 0.02, 0.24, 0.01, '#F08A7E', { pos: [0, -SWING_ROPE + 0.002, 0] });
  const mesh = m.mesh(mat, 'balancoire_corps');
  pivot.add(mesh);
  const seat = new THREE.Object3D();
  seat.name = 'balancoire_siege';
  seat.position.set(0, -SWING_ROPE, 0);
  pivot.add(seat);
  return { pivot, seat };
}

/** Portillon (charnière côté z 1,05 ; ouvert : rotation.y = −1,3). */
export function buildGate(mat: THREE.Material): THREE.Mesh {
  const m = new LowBuilder();
  const w = 1.0;
  for (let i = 0; i < 4; i++) {
    const z = -0.12 - i * 0.25;
    m.box(0.04, 0.55, 0.09, '#FFFFFF', { pos: [0, 0.32, z] });
    m.cone(0.06, 0.08, '#FFFFFF', { pos: [0, 0.63, z], rot: [0, Math.PI / 4, 0], scale: [0.4, 1, 1] }, 4);
  }
  for (const y of [0.18, 0.46]) m.box(0.05, 0.06, w - 0.08, '#FFFFFF', { pos: [0, y, -w / 2] });
  m.box(0.05, 0.06, 1.02, '#FFFFFF', { pos: [0, 0.32, -w / 2], rot: [0.46, 0, 0] });
  m.sphere(0.035, C.poignee, { pos: [0.04, 0.42, -w + 0.1] }, 8, 6);
  const gate = m.mesh(mat, 'portillon');
  gate.position.set(14.2, 0, 1.0);
  return gate;
}
