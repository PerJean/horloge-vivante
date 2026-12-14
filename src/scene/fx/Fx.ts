import * as THREE from 'three';
import { MeshBuilder } from '../MeshBuilder';
import { starShape } from '../house/build';

/**
 * Petites particules d'ambiance, pool FIXE de 40 (aucune allocation par image) :
 *  - vapeur    : volutes blanches qui montent et grossissent (bol de chocolat, soupe, bain) ;
 *  - mousse    : boules de mousse blanches (dents, bain) ;
 *  - zzz       : « Z » bleu pâle qui montent en zigzag (sieste, nuit) ;
 *  - etincelle : petites étoiles dorées (réussite, réveil, habillage) ;
 *  - pouf      : nuage blanc qui éclate (changement de tenue, apparition) ;
 *  - bulles    : bulles de savon irisées qui flottent (jardin, bain).
 *
 *   const fx = createFx(scene);
 *   fx.emit('vapeur', bowlWorldPos);               // une particule (ou { count: 6 } pour une bouffée)
 *   fx.update(dt);                                   // chaque image
 *
 * Rendu : 4 InstancedMesh (une forme chacun), cachés quand ils n'ont aucune particule active.
 */

export type FxKind = 'vapeur' | 'mousse' | 'zzz' | 'etincelle' | 'pouf' | 'bulles';
export const FX_KINDS: readonly FxKind[] = ['vapeur', 'mousse', 'zzz', 'etincelle', 'pouf', 'bulles'];

export interface FxOptions {
  /** Nombre de particules (défaut selon le type). */
  count?: number;
  /** Multiplicateur de taille. */
  scale?: number;
}

export interface Fx {
  readonly group: THREE.Group;
  emit(kind: FxKind, worldPos: THREE.Vector3 | readonly [number, number, number], opts?: FxOptions): void;
  update(dt: number): void;
  /** Nombre de particules actives (debug, tests). */
  readonly active: number;
  clear(): void;
  dispose(): void;
}

type Shape = 'puff' | 'bubble' | 'star' | 'z';

interface Kind {
  shape: Shape;
  life: number;
  size: number;
  count: number;
  /** vitesse initiale (vy) et dispersion horizontale */
  vy: number;
  spread: number;
  /** grossissement relatif sur la vie */
  grow: number;
  /** oscillation horizontale (zigzag) */
  wobble: number;
  gravity: number;
  color: THREE.ColorRepresentation;
}

const KINDS: Readonly<Record<FxKind, Kind>> = {
  vapeur: { shape: 'puff', life: 2.2, size: 0.06, count: 1, vy: 0.22, spread: 0.03, grow: 2.2, wobble: 0.05, gravity: 0, color: '#FFFFFF' },
  mousse: { shape: 'puff', life: 1.4, size: 0.045, count: 3, vy: 0.12, spread: 0.12, grow: 0.6, wobble: 0.02, gravity: -0.2, color: '#F4FBFF' },
  pouf: { shape: 'puff', life: 0.7, size: 0.16, count: 8, vy: 0.4, spread: 1.4, grow: 1.6, wobble: 0, gravity: -0.6, color: '#FFFFFF' },
  bulles: { shape: 'bubble', life: 3.2, size: 0.07, count: 2, vy: 0.18, spread: 0.25, grow: 0.25, wobble: 0.12, gravity: 0, color: '#FFFFFF' },
  etincelle: { shape: 'star', life: 0.9, size: 0.07, count: 6, vy: 0.9, spread: 1.0, grow: -0.6, wobble: 0, gravity: -1.6, color: '#FFD25A' },
  zzz: { shape: 'z', life: 2.6, size: 0.11, count: 1, vy: 0.2, spread: 0.02, grow: 0.8, wobble: 0.1, gravity: 0, color: '#BFD3FF' },
};

const POOL: Readonly<Record<Shape, number>> = { puff: 16, bubble: 10, star: 8, z: 6 };
const SHAPES: readonly Shape[] = ['puff', 'bubble', 'star', 'z'];

interface Particle {
  alive: boolean;
  kind: Kind;
  age: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  phase: number;
  scale: number;
  spin: number;
}

function zGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  // un « Z » épais et arrondi (1 × 1, centré)
  s.moveTo(-0.5, 0.5);
  s.lineTo(0.5, 0.5);
  s.lineTo(0.5, 0.28);
  s.lineTo(-0.12, -0.28);
  s.lineTo(0.5, -0.28);
  s.lineTo(0.5, -0.5);
  s.lineTo(-0.5, -0.5);
  s.lineTo(-0.5, -0.28);
  s.lineTo(0.12, 0.28);
  s.lineTo(-0.5, 0.28);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.18, bevelEnabled: false });
  g.translate(0, 0, -0.09);
  return g;
}

export function createFx(scene: THREE.Object3D): Fx {
  const group = new THREE.Group();
  group.name = 'particules';
  scene.add(group);

  const puffMb = new MeshBuilder();
  puffMb.add(new THREE.IcosahedronGeometry(1, 1), '#FFFFFF');
  const starMb = new MeshBuilder();
  starMb.extrude(starShape(1, 0.45), 0.25, '#FFFFFF', { pos: [0, 0, -0.125] });

  const geos: Record<Shape, THREE.BufferGeometry> = {
    puff: puffMb.geometry(),
    bubble: new THREE.SphereGeometry(1, 14, 10),
    star: starMb.geometry(),
    z: zGeometry(),
  };
  const mats: Record<Shape, THREE.Material> = {
    puff: new THREE.MeshToonMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }),
    bubble: new THREE.MeshBasicMaterial({ color: 0xd8f4ff, transparent: true, opacity: 0.4, depthWrite: false }),
    star: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    z: new THREE.MeshBasicMaterial({ color: 0xffffff }),
  };
  for (const [k, m] of Object.entries(mats)) m.name = `fx_${k}`;

  const meshes = {} as Record<Shape, THREE.InstancedMesh>;
  const pools = {} as Record<Shape, Particle[]>;
  for (const shape of SHAPES) {
    const n = POOL[shape];
    const m = new THREE.InstancedMesh(geos[shape], mats[shape], n);
    m.name = `fx_${shape}`;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    m.visible = false;
    m.renderOrder = 5;
    // couleurs par instance (étoiles dorées, Z bleus, mousse)
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
    group.add(m);
    meshes[shape] = m;
    pools[shape] = Array.from({ length: n }, () => ({
      alive: false,
      kind: KINDS.vapeur,
      age: 0,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      phase: 0,
      scale: 1,
      spin: 0,
    }));
  }

  const dummy = new THREE.Object3D();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const col = new THREE.Color();
  let seed = 12345;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  let active = 0;
  /** Index du prochain emplacement à réutiliser (le plus ancien) dans chaque pool. */
  const cursor: Record<Shape, number> = { puff: 0, bubble: 0, star: 0, z: 0 };

  const fx: Fx = {
    group,
    get active() {
      return active;
    },
    emit(kind, p, opts) {
      const k = KINDS[kind];
      const shape = k.shape;
      const pool = pools[shape];
      const mesh = meshes[shape];
      const n = Math.max(1, opts?.count ?? k.count);
      const px = (p as THREE.Vector3).isVector3 ? (p as THREE.Vector3).x : (p as readonly number[])[0] ?? 0;
      const py = (p as THREE.Vector3).isVector3 ? (p as THREE.Vector3).y : (p as readonly number[])[1] ?? 0;
      const pz = (p as THREE.Vector3).isVector3 ? (p as THREE.Vector3).z : (p as readonly number[])[2] ?? 0;
      for (let i = 0; i < n; i++) {
        // un emplacement libre, sinon on recycle le plus ancien (tourniquet)
        let idx = -1;
        for (let j = 0; j < pool.length; j++) {
          const c = (cursor[shape] + j) % pool.length;
          if (!(pool[c] as Particle).alive) {
            idx = c;
            break;
          }
        }
        if (idx < 0) idx = cursor[shape];
        cursor[shape] = (idx + 1) % pool.length;
        const q = pool[idx] as Particle;
        if (!q.alive) active++;
        q.alive = true;
        q.kind = k;
        q.age = 0;
        const a = rnd() * Math.PI * 2;
        const r = rnd() * k.spread;
        q.x = px + Math.cos(a) * r * 0.15;
        q.y = py;
        q.z = pz + Math.sin(a) * r * 0.15;
        q.vx = Math.cos(a) * r;
        q.vz = Math.sin(a) * r;
        q.vy = k.vy * (0.75 + 0.5 * rnd());
        q.phase = rnd() * Math.PI * 2;
        q.scale = k.size * (opts?.scale ?? 1) * (0.8 + 0.4 * rnd());
        q.spin = (rnd() - 0.5) * 4;
        col.set(k.color);
        if (kind === 'bulles') col.offsetHSL(rnd() * 0.3 - 0.15, 0, 0);
        mesh.setColorAt(idx, col);
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
      mesh.visible = true;
    },
    update(dt) {
      if (active === 0) return;
      active = 0;
      for (const shape of SHAPES) {
        const pool = pools[shape];
        const mesh = meshes[shape];
        let any = false;
        for (let i = 0; i < pool.length; i++) {
          const q = pool[i] as Particle;
          if (!q.alive) {
            mesh.setMatrixAt(i, zero);
            continue;
          }
          const k = q.kind;
          q.age += dt;
          if (q.age >= k.life) {
            q.alive = false;
            mesh.setMatrixAt(i, zero);
            continue;
          }
          any = true;
          active++;
          const u = q.age / k.life;
          q.vy += k.gravity * dt;
          q.x += q.vx * dt;
          q.y += q.vy * dt;
          q.z += q.vz * dt;
          // ralentissement horizontal doux
          const damp = Math.exp(-2.5 * dt);
          q.vx *= damp;
          q.vz *= damp;
          const w = k.wobble * Math.sin(q.phase + q.age * 3.2);
          // apparition rapide, disparition en rétrécissant
          const fadeIn = Math.min(1, u * 8);
          const fadeOut = 1 - Math.pow(u, 3);
          const s = q.scale * (1 + k.grow * u) * fadeIn * fadeOut;
          dummy.position.set(q.x + w, q.y, q.z);
          if (shape === 'star') dummy.rotation.set(0, 0, q.phase + q.age * q.spin * 2);
          else if (shape === 'z') dummy.rotation.set(0, 0, 0.25 * Math.sin(q.phase + q.age * 2));
          else dummy.rotation.set(0, q.phase, 0);
          dummy.scale.set(s, shape === 'puff' ? s * 0.85 : s, s);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
        mesh.visible = any;
      }
    },
    clear() {
      for (const shape of SHAPES) {
        for (const q of pools[shape]) q.alive = false;
        meshes[shape].visible = false;
      }
      active = 0;
    },
    dispose() {
      group.removeFromParent();
      for (const shape of SHAPES) {
        meshes[shape].dispose();
        geos[shape].dispose();
        mats[shape].dispose();
      }
    },
  };
  // toutes les instances démarrent invisibles (échelle nulle)
  for (const shape of SHAPES) {
    for (let i = 0; i < POOL[shape]; i++) meshes[shape].setMatrixAt(i, zero);
  }
  return fx;
}
