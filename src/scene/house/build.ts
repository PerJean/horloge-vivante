import * as THREE from 'three';
import { MeshBuilder, type PartOpts } from '../MeshBuilder';
import { vertexBasic } from '../materials';

/**
 * MeshBuilder aux subdivisions réduites par défaut (style facetté, budget de triangles) :
 * boîte arrondie 1 (2 si grosse et ronde), sphère 10×7, dôme 10×5, cylindre/cône 10, capsule 3×8, tore 6×14, disque 16, tour 12.
 * Les appels qui précisent leurs subdivisions les gardent.
 */
export class LowBuilder extends MeshBuilder {
  /** Boîte arrondie : 2 subdivisions d'arrondi pour les gros meubles moelleux, 1 (chanfrein doux) sinon. */
  override roundedBox(w: number, h: number, d: number, r: number, color: THREE.ColorRepresentation, o?: PartOpts, seg?: number): this {
    const s = seg ?? (Math.max(w, h, d) > 0.55 && r >= 0.04 ? 2 : 1);
    return super.roundedBox(w, h, d, r, color, o, s);
  }
  override sphere(r: number, color: THREE.ColorRepresentation, o?: PartOpts, wSeg = 10, hSeg = 7): this {
    return super.sphere(r, color, o, wSeg, hSeg);
  }
  override dome(r: number, color: THREE.ColorRepresentation, o?: PartOpts, wSeg = 10, hSeg = 5): this {
    return super.dome(r, color, o, wSeg, hSeg);
  }
  override cylinder(rTop: number, rBottom: number, h: number, color: THREE.ColorRepresentation, o?: PartOpts, seg = 10): this {
    return super.cylinder(rTop, rBottom, h, color, o, seg);
  }
  override cone(r: number, h: number, color: THREE.ColorRepresentation, o?: PartOpts, seg = 10): this {
    return super.cone(r, h, color, o, seg);
  }
  override capsule(r: number, len: number, color: THREE.ColorRepresentation, o?: PartOpts, capSeg = 3, radSeg = 8): this {
    return super.capsule(r, len, color, o, capSeg, radSeg);
  }
  override torus(r: number, tube: number, color: THREE.ColorRepresentation, o?: PartOpts, arc = Math.PI * 2, radSeg = 6, tubSeg = 14): this {
    return super.torus(r, tube, color, o, arc, radSeg, tubSeg);
  }
  override disc(r: number, color: THREE.ColorRepresentation, o?: PartOpts, seg = 16): this {
    return super.disc(r, color, o, seg);
  }
  override lathe(points: [number, number][], color: THREE.ColorRepresentation, o?: PartOpts, seg = 12): this {
    return super.lathe(points, color, o, seg);
  }
}

/**
 * Petits outils de construction de la maison (murs percés, parquets, cadres, ombres de contact…).
 * Tout finit fusionné dans des MeshBuilder : 1 maillage statique par pièce.
 */

export type Hole =
  | { kind: 'rect'; x0: number; x1: number; y0: number; y1: number }
  | { kind: 'circle'; cx: number; cy: number; r: number }
  /** Rectangle surmonté d'un demi-cercle (porte arrondie). y1 = sommet de l'arc. */
  | { kind: 'arch'; x0: number; x1: number; y0: number; y1: number };

function holePath(h: Hole): THREE.Path {
  const p = new THREE.Path();
  if (h.kind === 'rect') {
    p.moveTo(h.x0, h.y0);
    p.lineTo(h.x0, h.y1);
    p.lineTo(h.x1, h.y1);
    p.lineTo(h.x1, h.y0);
    p.lineTo(h.x0, h.y0);
  } else if (h.kind === 'circle') {
    p.absarc(h.cx, h.cy, h.r, 0, Math.PI * 2, true);
  } else {
    const r = (h.x1 - h.x0) / 2;
    const cx = (h.x0 + h.x1) / 2;
    const ys = h.y1 - r;
    p.moveTo(h.x0, h.y0);
    p.lineTo(h.x0, ys);
    p.absarc(cx, ys, r, Math.PI, 0, true);
    p.lineTo(h.x1, h.y0);
    p.lineTo(h.x0, h.y0);
  }
  return p;
}

function rectShape(x0: number, x1: number, y0: number, y1: number, holes: Hole[]): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(x0, y0);
  s.lineTo(x1, y0);
  s.lineTo(x1, y1);
  s.lineTo(x0, y1);
  s.lineTo(x0, y0);
  for (const h of holes) s.holes.push(holePath(h));
  return s;
}

function extrudeShape(shape: THREE.Shape, depth: number, curveSegments = 10): THREE.BufferGeometry {
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments });
}

/**
 * Mur parallèle au plan XY (mur du fond), percé d'ouvertures, d'épaisseur `depth` à partir de z0 vers +z.
 */
export function wallXY(
  mb: MeshBuilder,
  x0: number, x1: number, y0: number, y1: number,
  z0: number, depth: number,
  color: THREE.ColorRepresentation,
  holes: Hole[] = [],
): void {
  const g = extrudeShape(rectShape(x0, x1, y0, y1, holes), depth);
  mb.add(g, color, { pos: [0, 0, z0] });
}

/**
 * Mur parallèle au plan ZY (mur de côté / cloison) : contour exprimé en (z, y), épaisseur de x0 vers x0 + depth.
 * Les trous sont exprimés en (z, y) : x0/x1 du trou = z.
 */
export function wallZY(
  mb: MeshBuilder,
  z0: number, z1: number, y0: number, y1: number,
  x0: number, depth: number,
  color: THREE.ColorRepresentation,
  holes: Hole[] = [],
): void {
  const g = extrudeShape(rectShape(z0, z1, y0, y1, holes), depth);
  // forme : x → z monde ; extrusion (+z forme) → −x monde ; on tourne de −π/2 autour de y.
  g.rotateY(-Math.PI / 2);
  mb.add(g, color, { pos: [x0 + depth, 0, 0] });
}

/** Forme plane quelconque extrudée (plan XY), décalée. */
export function extrudeXY(
  mb: MeshBuilder,
  shape: THREE.Shape,
  depth: number,
  color: THREE.ColorRepresentation,
  o?: PartOpts,
  curveSegments = 8,
): void {
  mb.add(extrudeShape(shape, depth, curveSegments), color, o);
}

/** Forme plane (sans épaisseur), face vers +z. */
export function flatShape(mb: MeshBuilder, shape: THREE.Shape, color: THREE.ColorRepresentation, o?: PartOpts, seg = 8): void {
  mb.add(new THREE.ShapeGeometry(shape, seg), color, o);
}

/** Parquet : lames selon z, couleurs alternées, légère variation de longueur pour casser la grille. */
export function planks(
  mb: MeshBuilder,
  x0: number, x1: number, z0: number, z1: number, y: number,
  c1: THREE.ColorRepresentation, c2: THREE.ColorRepresentation,
  width = 0.32,
): void {
  const n = Math.max(1, Math.round((x1 - x0) / width));
  const w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const cx = x0 + w * (i + 0.5);
    // deux tronçons par lame, coupés à des profondeurs différentes
    const cut = z0 + (z1 - z0) * (0.3 + 0.4 * (((i * 37) % 11) / 11));
    mb.box(w - 0.012, 0.03, cut - z0 - 0.01, i % 2 ? c1 : c2, { pos: [cx, y - 0.015, (z0 + cut) / 2] });
    mb.box(w - 0.012, 0.03, z1 - cut - 0.01, i % 2 ? c2 : c1, { pos: [cx, y - 0.015, (cut + z1) / 2] });
  }
  // fond (joints)
  mb.box(x1 - x0, 0.02, z1 - z0, '#8E6440', { pos: [(x0 + x1) / 2, y - 0.04, (z0 + z1) / 2] });
}

/** Carrelage en damier (plans, 2 triangles par carreau). */
export function tiles(
  mb: MeshBuilder,
  x0: number, x1: number, z0: number, z1: number, y: number,
  size: number,
  c1: THREE.ColorRepresentation, c2: THREE.ColorRepresentation,
): void {
  const nx = Math.max(1, Math.round((x1 - x0) / size));
  const nz = Math.max(1, Math.round((z1 - z0) / size));
  const sx = (x1 - x0) / nx;
  const sz = (z1 - z0) / nz;
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const g = new THREE.PlaneGeometry(sx - 0.012, sz - 0.012);
      g.rotateX(-Math.PI / 2);
      mb.add(g, (i + j) % 2 ? c1 : c2, { pos: [x0 + sx * (i + 0.5), y + 0.002, z0 + sz * (j + 0.5)] });
    }
  }
  // joints
  mb.box(x1 - x0, 0.03, z1 - z0, '#E9E1D4', { pos: [(x0 + x1) / 2, y - 0.015, (z0 + z1) / 2] });
}

/** Étoile 2D à `n` branches. */
export function starShape(r1: number, r2: number, n = 5): THREE.Shape {
  const s = new THREE.Shape();
  for (let i = 0; i < n * 2; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / n;
    const r = i % 2 ? r2 : r1;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  return s;
}

/** Cœur 2D (dossier de chaise, bisou). */
export function heartShape(size: number): THREE.Shape {
  const s = new THREE.Shape();
  const k = size;
  s.moveTo(0, -0.9 * k);
  s.bezierCurveTo(-0.15 * k, -0.6 * k, -1.0 * k, -0.2 * k, -0.95 * k, 0.3 * k);
  s.bezierCurveTo(-0.9 * k, 0.85 * k, -0.25 * k, 0.95 * k, 0, 0.5 * k);
  s.bezierCurveTo(0.25 * k, 0.95 * k, 0.9 * k, 0.85 * k, 0.95 * k, 0.3 * k);
  s.bezierCurveTo(1.0 * k, -0.2 * k, 0.15 * k, -0.6 * k, 0, -0.9 * k);
  return s;
}

/** Rectangle arrondi 2D. */
export function roundRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** Géométrie à facettes (normales par face) : look « low-poly » pour la végétation, sans matériau dédié. */
export function faceted(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const ng = g.index ? g.toNonIndexed() : g;
  if (ng !== g) g.dispose();
  ng.deleteAttribute('normal');
  ng.computeVertexNormals();
  return ng;
}

/** Icosaèdre à facettes, aplati ou étiré. */
export function blob(mb: MeshBuilder, r: number, color: THREE.ColorRepresentation, o?: PartOpts, detail = 1): void {
  mb.add(faceted(new THREE.IcosahedronGeometry(r, detail)), color, o);
}

/**
 * Cadre au mur (face vers +z) avec une petite image en formes simples.
 * `kind` : 'soleil' | 'maison' | 'lapin' | 'carotte' | 'coeur' | 'montagne'.
 */
export function wallFrame(
  mb: MeshBuilder,
  cx: number, cy: number, z: number,
  w: number, h: number,
  frameColor: THREE.ColorRepresentation,
  bg: THREE.ColorRepresentation,
  kind: 'soleil' | 'maison' | 'lapin' | 'carotte' | 'coeur' | 'montagne' | 'poisson',
): void {
  const t = 0.045;
  mb.box(w, h, 0.03, frameColor, { pos: [cx, cy, z + 0.015] });
  mb.box(w - t * 2, h - t * 2, 0.012, bg, { pos: [cx, cy, z + 0.032] });
  const zz = z + 0.04;
  const s = Math.min(w, h);
  switch (kind) {
    case 'soleil':
      mb.cylinder(s * 0.16, s * 0.16, 0.01, '#FFC94A', { pos: [cx + w * 0.12, cy + h * 0.12, zz], rot: [Math.PI / 2, 0, 0] }, 14);
      mb.box(w - t * 2, h * 0.28, 0.01, '#9ED07F', { pos: [cx, cy - h * 0.25, zz] });
      break;
    case 'maison':
      mb.box(s * 0.36, s * 0.26, 0.01, '#F7C9B0', { pos: [cx, cy - s * 0.12, zz] });
      flatShape(mb, triShape(s * 0.46, s * 0.22), '#E86A5A', { pos: [cx, cy + s * 0.12, zz + 0.002] });
      mb.box(s * 0.08, s * 0.14, 0.01, '#5FB3A9', { pos: [cx, cy - s * 0.18, zz + 0.003] });
      break;
    case 'lapin':
      mb.cylinder(s * 0.16, s * 0.16, 0.01, '#A8A4AE', { pos: [cx, cy - s * 0.08, zz], rot: [Math.PI / 2, 0, 0] }, 14);
      mb.capsule(s * 0.05, s * 0.18, '#A8A4AE', { pos: [cx - s * 0.07, cy + s * 0.17, zz], rot: [0, 0, 0.2] }, 2, 6);
      mb.capsule(s * 0.05, s * 0.18, '#A8A4AE', { pos: [cx + s * 0.07, cy + s * 0.17, zz], rot: [0, 0, -0.2] }, 2, 6);
      break;
    case 'carotte':
      mb.cone(s * 0.09, s * 0.42, '#F28C38', { pos: [cx, cy - s * 0.05, zz], rot: [0, 0, Math.PI] }, 8);
      mb.cone(s * 0.05, s * 0.16, '#5DAE4E', { pos: [cx, cy + s * 0.22, zz] }, 6);
      break;
    case 'coeur':
      flatShape(mb, heartShape(s * 0.22), '#E86A5A', { pos: [cx, cy, zz] });
      break;
    case 'montagne':
      flatShape(mb, triShape(s * 0.6, s * 0.38), '#7FA7E0', { pos: [cx - s * 0.08, cy - s * 0.08, zz] });
      flatShape(mb, triShape(s * 0.18, s * 0.11), '#FFFFFF', { pos: [cx - s * 0.08, cy + s * 0.06, zz + 0.002] });
      mb.cylinder(s * 0.08, s * 0.08, 0.01, '#FFD25A', { pos: [cx + s * 0.22, cy + s * 0.2, zz], rot: [Math.PI / 2, 0, 0] }, 12);
      break;
    case 'poisson':
      mb.sphere(s * 0.14, '#F28C38', { pos: [cx, cy, zz], scale: [1.4, 0.9, 0.1] }, 10, 6);
      flatShape(mb, triShape(s * 0.18, s * 0.2), '#F28C38', { pos: [cx + s * 0.22, cy - s * 0.1, zz], rot: [0, 0, -Math.PI / 2] });
      break;
  }
}

/** Triangle isocèle 2D (base w, hauteur h), base en y = 0. */
export function triShape(w: number, h: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(0, h);
  s.closePath();
  return s;
}

/**
 * Ombres de contact fusionnées (disques/ellipses au dégradé radial, non éclairés, transparents).
 * Un seul matériau partagé pour toute la scène.
 */
export class ShadowBuilder {
  private pos: number[] = [];
  private col: number[] = [];

  /** Ellipse d'ombre au sol (y), rayons rx × rz, rotation ry. */
  add(x: number, y: number, z: number, rx: number, rz = rx, opacity = 0.22, ry = 0): this {
    const seg = 20;
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    const P = (u: number, v: number): [number, number, number] => [x + u * c + v * s, y, z - u * s + v * c];
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2;
      const a1 = ((i + 1) / seg) * Math.PI * 2;
      // anneau intérieur (plein) + anneau extérieur (fondu)
      const rings: [number, number, number, number][] = [
        [0, 0.55, opacity, opacity * 0.8],
        [0.55, 1, opacity * 0.8, 0],
      ];
      for (const [r0, r1, o0, o1] of rings) {
        const p00 = P(Math.cos(a0) * rx * r0, Math.sin(a0) * rz * r0);
        const p01 = P(Math.cos(a1) * rx * r0, Math.sin(a1) * rz * r0);
        const p10 = P(Math.cos(a0) * rx * r1, Math.sin(a0) * rz * r1);
        const p11 = P(Math.cos(a1) * rx * r1, Math.sin(a1) * rz * r1);
        this.tri(p00, p11, p10, o0, o1, o1);
        if (r0 > 0) this.tri(p00, p01, p11, o0, o0, o1);
      }
    }
    return this;
  }

  private tri(a: number[], b: number[], c: number[], oa: number, ob: number, oc: number): void {
    this.pos.push(...a, ...b, ...c);
    for (const o of [oa, ob, oc]) this.col.push(0.16, 0.13, 0.2, o);
  }

  get empty(): boolean {
    return this.pos.length === 0;
  }

  mesh(name = 'ombres'): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 4));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, shadowMaterial());
    m.renderOrder = 1;
    m.name = name;
    this.pos = [];
    this.col = [];
    return m;
  }
}

/** Matériau partagé des ombres de contact. */
export function shadowMaterial(): THREE.MeshBasicMaterial {
  return vertexBasic('ombres', {
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
}

/** Fige un objet statique : matrices calculées une fois, plus de mise à jour automatique. */
export function freeze(o: THREE.Object3D): void {
  o.updateMatrix();
  o.matrixAutoUpdate = false;
  for (const c of o.children) freeze(c);
}

/** Pivot : un Group placé en `pos` (point de rotation), à qui on ajoute un maillage décalé. */
export function pivot(name: string, pos: [number, number, number], child?: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(pos[0], pos[1], pos[2]);
  if (child) g.add(child);
  return g;
}

const _m0 = new THREE.Matrix4();
const _m1 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

/**
 * Constructeur « repère local » : les formes sont décrites dans un repère (pos, rotation, échelle uniforme)
 * puis versées dans le MeshBuilder cible en coordonnées monde. Permet de construire une chaise une fois
 * et de la poser n'importe où, tout en restant dans 1 seul maillage fusionné.
 */
export class Xf {
  private readonly parent = new THREE.Matrix4();
  private k: number;

  constructor(
    readonly mb: MeshBuilder,
    pos: [number, number, number],
    rot: [number, number, number] = [0, 0, 0],
    scale = 1,
  ) {
    _e.set(rot[0], rot[1], rot[2]);
    _q.setFromEuler(_e);
    this.parent.compose(_p.set(pos[0], pos[1], pos[2]), _q, _s.set(scale, scale, scale));
    this.k = scale;
  }

  /** Compose le placement local avec le repère. */
  tx(o: PartOpts = {}): PartOpts {
    const s = o.scale ?? 1;
    const sv: [number, number, number] = typeof s === 'number' ? [s, s, s] : s;
    _e.set(...(o.rot ?? [0, 0, 0]));
    _q.setFromEuler(_e);
    _m0.compose(_p.set(...(o.pos ?? [0, 0, 0])), _q, _s.set(1, 1, 1));
    _m1.multiplyMatrices(this.parent, _m0);
    _m1.decompose(_p, _q, _s);
    _e.setFromQuaternion(_q, 'XYZ');
    return {
      pos: [_p.x, _p.y, _p.z],
      rot: [_e.x, _e.y, _e.z],
      scale: [sv[0] * this.k, sv[1] * this.k, sv[2] * this.k],
    };
  }

  add(g: THREE.BufferGeometry, c: THREE.ColorRepresentation, o?: PartOpts): this {
    this.mb.add(g, c, this.tx(o));
    return this;
  }
  box(w: number, h: number, d: number, c: THREE.ColorRepresentation, o?: PartOpts): this {
    this.mb.box(w, h, d, c, this.tx(o));
    return this;
  }
  roundedBox(w: number, h: number, d: number, r: number, c: THREE.ColorRepresentation, o?: PartOpts, seg?: number): this {
    this.mb.roundedBox(w, h, d, r, c, this.tx(o), seg);
    return this;
  }
  sphere(r: number, c: THREE.ColorRepresentation, o?: PartOpts, w?: number, h?: number): this {
    this.mb.sphere(r, c, this.tx(o), w, h);
    return this;
  }
  dome(r: number, c: THREE.ColorRepresentation, o?: PartOpts, w?: number, h?: number): this {
    this.mb.dome(r, c, this.tx(o), w, h);
    return this;
  }
  cylinder(rt: number, rb: number, h: number, c: THREE.ColorRepresentation, o?: PartOpts, seg?: number): this {
    this.mb.cylinder(rt, rb, h, c, this.tx(o), seg);
    return this;
  }
  cone(r: number, h: number, c: THREE.ColorRepresentation, o?: PartOpts, seg?: number): this {
    this.mb.cone(r, h, c, this.tx(o), seg);
    return this;
  }
  capsule(r: number, len: number, c: THREE.ColorRepresentation, o?: PartOpts, cs?: number, rs?: number): this {
    this.mb.capsule(r, len, c, this.tx(o), cs, rs);
    return this;
  }
  torus(r: number, t: number, c: THREE.ColorRepresentation, o?: PartOpts, arc?: number, rs?: number, ts?: number): this {
    this.mb.torus(r, t, c, this.tx(o), arc, rs, ts);
    return this;
  }
  disc(r: number, c: THREE.ColorRepresentation, o?: PartOpts, seg?: number): this {
    this.mb.disc(r, c, this.tx(o), seg);
    return this;
  }
  plane(w: number, h: number, c: THREE.ColorRepresentation, o?: PartOpts): this {
    this.mb.plane(w, h, c, this.tx(o));
    return this;
  }
  extrude(shape: THREE.Shape, depth: number, c: THREE.ColorRepresentation, o?: PartOpts, bevel = 0): this {
    this.mb.extrude(shape, depth, c, this.tx(o), bevel);
    return this;
  }
  lathe(pts: [number, number][], c: THREE.ColorRepresentation, o?: PartOpts, seg?: number): this {
    this.mb.lathe(pts, c, this.tx(o), seg);
    return this;
  }
  /** Sous-repère imbriqué. */
  sub(pos: [number, number, number], rot: [number, number, number] = [0, 0, 0]): Xf {
    const x = new Xf(this.mb, [0, 0, 0]);
    _e.set(rot[0], rot[1], rot[2]);
    _q.setFromEuler(_e);
    _m0.compose(_p.set(pos[0], pos[1], pos[2]), _q, _s.set(1, 1, 1));
    x.parent.multiplyMatrices(this.parent, _m0);
    x.k = this.k;
    return x;
  }
}
