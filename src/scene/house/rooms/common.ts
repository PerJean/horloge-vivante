import * as THREE from 'three';
import type { RoomId } from '../../../core/activities/types';
import { MeshBuilder } from '../../MeshBuilder';
import type { V3 } from '../../contracts';
import { ShadowBuilder, wallXY, wallZY, type Hole } from '../build';
import { C } from '../palette';
import { BACK_HOLES } from '../structure';

/** Face intérieure du mur du fond. */
export const Z_BACK = -1.95;
/** Façade ouverte. */
export const Z_FRONT = 2.0;

/** Contexte de construction partagé par les pièces. */
export interface RoomCtx {
  shadows: ShadowBuilder;
  /** Lampes décoratives fusionnées (globes, ampoules) : un seul maillage au matériau « lampes ». */
  lamps: MeshBuilder;
  mats: {
    /** Abat-jour et ampoules : `emissive` piloté par le facteur lampes du ciel. */
    lamp: THREE.Material;
    /** Veilleuse et guirlande : `emissive` piloté par la nuit. */
    night: THREE.Material;
    /** Verre transparent (bocal). */
    glass: THREE.Material;
  };
  /** Ajoute une partie mobile nommée (déjà positionnée en coordonnées monde) et la renvoie. */
  part<T extends THREE.Object3D>(name: string, obj: T): T;
  /** Emplacement nommé (Object3D vide) où poser des objets : parts['place_…']. */
  place(name: string, pos: V3, rotY?: number): THREE.Object3D;
}

export interface RoomResult {
  id: RoomId;
  /** Tout le statique de la pièce (murs peints, sol, mobilier) : 1 maillage. */
  mb: MeshBuilder;
  /** Position de la lampe principale (la lumière ponctuelle mobile s'y place). */
  lampPos: V3;
}

/** Ouvertures du mur du fond comprises dans [x0, x1]. */
export function backHolesIn(x0: number, x1: number, y0: number, y1: number): Hole[] {
  return BACK_HOLES.filter((h) => {
    const hx0 = h.kind === 'circle' ? h.cx - h.r : h.x0;
    const hx1 = h.kind === 'circle' ? h.cx + h.r : h.x1;
    const hy0 = h.kind === 'circle' ? h.cy - h.r : h.y0;
    const hy1 = h.kind === 'circle' ? h.cy + h.r : h.y1;
    return hx0 > x0 && hx1 < x1 && hy0 >= y0 - 1e-6 && hy1 <= y1 + 1e-6;
  });
}

/** Papier peint du mur du fond (couche fine devant le mur), percée des ouvertures de la pièce. */
export function paintBack(mb: MeshBuilder, x0: number, x1: number, y0: number, y1: number, color: THREE.ColorRepresentation): void {
  wallXY(mb, x0, x1, y0 - 0.02, y1, Z_BACK - 0.02, 0.02, color, backHolesIn(x0, x1, y0, y1));
}

/**
 * Papier peint d'un mur de côté / d'une cloison : plan à `x`, du côté `dir` (+1 : face vers +x).
 * Trous exprimés en (z, y).
 */
export function paintSide(
  mb: MeshBuilder,
  x: number,
  dir: 1 | -1,
  y0: number,
  y1: number,
  color: THREE.ColorRepresentation,
  holes: Hole[] = [],
): void {
  const t = 0.015;
  wallZY(mb, Z_BACK, Z_FRONT, y0 - 0.02, y1, dir > 0 ? x : x - t, t, color, holes);
}

/** Lambris / soubassement (bande basse) du mur du fond, avec liteau. */
export function wainscotBack(
  mb: MeshBuilder,
  x0: number,
  x1: number,
  y: number,
  h: number,
  color: THREE.ColorRepresentation,
  trim: THREE.ColorRepresentation,
  skip: [number, number][] = [],
): void {
  for (const [a, b] of splitRange(x0, x1, skip)) {
    mb.box(b - a, h, 0.02, color, { pos: [(a + b) / 2, y + h / 2, Z_BACK + 0.01] });
    mb.box(b - a, 0.04, 0.035, trim, { pos: [(a + b) / 2, y + h, Z_BACK + 0.018] });
  }
}

/** Plinthes le long du mur du fond, en sautant les ouvertures. */
export function plinthBack(mb: MeshBuilder, x0: number, x1: number, y: number, skip: [number, number][] = []): void {
  for (const [a, b] of splitRange(x0, x1, skip)) {
    mb.box(b - a, 0.09, 0.03, C.plinthe, { pos: [(a + b) / 2, y + 0.045, Z_BACK + 0.015] });
  }
}

/** Plinthe le long d'un mur de côté (plan x), du côté dir. */
export function plinthSide(mb: MeshBuilder, x: number, dir: 1 | -1, y: number, skip: [number, number][] = []): void {
  for (const [a, b] of splitRange(Z_BACK, Z_FRONT, skip)) {
    mb.box(0.03, 0.09, b - a, C.plinthe, { pos: [x + dir * 0.015, y + 0.045, (a + b) / 2] });
  }
}

/** Découpe [a, b] en retirant des intervalles. */
export function splitRange(a: number, b: number, skip: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  let cur = a;
  for (const [s0, s1] of [...skip].sort((p, q) => p[0] - q[0])) {
    if (s1 <= cur || s0 >= b) continue;
    if (s0 > cur) out.push([cur, s0]);
    cur = Math.max(cur, s1);
  }
  if (cur < b) out.push([cur, b]);
  return out.filter(([p, q]) => q - p > 0.02);
}

/**
 * Cadre de fenêtre (face intérieure du mur du fond) : chambranle, croisillons, appui.
 * Rectangle x0→x1, y0→y1.
 */
export function windowFrame(
  mb: MeshBuilder,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  frame: THREE.ColorRepresentation = C.tranche,
  cross = true,
): void {
  const z = Z_BACK + 0.02;
  const w = x1 - x0;
  const h = y1 - y0;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const t = 0.07;
  mb.box(w + t * 2, t, 0.05, frame, { pos: [cx, y1 + t / 2, z] });
  mb.box(t, h, 0.05, frame, { pos: [x0 - t / 2, cy, z] });
  mb.box(t, h, 0.05, frame, { pos: [x1 + t / 2, cy, z] });
  // appui de fenêtre
  mb.box(w + 0.28, 0.06, 0.2, frame, { pos: [cx, y0 - 0.03, Z_BACK + 0.08] });
  // embrasure (épaisseur du mur) : peinte en blanc
  mb.box(w, 0.012, 0.2, frame, { pos: [cx, y0 + 0.006, Z_BACK - 0.1] });
  mb.box(w, 0.012, 0.2, frame, { pos: [cx, y1 - 0.006, Z_BACK - 0.1] });
  mb.box(0.012, h, 0.2, frame, { pos: [x0 + 0.006, cy, Z_BACK - 0.1] });
  mb.box(0.012, h, 0.2, frame, { pos: [x1 - 0.006, cy, Z_BACK - 0.1] });
  if (cross) {
    // croisillons (au milieu de l'épaisseur du mur)
    mb.box(0.04, h, 0.04, frame, { pos: [cx, cy, Z_BACK - 0.1] });
    mb.box(w, 0.04, 0.04, frame, { pos: [cx, cy, Z_BACK - 0.1] });
  }
}

/** Cadre rond (hublot) sur le mur du fond. */
export function porthole(mb: MeshBuilder, cx: number, cy: number, r: number, frame: THREE.ColorRepresentation = C.tranche): void {
  mb.torus(r + 0.03, 0.05, frame, { pos: [cx, cy, Z_BACK + 0.02] }, Math.PI * 2, 6, 24);
  mb.add(new THREE.CylinderGeometry(r, r, 0.2, 20, 1, true), frame, { pos: [cx, cy, Z_BACK - 0.1], rot: [Math.PI / 2, 0, 0] });
  mb.box(r * 2, 0.035, 0.035, frame, { pos: [cx, cy, Z_BACK - 0.1] });
  mb.box(0.035, r * 2, 0.035, frame, { pos: [cx, cy, Z_BACK - 0.1] });
}

/** Petit pot de fleurs (sur un appui de fenêtre, une étagère…). */
export function flowerPot(mb: MeshBuilder, x: number, y: number, z: number, flower: THREE.ColorRepresentation, s = 1): void {
  mb.cylinder(0.07 * s, 0.055 * s, 0.11 * s, C.rouge, { pos: [x, y + 0.055 * s, z] }, 10);
  mb.cylinder(0.075 * s, 0.075 * s, 0.025 * s, '#C85A4A', { pos: [x, y + 0.11 * s, z] }, 10);
  mb.sphere(0.075 * s, C.feuillage, { pos: [x, y + 0.17 * s, z], scale: [1.2, 0.8, 1] }, 8, 6);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    mb.sphere(0.035 * s, flower, { pos: [x + Math.cos(a) * 0.06 * s, y + 0.22 * s, z + Math.sin(a) * 0.05 * s] }, 6, 4);
  }
}

/** Pile de petits livres de couleurs (étagère). */
export function bookRow(mb: MeshBuilder, x0: number, y: number, z: number, n: number, seed = 1, depth = 0.22): number {
  const cols = [C.rouge, C.moutarde, C.sarcelle, C.bleu, C.rose, C.violet, C.vert, '#F28C38'];
  let x = x0;
  for (let i = 0; i < n; i++) {
    const k = (i * 7 + seed * 3) % cols.length;
    const w = 0.05 + ((i * 13 + seed) % 5) * 0.008;
    const h = 0.22 + ((i * 11 + seed * 5) % 6) * 0.02;
    const tilt = i % 9 === 8 ? 0.18 : 0;
    mb.box(w, h, depth, cols[k] ?? C.rouge, { pos: [x + w / 2, y + h / 2, z], rot: [0, 0, tilt] });
    // petite bande claire sur le dos
    mb.box(w + 0.002, 0.02, depth * 0.3, '#FFF3DC', { pos: [x + w / 2, y + h * 0.72, z + depth * 0.36], rot: [0, 0, tilt] });
    x += w + 0.006;
  }
  return x;
}

/** Fabrique un maillage de pièce mobile (géométrie centrée sur le pivot) avec un nom. */
export function moverMesh(mb: MeshBuilder, material: THREE.Material, name: string, pos: V3): THREE.Mesh {
  const m = mb.mesh(material, name);
  m.position.set(pos[0], pos[1], pos[2]);
  return m;
}
