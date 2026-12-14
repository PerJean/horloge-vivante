import * as THREE from 'three';
import type { SkyState } from '../../core/sky';
import { faceted } from '../house/build';
import { MeshBuilder } from '../MeshBuilder';
import { vertexBasic } from '../materials';
import { moonMaterial } from './textures';

/**
 * Dôme du ciel centré sur la caméra : dégradé haut/horizon, 200 étoiles, soleil et lune (visage endormi)
 * en billboard, 6 nuages qui dérivent. Rien n'est alloué à chaque image.
 */

const R = 180;

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAG = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uBelow;
varying vec3 vDir;
void main() {
  float h = vDir.y;
  vec3 col = mix(uHorizon, uTop, smoothstep(0.0, 0.55, h));
  col = mix(col, uBelow, smoothstep(0.0, -0.25, h));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

export interface SkyDome {
  readonly group: THREE.Group;
  apply(sky: SkyState): void;
  /** Recentre sur la caméra, tourne les billboards face à elle, fait dériver les nuages. */
  update(dt: number, camera: THREE.Camera): void;
  dispose(): void;
}

const NIGHT_CLOUD = new THREE.Color('#5A6290');
const WHITE = new THREE.Color('#FFFFFF');
const tmpC = new THREE.Color();
const tmpH = new THREE.Color();

/** Disque à halo radial (couleurs par sommet avec alpha). */
function haloDisc(rCore: number, rHalo: number, core: THREE.ColorRepresentation, halo: THREE.ColorRepresentation): THREE.BufferGeometry {
  const seg = 32;
  const pos: number[] = [];
  const col: number[] = [];
  const c0 = new THREE.Color(core);
  const c1 = new THREE.Color(halo);
  const push = (x: number, y: number, c: THREE.Color, a: number) => {
    pos.push(x, y, 0);
    col.push(c.r, c.g, c.b, a);
  };
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2;
    const a1 = ((i + 1) / seg) * Math.PI * 2;
    // cœur plein
    push(0, 0, c0, 1);
    push(Math.cos(a0) * rCore, Math.sin(a0) * rCore, c0, 1);
    push(Math.cos(a1) * rCore, Math.sin(a1) * rCore, c0, 1);
    // halo qui s'estompe
    push(Math.cos(a0) * rCore, Math.sin(a0) * rCore, c1, 0.5);
    push(Math.cos(a0) * rHalo, Math.sin(a0) * rHalo, c1, 0);
    push(Math.cos(a1) * rHalo, Math.sin(a1) * rHalo, c1, 0);
    push(Math.cos(a0) * rCore, Math.sin(a0) * rCore, c1, 0.5);
    push(Math.cos(a1) * rHalo, Math.sin(a1) * rHalo, c1, 0);
    push(Math.cos(a1) * rCore, Math.sin(a1) * rCore, c1, 0.5);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  return g;
}

/** Générateur pseudo-aléatoire déterministe (mulberry32), pour des étoiles identiques à chaque lancement. */
function rand(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createSkyDome(): SkyDome {
  const group = new THREE.Group();
  group.name = 'ciel';

  // ── Dôme ──
  const domeMat = new THREE.ShaderMaterial({
    name: 'ciel_dome',
    uniforms: {
      uTop: { value: new THREE.Color('#6FB7F2') },
      uHorizon: { value: new THREE.Color('#D2ECFB') },
      uBelow: { value: new THREE.Color('#9FD6EA') },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(R, 24, 12), domeMat);
  dome.name = 'dome';
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  group.add(dome);

  // ── Étoiles (hémisphère haut, côté maison surtout) ──
  const rnd = rand(7);
  const sp: number[] = [];
  for (let i = 0; i < 200; i++) {
    const az = rnd() * Math.PI * 2;
    const el = 0.06 + Math.pow(rnd(), 0.8) * 1.35;
    sp.push(Math.cos(el) * Math.sin(az) * (R - 8), Math.sin(el) * (R - 8), -Math.cos(el) * Math.cos(az) * (R - 8));
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xfff4d6,
    size: 2.6,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });
  starMat.name = 'etoiles';
  const stars = new THREE.Points(starGeo, starMat);
  stars.name = 'etoiles';
  stars.frustumCulled = false;
  stars.renderOrder = -9;
  group.add(stars);

  // ── Soleil (disque + halo) ──
  const sunMat = vertexBasic('soleil', { transparent: true, depthWrite: false, fog: false });
  const sun = new THREE.Mesh(haloDisc(7, 20, '#FFF2B0', '#FFE08A'), sunMat);
  sun.name = 'soleil';
  sun.renderOrder = -8;
  sun.frustumCulled = false;
  group.add(sun);

  // ── Lune (texture au visage endormi) ──
  const moon = new THREE.Mesh(new THREE.PlaneGeometry(22, 22), moonMaterial());
  moon.name = 'lune';
  moon.renderOrder = -8;
  moon.frustumCulled = false;
  group.add(moon);

  // ── Nuages : 6 amas d'icosaèdres fusionnés (1 maillage) ──
  const cb = new MeshBuilder();
  const crnd = rand(42);
  for (let i = 0; i < 6; i++) {
    const az = -1.1 + i * 0.45 + crnd() * 0.2;
    const el = 0.1 + crnd() * 0.16;
    const d = R - 30;
    const cx = Math.sin(az) * Math.cos(el) * d;
    const cy = Math.sin(el) * d;
    const cz = -Math.cos(az) * Math.cos(el) * d;
    const n = 4 + (i % 3);
    for (let k = 0; k < n; k++) {
      const r = 4 + crnd() * 3.5;
      cb.add(faceted(new THREE.IcosahedronGeometry(r, 1)), '#FFFFFF', {
        pos: [cx + (k - n / 2) * 5.5 * Math.cos(az), cy + (k % 2) * 2.2 - (k === 0 || k === n - 1 ? 1.5 : 0), cz + (k - n / 2) * 5.5 * Math.sin(az)],
        scale: [1.2, 0.75, 1],
      });
    }
  }
  const cloudMat = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xffffff, fog: false, transparent: true, opacity: 0.95, depthWrite: false });
  cloudMat.name = 'nuages';
  const clouds = new THREE.Mesh(cb.geometry(), cloudMat);
  clouds.name = 'nuages';
  clouds.frustumCulled = false;
  clouds.renderOrder = -7;
  group.add(clouds);

  // directions du soleil et de la lune (unitaires), recalculées dans apply()
  const sunDir = new THREE.Vector3(-0.45, 0.5, -0.75).normalize();
  const moonDir = new THREE.Vector3(0.42, 0.42, -0.8).normalize();
  let drift = 0;
  const u = domeMat.uniforms as Record<'uTop' | 'uHorizon' | 'uBelow', THREE.IUniform>;

  return {
    group,
    apply(sky: SkyState): void {
      (u.uTop.value as THREE.Color).setHex(sky.top);
      (u.uHorizon.value as THREE.Color).setHex(sky.horizon);
      tmpH.setHex(sky.horizon);
      (u.uBelow.value as THREE.Color).setHex(0x9fd6ea).lerp(tmpH, 0.4).multiplyScalar(1 - 0.6 * sky.night);
      starMat.opacity = sky.stars;
      stars.visible = sky.stars > 0.01;
      // soleil : monte et descend avec sunHeight (décoratif), à gauche derrière la maison
      const el = Math.max(-0.3, 0.06 + 0.5 * sky.sunHeight);
      sunDir.set(-0.55 * Math.cos(el), Math.sin(el), -0.83 * Math.cos(el)).normalize();
      sun.visible = sky.sunHeight > -0.25;
      tmpC.setHex(sky.sunColor);
      sunMat.color.copy(WHITE).lerp(tmpC, 0.5);
      // lune : en haut à droite, visible le soir et la nuit
      const mEl = 0.32 + 0.12 * sky.night;
      moonDir.set(0.5 * Math.cos(mEl), Math.sin(mEl), -0.86 * Math.cos(mEl)).normalize();
      const mo = Math.min(1, Math.max(0, (sky.night - 0.2) / 0.5));
      moonMaterial().opacity = mo;
      moon.visible = mo > 0.01;
      // nuages : blancs le jour, teintés par l'horizon au lever/coucher, bleu-gris la nuit
      cloudMat.color.copy(WHITE).lerp(tmpH, 0.35 * (1 - sky.night)).lerp(NIGHT_CLOUD, sky.night);
    },
    update(dt: number, camera: THREE.Camera): void {
      group.position.copy(camera.position);
      sun.position.copy(sunDir).multiplyScalar(R - 20);
      sun.quaternion.copy(camera.quaternion);
      moon.position.copy(moonDir).multiplyScalar(R - 22);
      moon.quaternion.copy(camera.quaternion);
      drift += dt * 0.004;
      clouds.rotation.y = drift;
    },
    dispose(): void {
      dome.geometry.dispose();
      domeMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      sun.geometry.dispose();
      moon.geometry.dispose();
      clouds.geometry.dispose();
      cloudMat.dispose();
    },
  };
}
