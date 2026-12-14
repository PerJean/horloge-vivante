import * as THREE from 'three';
import type { SkyState } from '../../core/sky';
import { moonMaterial } from '../env/textures';

/**
 * Bandeaux de décor derrière les fenêtres du mur du fond (z −3) : dégradé de ciel, collines, étoiles.
 * Sans eux, la caméra plongeante verrait l'herbe à travers les fenêtres au lieu du ciel.
 * Ils reçoivent les couleurs du ciel (même SkyState que le dôme) dans applySky.
 * Une petite lune endormie est posée devant le bandeau, derrière la fenêtre de la chambre.
 */

const Z = -3.0;

const VERT = /* glsl */ `
attribute float aV;
attribute float aHill;
varying float vV;
varying float vHill;
varying vec2 vXY;
void main() {
  vV = aV;
  vHill = aHill;
  vXY = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAG = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uHill;
uniform vec3 uHillFar;
uniform float uStars;
varying float vV;
varying float vHill;
varying vec2 vXY;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 col = mix(uHorizon, uTop, smoothstep(vHill - 0.05, 1.0, vV));
  // étoiles (grille pseudo-aléatoire)
  vec2 g = vXY * 5.0;
  vec2 cell = floor(g);
  vec2 f = fract(g) - 0.5;
  float h = hash(cell);
  vec2 o = vec2(hash(cell + 1.7), hash(cell + 3.1)) - 0.5;
  float star = step(0.78, h) * smoothstep(0.1, 0.0, length(f - o * 0.6)) * smoothstep(vHill, vHill + 0.15, vV);
  col = mix(col, vec3(1.0, 0.96, 0.82), clamp(star * uStars, 0.0, 1.0));
  // deux plans de collines
  float far = vHill + 0.07 + 0.05 * sin(vXY.x * 1.7 + 0.4) + 0.03 * sin(vXY.x * 4.3);
  float near = vHill + 0.02 * sin(vXY.x * 2.6 + 2.0) + 0.025 * sin(vXY.x * 0.9);
  col = mix(col, uHillFar, step(vV, far));
  col = mix(col, uHill, step(vV, near));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

export interface Backdrops {
  readonly group: THREE.Group;
  readonly material: THREE.ShaderMaterial;
  /** Lune derrière la fenêtre de la chambre (visible la nuit). */
  readonly moon: THREE.Mesh;
  apply(sky: SkyState): void;
  dispose(): void;
}

interface Band {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** Hauteur de la ligne des collines (0 = bas du bandeau, 1 = haut). */
  hill: number;
}

const BANDS: Band[] = [
  { x0: -6.1, x1: 6.1, y0: -0.1, y1: 2.65, hill: 0.46 },
  { x0: -6.1, x1: 6.1, y0: 2.7, y1: 5.5, hill: 0.56 },
];

function bandGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const v: number[] = [];
  const hill: number[] = [];
  const idx: number[] = [];
  let base = 0;
  for (const b of BANDS) {
    pos.push(b.x0, b.y0, Z, b.x1, b.y0, Z, b.x1, b.y1, Z, b.x0, b.y1, Z);
    v.push(0, 0, 1, 1);
    hill.push(b.hill, b.hill, b.hill, b.hill);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    base += 4;
  }
  // disque derrière l'oculus du grenier (0 ; 7,0), r 0,4
  const seg = 20;
  const cx = 0;
  const cy = 7.0;
  const r = 0.75;
  pos.push(cx, cy, Z + 0.35);
  v.push(0.5);
  hill.push(-1);
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    pos.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r, Z + 0.35);
    v.push(0.5 + Math.sin(a) * 0.5);
    hill.push(-1);
  }
  const c0 = base;
  for (let i = 0; i < seg; i++) idx.push(c0, c0 + 1 + i, c0 + 2 + i);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aV', new THREE.Float32BufferAttribute(v, 1));
  g.setAttribute('aHill', new THREE.Float32BufferAttribute(hill, 1));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

const DAY_HILL = new THREE.Color('#8DC874');
const NIGHT_HILL = new THREE.Color('#25304F');
const DAY_HILL_FAR = new THREE.Color('#B4DDA0');
const NIGHT_HILL_FAR = new THREE.Color('#33406A');
const tmp = new THREE.Color();

export function buildBackdrops(): Backdrops {
  const material = new THREE.ShaderMaterial({
    name: 'bandeaux_fenetres',
    uniforms: {
      uTop: { value: new THREE.Color('#6FB7F2') },
      uHorizon: { value: new THREE.Color('#D2ECFB') },
      uHill: { value: DAY_HILL.clone() },
      uHillFar: { value: DAY_HILL_FAR.clone() },
      uStars: { value: 0 },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    fog: false,
  });
  const mesh = new THREE.Mesh(bandGeometry(), material);
  mesh.name = 'bandeaux';
  const group = new THREE.Group();
  group.name = 'fenetres_decor';
  group.add(mesh);

  // lune derrière la fenêtre de la chambre (x 3,8 → 4,8 ; y 4,25 → 5,05)
  const moon = new THREE.Mesh(moonGeometry(0.26), moonMaterial());
  moon.name = 'lune_fenetre';
  moon.position.set(4.55, 4.74, Z + 0.25);
  moon.renderOrder = 2;
  group.add(moon);

  for (const o of [group, mesh, moon]) {
    o.updateMatrix();
    o.matrixAutoUpdate = false;
  }

  const u = material.uniforms as Record<'uTop' | 'uHorizon' | 'uHill' | 'uHillFar' | 'uStars', THREE.IUniform>;
  return {
    group,
    material,
    moon,
    apply(sky: SkyState): void {
      (u.uTop.value as THREE.Color).setHex(sky.top);
      (u.uHorizon.value as THREE.Color).setHex(sky.horizon);
      (u.uHill.value as THREE.Color).copy(DAY_HILL).lerp(NIGHT_HILL, sky.night);
      // les collines lointaines prennent un peu la couleur de l'horizon (aube rose, couchant)
      tmp.setHex(sky.horizon);
      (u.uHillFar.value as THREE.Color).copy(DAY_HILL_FAR).lerp(NIGHT_HILL_FAR, sky.night).lerp(tmp, 0.25);
      u.uStars.value = sky.stars;
      moon.visible = sky.night > 0.25;
    },
    dispose(): void {
      mesh.geometry.dispose();
      moon.geometry.dispose();
      material.dispose();
    },
  };
}

/** Disque texturé (UV complets) pour la lune. */
export function moonGeometry(r: number): THREE.BufferGeometry {
  return new THREE.PlaneGeometry(r * 2, r * 2);
}
