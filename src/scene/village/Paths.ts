import * as THREE from 'three';
import { MeshBuilder } from '../MeshBuilder';
import { toon } from '../materials';
import { mulberry32 } from '../../core/rng';
import { V } from './palette';
import { AMORCE_END, CAMERA_CORRIDOR, CHURCH, CHURCH_SITE, GATE_WORLD, P_ECOLE, P_EGLISE, PARVIS_WORLD, toLocal, type V3 } from './layout';
import { named, type VillageMats } from './common';

/**
 * LES CHEMINS du village : dalles heptagonales instanciées le long de P_ECOLE et P_EGLISE (Catmull-Rom
 * centripète), quelques touffes de fleurs et deux panneaux de bois (vers l'école, vers l'église).
 *
 * Les dalles commencent après les amorces déjà posées par la maison (scene/house/island.ts et le jardin)
 * et s'arrêtent devant le portail de l'école et le parvis de l'église (dallés par les bâtiments).
 *
 * Le lapin suit `villagePaths()` : points espacés d'environ 0,5 u, de la maison vers le village.
 * Maillages : dalles (1 InstancedMesh) | fleurs + panneaux (1) = 2 draw calls.
 */

export interface VillagePaths {
  /** ent.porte (dans l'entrée) → seuil → … → portail → eco.portail. */
  readonly ecole: readonly V3[];
  /** portillon du jardin (côté jardin) → … → parvis → 2 marches → egl.porte. */
  readonly eglise: readonly V3[];
}

/** Pas d'échantillonnage des chemins suivis par le lapin. */
export const PATH_STEP = 0.5;
/** Espacement des dalles (comme les amorces de l'île). */
const SLAB_STEP = 0.8;

/** Courbe d'un chemin (Catmull-Rom centripète : pas de boucle dans les virages serrés). */
export function pathCurve(ctrl: readonly V3[]): THREE.CatmullRomCurve3 {
  return new THREE.CatmullRomCurve3(
    ctrl.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
    false,
    'centripetal',
  );
}

/**
 * Points régulièrement espacés (≈ `step`) le long de la courbe, bouts compris. La hauteur est bornée à
 * celle des points de contrôle : la spline « déborde » un peu sous le sol avant une marche (y < 0).
 */
export function samplePath(ctrl: readonly V3[], step = PATH_STEP): V3[] {
  const curve = pathCurve(ctrl);
  const n = Math.max(1, Math.ceil(curve.getLength() / step));
  let yMin = Infinity;
  let yMax = -Infinity;
  for (const c of ctrl) {
    yMin = Math.min(yMin, c[1]);
    yMax = Math.max(yMax, c[1]);
  }
  return curve
    .getSpacedPoints(n)
    .map((p) => [round3(p.x), round3(Math.min(yMax, Math.max(yMin, p.y))), round3(p.z)] as V3);
}

const round3 = (v: number): number => Math.round(v * 1000) / 1000;

let cache: VillagePaths | null = null;

/** Les deux chemins échantillonnés (calculés une seule fois). */
export function villagePaths(): VillagePaths {
  cache ??= { ecole: samplePath(P_ECOLE), eglise: samplePath(P_EGLISE) };
  return cache;
}

/** Abscisse curviligne (0..1) du point de la courbe le plus proche de `p` (recherche par échantillons). */
function nearestU(curve: THREE.CatmullRomCurve3, p: Readonly<V3>, samples = 400): number {
  const v = new THREE.Vector3();
  let best = Infinity;
  let bu = 0;
  for (let i = 0; i <= samples; i++) {
    const u = i / samples;
    curve.getPointAt(u, v);
    const d = (v.x - p[0]) ** 2 + (v.z - p[2]) ** 2;
    if (d < best) {
      best = d;
      bu = u;
    }
  }
  return bu;
}

interface SlabRange {
  ctrl: readonly V3[];
  /** Les dalles commencent un pas après ce point (dernière dalle de l'amorce). */
  after: Readonly<V3>;
  /** … et s'arrêtent `margin` avant ce point. */
  before: Readonly<V3>;
  margin: number;
  /** Panneau : position (0..1 entre after et before), toujours du côté de la caméra. */
  sign: { at: number; icon: 'ecole' | 'eglise' };
}

const RANGES: readonly SlabRange[] = [
  { ctrl: P_ECOLE, after: AMORCE_END.ecole, before: GATE_WORLD, margin: 0.55, sign: { at: 0.3, icon: 'ecole' } },
  { ctrl: P_EGLISE, after: AMORCE_END.eglise, before: PARVIS_WORLD, margin: 1.0, sign: { at: 0.18, icon: 'eglise' } },
];

/** Positions des dalles (x, z, rotation, teinte) : calcul pur, partagé avec les tests. */
export function slabLayout(): { x: number; z: number; rot: number; tint: number; scale: number }[] {
  const rng = mulberry32(2027);
  const out: { x: number; z: number; rot: number; tint: number; scale: number }[] = [];
  const p = new THREE.Vector3();
  const tg = new THREE.Vector3();
  for (const r of RANGES) {
    const curve = pathCurve(r.ctrl);
    const L = curve.getLength();
    const u0 = nearestU(curve, r.after) + SLAB_STEP / L;
    const u1 = nearestU(curve, r.before) - r.margin / L;
    for (let u = u0; u <= u1 + 1e-6; u += SLAB_STEP / L) {
      curve.getPointAt(u, p);
      curve.getTangentAt(u, tg);
      const side = (rng() - 0.5) * 0.12;
      out.push({
        x: p.x - tg.z * side,
        z: p.z + tg.x * side,
        rot: p.x * 1.3 + rng() * 0.4,
        tint: Math.floor(rng() * 3),
        scale: 0.94 + rng() * 0.1,
      });
    }
  }
  return out;
}

/**
 * Couloirs de la caméra : devant la maison, et devant la nef ouverte de l'église (les plans intérieurs de
 * l'église filment par-dessus le chemin). Fleurs et panneaux seulement en dehors.
 */
function inCorridor(x: number, z: number): boolean {
  const c = CAMERA_CORRIDOR;
  if (x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1) return true;
  const l = toLocal(CHURCH_SITE, [x, 0, z]);
  return l[0] > CHURCH.x0 - 0.3 && l[0] < CHURCH.x1 + 0.3 && l[2] > CHURCH.zFront && l[2] < CHURCH.zFront + 5;
}

/** Une fleur économe : tige (3 faces), corolle aplatie, cœur jaune (≈ 34 triangles). */
function flower(mb: MeshBuilder, x: number, z: number, color: THREE.ColorRepresentation, h: number): void {
  mb.add(new THREE.CylinderGeometry(0.012, 0.012, h, 3, 1, true), V.tige, { pos: [x, h / 2, z] });
  mb.add(new THREE.IcosahedronGeometry(0.075, 0), color, { pos: [x, h + 0.02, z], rot: [0.3, x, 0], scale: [1, 0.55, 1] });
  mb.add(new THREE.OctahedronGeometry(0.03, 0), V.jaune, { pos: [x, h + 0.05, z + 0.01] });
}

/**
 * Panneau de bois : poteau, flèche vers `dir` (direction monde), pictogramme (pomme pour l'école, cloche pour
 * l'église) sur la face tournée vers la caméra (+z monde) quel que soit le sens de la flèche.
 */
function signpost(mb: MeshBuilder, x: number, z: number, dir: readonly [number, number], icon: 'ecole' | 'eglise'): void {
  mb.box(0.08, 1.15, 0.08, V.boisFonce, { pos: [x, 0.575, z] });
  mb.cone(0.06, 0.1, V.boisFonce, { pos: [x, 1.2, z] }, 4);
  // flèche vers −x local si la destination est à gauche (sx = 1), vers +x local sinon (sx = −1) ;
  // la rotation garde la face avant (+z local) du côté de la caméra.
  const left = dir[0] < 0;
  const sx = left ? 1 : -1;
  const r = left ? Math.atan2(dir[1], -dir[0]) : Math.atan2(-dir[1], dir[0]);
  const w = 0.78;
  const hgt = 0.26;
  const outline: [number, number][] = [
    [-w / 2, 0],
    [-w / 2 + 0.16, hgt / 2 + 0.02],
    [-w / 2 + 0.16, hgt / 2 - 0.02],
    [w / 2, hgt / 2 - 0.02],
    [w / 2, -hgt / 2 + 0.02],
    [-w / 2 + 0.16, -hgt / 2 + 0.02],
    [-w / 2 + 0.16, -hgt / 2 - 0.02],
  ];
  const shape = new THREE.Shape(outline.map(([a, b]) => new THREE.Vector2(a * sx, b)));
  const c = Math.cos(r);
  const s = Math.sin(r);
  const at = (ox: number, oy: number, oz: number): [number, number, number] => [x + ox * c + oz * s, oy, z - ox * s + oz * c];
  mb.extrude(shape, 0.045, V.bois, { pos: at(-0.12 * sx, 0.95, 0.04), rot: [0, r, 0] });
  // pictogramme sur la face avant de la flèche
  const front = 0.04 + 0.045 + 0.004;
  if (icon === 'ecole') {
    mb.add(new THREE.CircleGeometry(0.075, 10), V.rougeVif, { pos: at(0.0, 0.94, front), rot: [0, r, 0] });
    mb.plane(0.02, 0.05, V.boisFonce, { pos: at(0.005, 1.03, front + 0.001), rot: [0, r, 0] });
    mb.add(new THREE.CircleGeometry(0.03, 6), V.tige, { pos: at(0.04, 1.04, front + 0.001), rot: [0, r, 0], scale: [1.4, 0.7, 1] });
  } else {
    const bell = new THREE.Shape([
      new THREE.Vector2(-0.075, -0.06),
      new THREE.Vector2(0.075, -0.06),
      new THREE.Vector2(0.05, -0.03),
      new THREE.Vector2(0.045, 0.04),
      new THREE.Vector2(0.0, 0.075),
      new THREE.Vector2(-0.045, 0.04),
      new THREE.Vector2(-0.05, -0.03),
    ]);
    mb.add(new THREE.ShapeGeometry(bell), V.bronze, { pos: at(0.0, 0.95, front), rot: [0, r, 0] });
  }
  // petite touffe d'herbe au pied
  mb.add(new THREE.IcosahedronGeometry(0.14, 0), V.feuillage3, { pos: [x, 0.05, z], scale: [1.3, 0.5, 1.1] });
}

export interface PathsBuild {
  readonly group: THREE.Group;
  readonly parts: Record<string, THREE.Object3D>;
  dispose(): void;
}

export function buildPaths(mats: VillageMats): PathsBuild {
  const group = new THREE.Group();
  group.name = 'chemins';

  // ── Dalles : 1 InstancedMesh, teintes par instance ──
  const layout = slabLayout();
  const geo = new THREE.CylinderGeometry(0.33, 0.33, 0.04, 7);
  geo.deleteAttribute('uv');
  const slabs = new THREE.InstancedMesh(geo, toon('#FFFFFF', 'village:dalle'), layout.length);
  slabs.name = 'chemins_dalles';
  const tints = [new THREE.Color(V.dalle), new THREE.Color(V.dalle2), new THREE.Color(V.dalle3)];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  layout.forEach((d, i) => {
    q.setFromAxisAngle(up, d.rot);
    pos.set(d.x, 0, d.z);
    sc.set(d.scale, 1, d.scale);
    slabs.setMatrixAt(i, m.compose(pos, q, sc));
    slabs.setColorAt(i, tints[d.tint] ?? (tints[0] as THREE.Color));
  });
  slabs.instanceMatrix.needsUpdate = true;
  if (slabs.instanceColor) slabs.instanceColor.needsUpdate = true;
  slabs.computeBoundingSphere();
  group.add(slabs);

  // ── Fleurs (touffes de part et d'autre) et panneaux ──
  const mb = new MeshBuilder();
  const rng = mulberry32(77);
  const cols = [V.fleurRose, V.fleurJaune, V.fleurBlanche, V.fleurViolette, V.fleurRouge];
  const p = new THREE.Vector3();
  const tg = new THREE.Vector3();
  let k = 0;
  for (const r of RANGES) {
    const curve = pathCurve(r.ctrl);
    const L = curve.getLength();
    const u0 = nearestU(curve, r.after);
    const u1 = nearestU(curve, r.before) - r.margin / L;
    // une touffe tous les ≈ 2 u, en alternant les côtés
    let side = 1;
    for (let u = u0 + 0.6 / L; u < u1; u += 2.0 / L) {
      curve.getPointAt(u, p);
      curve.getTangentAt(u, tg);
      const off = 0.62 + rng() * 0.25;
      const cx = p.x - tg.z * off * side;
      const cz = p.z + tg.x * off * side;
      side = -side;
      if (inCorridor(cx, cz)) continue;
      const n = 2 + Math.floor(rng() * 2);
      for (let j = 0; j < n; j++) {
        const a = rng() * Math.PI * 2;
        flower(mb, cx + Math.cos(a) * 0.12, cz + Math.sin(a) * 0.12, cols[k++ % cols.length] ?? V.fleurRose, 0.2 + rng() * 0.1);
      }
    }
    // panneau, côté caméra
    const ua = u0 + (u1 - u0) * r.sign.at;
    curve.getPointAt(ua, p);
    curve.getTangentAt(ua, tg);
    // côté caméra : la normale gauche (−tz, tx) a pour composante z le signe de tx
    const off = 0.75 * (tg.x < 0 ? -1 : 1);
    signpost(mb, p.x - tg.z * off, p.z + tg.x * off, [tg.x, tg.z], r.sign.icon);
  }
  const decor = named(mb.mesh(mats.shell), 'chemins_decor');
  group.add(decor);

  return {
    group,
    parts: { chemins: group, chemins_dalles: slabs },
    dispose(): void {
      geo.dispose();
      decor.geometry.dispose();
    },
  };
}
