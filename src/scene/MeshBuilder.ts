import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { vertexToon } from './materials';

export type Vec3 = [number, number, number];

export interface PartOpts {
  pos?: Vec3;
  rot?: Vec3; // radians, ordre XYZ
  scale?: Vec3 | number;
}

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler();
const tmpV = new THREE.Vector3();
const tmpS = new THREE.Vector3();

/**
 * Assemble des formes simples colorées en UNE géométrie (attributs position, normal, color).
 * But : 1 draw call par meuble / par pièce / par articulation.
 *
 *   const mb = new MeshBuilder();
 *   mb.box(1, 0.1, 1, '#C8A27A', { pos: [0, 0.7, 0] });
 *   mb.cylinder(0.04, 0.04, 0.7, '#A07850', { pos: [0.4, 0.35, 0.4] });
 *   const table = mb.mesh();         // ou mb.geometry()
 */
export class MeshBuilder {
  private parts: THREE.BufferGeometry[] = [];

  get count(): number {
    return this.parts.length;
  }

  /** Ajoute une géométrie quelconque (elle est consommée). */
  add(geom: THREE.BufferGeometry, color: THREE.ColorRepresentation, o: PartOpts = {}): this {
    let g = geom.index ? geom.toNonIndexed() : geom;
    if (g !== geom) geom.dispose();
    g.deleteAttribute('uv');
    g.deleteAttribute('uv1');
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const s = o.scale ?? 1;
    tmpE.set(...(o.rot ?? [0, 0, 0]));
    tmpQ.setFromEuler(tmpE);
    tmpV.set(...(o.pos ?? [0, 0, 0]));
    if (typeof s === 'number') tmpS.set(s, s, s);
    else tmpS.set(...s);
    tmpM.compose(tmpV, tmpQ, tmpS);
    g.applyMatrix4(tmpM);
    const c = new THREE.Color(color);
    const n = g.getAttribute('position').count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.parts.push(g);
    return this;
  }

  box(w: number, h: number, d: number, color: THREE.ColorRepresentation, o?: PartOpts): this {
    return this.add(new THREE.BoxGeometry(w, h, d), color, o);
  }

  /** Boîte aux arêtes arrondies (look jouet). */
  roundedBox(w: number, h: number, d: number, r: number, color: THREE.ColorRepresentation, o?: PartOpts, seg = 2): this {
    return this.add(roundedBoxGeometry(w, h, d, r, seg), color, o);
  }

  sphere(r: number, color: THREE.ColorRepresentation, o?: PartOpts, wSeg = 16, hSeg = 12): this {
    return this.add(new THREE.SphereGeometry(r, wSeg, hSeg), color, o);
  }

  /** Demi-sphère (dôme vers +y). */
  dome(r: number, color: THREE.ColorRepresentation, o?: PartOpts, wSeg = 16, hSeg = 8): this {
    return this.add(new THREE.SphereGeometry(r, wSeg, hSeg, 0, Math.PI * 2, 0, Math.PI / 2), color, o);
  }

  cylinder(rTop: number, rBottom: number, h: number, color: THREE.ColorRepresentation, o?: PartOpts, seg = 16): this {
    return this.add(new THREE.CylinderGeometry(rTop, rBottom, h, seg), color, o);
  }

  cone(r: number, h: number, color: THREE.ColorRepresentation, o?: PartOpts, seg = 16): this {
    return this.add(new THREE.ConeGeometry(r, h, seg), color, o);
  }

  capsule(r: number, len: number, color: THREE.ColorRepresentation, o?: PartOpts, capSeg = 4, radSeg = 12): this {
    return this.add(new THREE.CapsuleGeometry(r, len, capSeg, radSeg), color, o);
  }

  torus(r: number, tube: number, color: THREE.ColorRepresentation, o?: PartOpts, arc = Math.PI * 2, radSeg = 8, tubSeg = 20): this {
    return this.add(new THREE.TorusGeometry(r, tube, radSeg, tubSeg, arc), color, o);
  }

  /** Disque plat (tapis, assiette), dans le plan XZ. */
  disc(r: number, color: THREE.ColorRepresentation, o?: PartOpts, seg = 24): this {
    const g = new THREE.CircleGeometry(r, seg);
    g.rotateX(-Math.PI / 2);
    return this.add(g, color, o);
  }

  /** Rectangle plat (plan XY, face vers +z). */
  plane(w: number, h: number, color: THREE.ColorRepresentation, o?: PartOpts): this {
    return this.add(new THREE.PlaneGeometry(w, h), color, o);
  }

  /** Forme extrudée depuis un contour 2D (plan XY), épaisseur selon z. */
  extrude(shape: THREE.Shape, depth: number, color: THREE.ColorRepresentation, o?: PartOpts, bevel = 0): this {
    const g = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: bevel > 0,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 2,
      curveSegments: 12,
    });
    return this.add(g, color, o);
  }

  /** Forme de révolution autour de y (vase, bol, tasse, cloche). Points (rayon, hauteur). */
  lathe(points: [number, number][], color: THREE.ColorRepresentation, o?: PartOpts, seg = 16): this {
    return this.add(new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), seg), color, o);
  }

  /** Géométrie fusionnée (vide → géométrie vide). */
  geometry(): THREE.BufferGeometry {
    if (this.parts.length === 0) return new THREE.BufferGeometry();
    const merged = mergeGeometries(this.parts, false);
    for (const p of this.parts) p.dispose();
    this.parts = [];
    if (!merged) throw new Error('MeshBuilder : fusion impossible');
    merged.computeBoundingSphere();
    return merged;
  }

  /** Maillage prêt à l'emploi (matériau toon coloré par sommets par défaut). */
  mesh(material: THREE.Material = vertexToon(), name?: string): THREE.Mesh {
    const m = new THREE.Mesh(this.geometry(), material);
    if (name) m.name = name;
    return m;
  }
}

/** Boîte arrondie légère (sans dépendance aux exemples three). */
export function roundedBoxGeometry(w: number, h: number, d: number, r: number, seg = 2): THREE.BufferGeometry {
  const rr = Math.min(r, w / 2, h / 2, d / 2);
  const g = new THREE.BoxGeometry(w, h, d, seg * 2 + 1, seg * 2 + 1, seg * 2 + 1);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const hw = w / 2 - rr, hh = h / 2 - rr, hd = d / 2 - rr;
  const v = new THREE.Vector3();
  const inner = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    inner.set(
      Math.max(-hw, Math.min(hw, v.x)),
      Math.max(-hh, Math.min(hh, v.y)),
      Math.max(-hd, Math.min(hd, v.z)),
    );
    v.sub(inner);
    if (v.lengthSq() > 0) v.normalize().multiplyScalar(rr);
    v.add(inner);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** Disque « ombre de contact » sous un objet (dégradé radial sombre, non éclairé). */
export function contactShadow(radius: number, opacity = 0.22): THREE.Mesh {
  const g = new THREE.CircleGeometry(radius, 24);
  g.rotateX(-Math.PI / 2);
  const n = g.getAttribute('position').count;
  const alpha = new Float32Array(n * 4);
  const p = g.getAttribute('position');
  for (let i = 0; i < n; i++) {
    const d = Math.hypot(p.getX(i), p.getZ(i)) / radius;
    alpha[i * 4] = 0.16;
    alpha[i * 4 + 1] = 0.13;
    alpha[i * 4 + 2] = 0.2;
    alpha[i * 4 + 3] = opacity * (1 - d) * (1 - d);
  }
  g.setAttribute('color', new THREE.BufferAttribute(alpha, 4));
  const m = new THREE.Mesh(
    g,
    new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
  );
  m.renderOrder = 1;
  m.name = 'ombre';
  return m;
}
