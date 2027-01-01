import * as THREE from 'three';
import { MeshBuilder } from '../MeshBuilder';
import { blob, faceted, LowBuilder } from './build';
import { slab } from './garden';
import { C } from './palette';

/**
 * L'ÎLE : terrain d'herbe d'environ 70 × 28 (x −35 → 35, z −15 → 13), rivage de sable, eau calme jusqu'à l'horizon,
 * collines lointaines, arbres, buissons, rochers, fleurs, amorces des chemins.
 *
 * Zones laissées LIBRES et planes pour le village (ajouté par un autre module) :
 *  - école (−25 ; 0 ; −6), cour comprise : x −33 → −16, z −11 → 5 ;
 *  - église (24 ; 0 ; −8), parvis compris : x 17 → 31, z −13 → −3.
 *  - allée de la voiture (scene/route) : x −11,7 → −10,1, z −10 → 6.
 * Aucun arbre dans le couloir de la caméra (x −8 → 8, z 2,2 → 20) ni devant le jardin.
 */

export const ISLAND = { a: 35.5, b: 14.5, cz: -1, n: 3.2 } as const;
/** Hauteur de l'herbe (1 cm sous les planchers de la maison, pour éviter le scintillement). */
export const GRASS_Y = -0.01;

export const FREE_ZONES: readonly { x0: number; x1: number; z0: number; z1: number }[] = [
  { x0: -33, x1: -16, z0: -11, z1: 5 },
  { x0: 17, x1: 31, z0: -13, z1: -3 },
];

/** Rayon de l'île dans la direction θ (super-ellipse ondulée). */
function rimPoint(t: number, scale = 1): [number, number] {
  const { a, b, cz, n } = ISLAND;
  const c = Math.cos(t);
  const s = Math.sin(t);
  const wob = 1 + 0.035 * Math.sin(3 * t + 0.6) + 0.025 * Math.sin(7 * t + 1.3);
  const x = a * Math.sign(c) * Math.pow(Math.abs(c), 2 / n) * wob * scale;
  const z = cz + b * Math.sign(s) * Math.pow(Math.abs(s), 2 / n) * wob * scale;
  return [x, z];
}

const RIM_N = 120;

function rim(scale: number): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i < RIM_N; i++) pts.push(rimPoint((i / RIM_N) * Math.PI * 2, scale));
  return pts;
}

/** Disque plat (dans le plan XZ) suivant un contour, à la hauteur y. */
function flatFromRim(pts: [number, number][], y: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  pts.forEach(([x, z], i) => (i === 0 ? shape.moveTo(x, -z) : shape.lineTo(x, -z)));
  shape.closePath();
  const g = new THREE.ShapeGeometry(shape, 1);
  g.rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  return g;
}

/** Bande entre deux contours (y0 en dedans, y1 au-dehors). */
function band(inner: [number, number][], outer: [number, number][], y0: number, y1: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const n = inner.length;
  for (let i = 0; i < n; i++) {
    const a = inner[i] as [number, number];
    const b = inner[(i + 1) % n] as [number, number];
    const c = outer[i] as [number, number];
    const d = outer[(i + 1) % n] as [number, number];
    pos.push(a[0], y0, a[1], c[0], y1, c[1], b[0], y0, b[1]);
    pos.push(b[0], y0, b[1], c[0], y1, c[1], d[0], y1, d[1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function inZone(x: number, z: number, margin = 0): boolean {
  return FREE_ZONES.some((r) => x > r.x0 - margin && x < r.x1 + margin && z > r.z0 - margin && z < r.z1 + margin);
}

/** Construit l'île (1 maillage, matériau toon coloré par sommets). */
export function buildIsland(): MeshBuilder {
  const mb = new LowBuilder();

  // ── Eau calme jusqu'à l'horizon ──
  mb.add(new THREE.CircleGeometry(175, 48).rotateX(-Math.PI / 2), '#9FD6EA', { pos: [0, -0.42, 0] });
  // écume claire autour du rivage
  mb.add(band(rim(1.045), rim(1.085), -0.395, -0.395), '#DDF3F8');

  // ── Terrain : herbe, rivage de sable, falaise douce ──
  mb.add(flatFromRim(rim(1.0), GRASS_Y), C.herbe);
  mb.add(band(rim(1.0), rim(1.02), GRASS_Y, -0.08), '#C9E3A0');
  mb.add(band(rim(1.02), rim(1.05), -0.08, -0.4), C.sable);
  // taches d'herbe plus claire / plus foncée
  const patches: [number, number, number, string][] = [
    [-12, -5, 3.2, C.herbe2], [9, -8, 3.6, C.herbe3], [-3, 6.5, 2.6, C.herbe3], [14, 7, 3.0, C.herbe2],
    [-14, 8, 2.8, C.herbe2], [3, -11, 3.0, C.herbe2], [30, 4, 2.6, C.herbe3], [-31, -9, 2.4, C.herbe3],
    [19, 2.5, 2.2, C.herbe3], [-9, -12, 2.2, C.herbe3],
  ];
  for (const [x, z, r, c] of patches) {
    mb.add(new THREE.CircleGeometry(r, 14).rotateX(-Math.PI / 2), c, { pos: [x, GRASS_Y + 0.004, z], scale: [1.3, 1, 0.8] });
  }

  // ── Collines au loin, dans la mer (font un horizon doux) ──
  const hills: [number, number, number, number, string][] = [
    [-70, -62, 26, 9, C.colline], [-28, -72, 30, 12, C.colline2], [18, -66, 24, 10, C.colline],
    [62, -60, 28, 11, C.colline2], [95, -30, 22, 8, C.colline], [-100, -25, 24, 8, C.colline2],
  ];
  for (const [x, z, r, h, c] of hills) {
    mb.add(faceted(new THREE.SphereGeometry(r, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2)), c, { pos: [x, -0.45, z], scale: [1, h / r, 0.6] });
    // petits arbres sombres sur la crête
    for (let i = 0; i < 4; i++) {
      const tx = x + (i - 1.5) * r * 0.35;
      const ty = -0.45 + h * Math.sqrt(Math.max(0, 1 - Math.pow((tx - x) / r, 2))) * 0.97;
      blob(mb, 1.6, '#6FAE5E', { pos: [tx, ty + 1.1, z + 2], scale: [1, 1.3, 1] }, 0);
    }
  }

  // ── Arbres (hors du couloir caméra, du jardin et des zones du village) ──
  const trees: [number, number, number, 'rond' | 'sapin'][] = [
    [-8.6, -6.6, 1.0, 'rond'], [-12.8, -8.8, 1.15, 'sapin'], [-7.6, -10.4, 0.9, 'rond'], [-2.8, -8.6, 1.1, 'rond'],
    [2.6, -9.6, 1.25, 'sapin'], [6.2, -7.2, 0.95, 'rond'], [-15.0, -3.6, 0.9, 'rond'], [12.4, -7.8, 1.0, 'sapin'],
    [16.0, -5.6, 0.85, 'rond'], [-11.2, 6.6, 0.95, 'rond'], [-16.5, 9.2, 1.1, 'sapin'], [17.8, 6.2, 1.0, 'rond'],
    [21.5, 3.6, 0.9, 'sapin'], [31.0, 3.0, 1.0, 'rond'], [33.0, -4.5, 0.85, 'sapin'], [-34.0, 1.0, 0.8, 'rond'],
    [-21.0, 7.2, 0.9, 'rond'], [8.6, -11.8, 1.1, 'rond'], [-4.8, -12.6, 1.0, 'sapin'], [26.0, 6.0, 0.9, 'rond'],
  ];
  for (const [x, z, s, kind] of trees) {
    if (inZone(x, z, 0.5)) continue;
    if (kind === 'rond') roundTree(mb, x, z, s);
    else pineTree(mb, x, z, s);
  }

  // ── Buissons et rochers près du rivage ──
  for (let i = 0; i < 34; i++) {
    const t = (i / 34) * Math.PI * 2 + 0.11;
    const [rx, rz] = rimPoint(t, 0.9);
    if (rz > 2 && Math.abs(rx) < 16) continue; // devant la maison et le jardin : vue dégagée
    if (inZone(rx, rz, 1)) continue;
    if (i % 3 === 0) blob(mb, 0.55 + (i % 4) * 0.08, '#D9D2C3', { pos: [rx, 0.1, rz], scale: [1.3, 0.6, 1] }, 0);
    else blob(mb, 0.6 + (i % 3) * 0.15, i % 2 ? C.feuillage : C.feuillage3, { pos: [rx, 0.3, rz], scale: [1.3, 0.8, 1] }, 1);
  }

  // ── Touffes de fleurs dans l'herbe (hors couloir caméra) ──
  const cols = [C.fleurRose, C.fleurJaune, C.fleurBlanche, C.fleurViolette];
  for (let i = 0; i < 70; i++) {
    const x = ((i * 37.7) % 66) - 33;
    const z = ((i * 19.3) % 24) - 13;
    if (Math.abs(x) < 15 && z > -4.5 && z < 4) continue; // maison et jardin
    if (Math.abs(x) < 9 && z > 2) continue; // couloir caméra
    if (inZone(x, z, 0.5)) continue;
    const [ex, ez] = rimPoint(Math.atan2((z - ISLAND.cz) / ISLAND.b, x / ISLAND.a), 0.93);
    if (Math.hypot(x / ISLAND.a, (z - ISLAND.cz) / ISLAND.b) > Math.hypot(ex / ISLAND.a, (ez - ISLAND.cz) / ISLAND.b)) continue;
    mb.sphere(0.09, cols[i % cols.length] ?? C.fleurRose, { pos: [x, 0.08, z], scale: [1, 0.6, 1] }, 6, 4);
    mb.sphere(0.07, C.feuillage, { pos: [x + 0.08, 0.04, z + 0.05], scale: [1, 0.5, 1] }, 6, 4);
  }

  // ── Amorces des chemins (le reste est posé avec le village) ──
  // vers l'école : porte d'entrée (−6,4 ; −0,3) → (−8,2 ; 1,0) → (−11,5 ; 1,7)
  const ecole: [number, number][] = [[-6.75, -0.25], [-7.45, 0.3], [-8.2, 0.95], [-9.0, 1.3], [-9.85, 1.5], [-10.7, 1.65], [-11.5, 1.75]];
  for (const [x, z] of ecole) slab(mb, x, z);
  // vers l'église : portillon (14,2 ; 0,5) → (16,6 ; −0,4)
  const eglise: [number, number][] = [[15.4, 0.35], [16.15, 0.0], [16.9, -0.35]];
  for (const [x, z] of eglise) slab(mb, x, z);

  return mb;
}

function roundTree(mb: MeshBuilder, x: number, z: number, s: number): void {
  mb.cylinder(0.14 * s, 0.2 * s, 1.5 * s, C.tronc, { pos: [x, 0.75 * s, z] }, 7);
  mb.add(faceted(new THREE.IcosahedronGeometry(1.0 * s, 1)), (Math.round(x) % 2) ? C.feuillage : C.feuillage2, {
    pos: [x, 2.05 * s, z],
    scale: [1, 0.9, 1],
  });
  mb.add(faceted(new THREE.IcosahedronGeometry(0.62 * s, 0)), C.feuillage3, { pos: [x + 0.55 * s, 1.75 * s, z + 0.3 * s] });
}

function pineTree(mb: MeshBuilder, x: number, z: number, s: number): void {
  mb.cylinder(0.12 * s, 0.16 * s, 0.7 * s, C.tronc, { pos: [x, 0.35 * s, z] }, 6);
  const tiers: [number, number, number][] = [[1.0, 1.3, 1.2], [0.78, 1.1, 1.9], [0.52, 0.9, 2.55]];
  for (const [r, h, y] of tiers) {
    mb.add(faceted(new THREE.ConeGeometry(r * s, h * s, 7)), '#4E9A5E', { pos: [x, y * s, z] });
  }
}
