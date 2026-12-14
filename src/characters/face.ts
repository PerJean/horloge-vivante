import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { EyeMode, MouthMode } from '../scene/contracts';
import { MeshBuilder } from '../scene/MeshBuilder';
import { vertexBasic, vertexToon } from '../scene/materials';
import type { CritterParams } from './palette';

/**
 * Visage : yeux (ouverts / fermés ∪ / heureux ∩ / mi-clos / grands), bouche (ω, neutre, ouverte, « o »,
 * mâche, dents, bâillement) et nez. Chaque élément est construit une fois ; changer d'expression ne fait
 * que basculer `visible`, une échelle ou une position (aucune allocation).
 *
 * Les deux yeux sont fusionnés en UN maillage (et les deux arcs en un autre) : 2 draw calls au lieu de 4.
 * Le maillage des yeux a son origine sur la ligne des yeux : `scale.y` les ferme (clignement).
 */

export const EYE_MODES: readonly EyeMode[] = ['open', 'closed', 'happy', 'half', 'wide'];
export const MOUTH_MODES: readonly MouthMode[] = ['smile', 'neutral', 'open', 'o', 'chew', 'teeth', 'yawn'];

/** Disposition du visage sur la tête (repère de la tête). */
export interface FaceLayout {
  /** Demi-axes de l'ellipsoïde du crâne. */
  hx: number;
  hy: number;
  hz: number;
  eyeX: number;
  eyeY: number;
  /** Rayon de base de l'œil. */
  eyeR: number;
  noseY: number;
  mouthY: number;
  /** Museau (ellipsoïde clair) : centre (0, y, z) et demi-axes. Le nez et la bouche sont posés dessus. */
  muzzle: { y: number; z: number; rx: number; ry: number; rz: number };
}

/** z de la surface de l'ellipsoïde du crâne au point (x, y). */
export function headSurfaceZ(l: FaceLayout, x: number, y: number): number {
  const q = 1 - (x / l.hx) ** 2 - (y / l.hy) ** 2;
  return l.hz * Math.sqrt(Math.max(0, q));
}

/** Lacet de la normale de l'ellipsoïde au point (x, y) : pour « coller » un élément à la surface. */
/** z de la surface du visage (crâne ou museau, le plus en avant) au point (x, y). */
export function faceSurfaceZ(l: FaceLayout, x: number, y: number): number {
  const m = l.muzzle;
  const q = 1 - (x / m.rx) ** 2 - ((y - m.y) / m.ry) ** 2;
  const zm = q > 0 ? m.z + m.rz * Math.sqrt(q) : -1;
  return Math.max(headSurfaceZ(l, x, y), zm);
}

/** Tangage de la surface du museau en (0, y) : pour incliner la bouche. */
function muzzlePitch(l: FaceLayout, y: number): number {
  const m = l.muzzle;
  const q = 1 - ((y - m.y) / m.ry) ** 2;
  if (q <= 0) return 0;
  const z = m.rz * Math.sqrt(q);
  return Math.atan2(-(y - m.y) / (m.ry * m.ry), Math.max(1e-3, z / (m.rz * m.rz)));
}

export function headSurfaceYaw(l: FaceLayout, x: number, y: number): number {
  const z = headSurfaceZ(l, x, y);
  return Math.atan2(x / (l.hx * l.hx), z / (l.hz * l.hz));
}

export function headSurfacePitch(l: FaceLayout, x: number, y: number): number {
  const z = headSurfaceZ(l, x, y);
  return Math.atan2(-y / (l.hy * l.hy), Math.max(1e-3, z / (l.hz * l.hz)));
}

export interface FaceRig {
  /** Groupe des yeux (origine sur la ligne des yeux). */
  eyes: THREE.Group;
  eyesOpen: THREE.Mesh;
  eyesArc: THREE.Mesh;
  mouth: THREE.Group;
  mouthW: THREE.Mesh;
  mouthOpen: THREE.Mesh;
  nose: THREE.Group;
  /** Prise « bouche » (mousse, miettes) : non affectée par les expressions. */
  mouthSocket: THREE.Object3D;
  setEyes(mode: EyeMode): void;
  setMouth(mode: MouthMode): void;
  getEyes(): EyeMode;
  getMouth(): MouthMode;
  /** Ouverture des paupières (clignement, somnolence) : 1 = ouvert, ~0 = fermé. */
  setEyeOpenness(v: number): void;
  /** Frémissement du nez : 1 = repos, 0,8 = pincé. */
  setNoseSquash(v: number): void;
  /** Mastication : v ∈ [−1, 1] (effet seulement avec la bouche `chew`). */
  setChew(v: number): void;
  meshes: THREE.Mesh[];
}

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler();
const tmpV = new THREE.Vector3();
const ONE = new THREE.Vector3(1, 1, 1);

/** Applique une transformation (position, rotation XYZ) à une géométrie. */
function place(g: THREE.BufferGeometry, pos: [number, number, number], rot: [number, number, number]): THREE.BufferGeometry {
  tmpE.set(rot[0], rot[1], rot[2]);
  tmpQ.setFromEuler(tmpE);
  tmpV.set(pos[0], pos[1], pos[2]);
  tmpM.compose(tmpV, tmpQ, ONE);
  g.applyMatrix4(tmpM);
  return g;
}

function mergeOwned(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(geoms, false);
  for (const x of geoms) x.dispose();
  if (!g) throw new Error('Visage : fusion impossible');
  g.computeBoundingSphere();
  return g;
}

/** Un œil ouvert (repère local, regarde +z) : ovale sombre, croissant plus clair, 2 reflets blancs. */
function eyeGeometry(p: CritterParams, R: number, side: 1 | -1): THREE.BufferGeometry {
  const c = p.colors;
  const mb = new MeshBuilder();
  mb.sphere(R, c.eyes, { scale: [0.82, 1.08, 0.42] }, 16, 8);
  // Croissant plus clair en bas : donne de la profondeur et un regard « mouillé ».
  mb.sphere(R * 0.6, c.eyeShine, { pos: [0, -R * 0.5, R * 0.2], scale: [1.05, 0.55, 0.32] }, 10, 5);
  // Reflets : même côté pour les deux yeux (lumière en haut à gauche de l'écran).
  mb.sphere(R * 0.36, '#FFFFFF', { pos: [-R * 0.26, R * 0.4, R * 0.36], scale: [1, 1.08, 0.4] }, 8, 5);
  mb.sphere(R * 0.16, '#FFFFFF', { pos: [R * 0.3, -R * 0.3, R * 0.38], scale: [1, 1, 0.4] }, 6, 4);
  if (p.lashes) {
    // Trois petits cils au coin extérieur.
    for (let i = 0; i < 3; i++) {
      const a = 0.5 + i * 0.32;
      mb.capsule(R * 0.07, R * 0.28, c.eyes, {
        pos: [side * Math.sin(a) * R * 0.95, Math.cos(a) * R * 1.12, 0],
        rot: [0, 0, -side * (a + 0.1)],
      }, 1, 4);
    }
  }
  return mb.geometry();
}

/** Arc « ∩ » (yeux heureux) ; avec scale.y = −1 il devient « ∪ » (yeux fermés). */
function arcGeometry(p: CritterParams, R: number): THREE.BufferGeometry {
  const mb = new MeshBuilder();
  const r = R * 0.7;
  const tube = R * 0.15;
  mb.torus(r, tube, p.colors.eyes, {}, Math.PI, 5, 12);
  mb.sphere(tube, p.colors.eyes, { pos: [r, 0, 0] }, 6, 4);
  mb.sphere(tube, p.colors.eyes, { pos: [-r, 0, 0] }, 6, 4);
  if (p.lashes) {
    mb.capsule(tube * 0.6, R * 0.22, p.colors.eyes, { pos: [r * 1.08, -R * 0.08, 0], rot: [0, 0, 1.2] }, 1, 4);
    mb.capsule(tube * 0.6, R * 0.22, p.colors.eyes, { pos: [-r * 1.08, -R * 0.08, 0], rot: [0, 0, -1.2] }, 1, 4);
  }
  return mb.geometry();
}

export function buildFace(p: CritterParams, head: THREE.Object3D, l: FaceLayout): FaceRig {
  const c = p.colors;
  const eyeMat = vertexBasic('critter-yeux');
  const arcMat = vertexBasic('critter-yeux-arc', { side: THREE.DoubleSide });
  const skin = vertexToon('critter');
  const meshes: THREE.Mesh[] = [];

  // ── Yeux : gros, bas et écartés, tournés selon la normale du crâne.
  const ez = headSurfaceZ(l, l.eyeX, l.eyeY) - l.eyeR * 0.12;
  const yaw = headSurfaceYaw(l, l.eyeX, l.eyeY);
  const pitch = headSurfacePitch(l, l.eyeX, l.eyeY) * 0.6;
  const eyes = new THREE.Group();
  eyes.name = 'yeux';
  eyes.position.set(0, l.eyeY, ez);
  head.add(eyes);
  const openG = mergeOwned([
    place(eyeGeometry(p, l.eyeR, 1), [l.eyeX, 0, 0], [pitch, yaw, 0]),
    place(eyeGeometry(p, l.eyeR, -1), [-l.eyeX, 0, 0], [pitch, -yaw, 0]),
  ]);
  const eyesOpen = new THREE.Mesh(openG, eyeMat);
  eyesOpen.name = 'yeux:ouverts';
  const arcZ = l.eyeR * 0.3;
  const arcG = mergeOwned([
    place(arcGeometry(p, l.eyeR), [l.eyeX, 0, arcZ], [pitch, yaw, 0]),
    place(arcGeometry(p, l.eyeR), [-l.eyeX, 0, arcZ], [pitch, -yaw, 0]),
  ]);
  const eyesArc = new THREE.Mesh(arcG, arcMat);
  eyesArc.name = 'yeux:arcs';
  eyesArc.visible = false;
  eyes.add(eyesOpen, eyesArc);
  meshes.push(eyesOpen, eyesArc);

  // ── Nez (maillage séparé pour le frémissement).
  const nose = new THREE.Group();
  nose.name = 'nez';
  const noseZ = faceSurfaceZ(l, 0, l.noseY);
  nose.position.set(0, l.noseY, noseZ - 0.006);
  const nb = new MeshBuilder();
  if (p.species === 'renard') {
    nb.sphere(0.036, c.nose, { scale: [1.35, 0.95, 0.9] }, 12, 8);
    nb.sphere(0.008, '#FFFFFF', { pos: [0.014, 0.016, 0.026], scale: [1.4, 0.8, 0.5] }, 6, 4);
  } else {
    // Petit cœur arrondi : deux lobes en haut, une pointe en bas.
    nb.sphere(0.024, c.nose, { pos: [-0.014, 0.004, 0], scale: [1, 0.82, 0.72] }, 8, 5);
    nb.sphere(0.024, c.nose, { pos: [0.014, 0.004, 0], scale: [1, 0.82, 0.72] }, 8, 5);
    nb.sphere(0.019, c.nose, { pos: [0, -0.011, 0.002], scale: [1, 0.9, 0.72] }, 8, 5);
    nb.sphere(0.0075, '#FFF4F6', { pos: [-0.012, 0.012, 0.016], scale: [1.4, 0.8, 0.5] }, 6, 4);
  }
  const noseMesh = new THREE.Mesh(nb.geometry(), skin);
  noseMesh.name = 'nez';
  nose.add(noseMesh);
  head.add(nose);
  meshes.push(noseMesh);

  // ── Bouche.
  const mouth = new THREE.Group();
  mouth.name = 'bouche';
  const mz = faceSurfaceZ(l, 0, l.mouthY);
  mouth.position.set(0, l.mouthY, mz + 0.001);
  mouth.rotation.set(Math.min(0.9, muzzlePitch(l, l.mouthY)) * 0.85, 0, 0);
  head.add(mouth);

  const mouthSocket = new THREE.Object3D();
  mouthSocket.name = 'prise:bouche';
  mouthSocket.position.set(0, l.mouthY - 0.01, mz + 0.02);
  head.add(mouthSocket);

  // ω : deux demi-tores ∪ côte à côte, et un petit trait qui monte vers le nez.
  const wb = new MeshBuilder();
  const wr = 0.022;
  const wt = 0.0062;
  wb.torus(wr, wt, c.mouth, { pos: [-wr, 0, 0], rot: [0, 0, Math.PI] }, Math.PI, 4, 10);
  wb.torus(wr, wt, c.mouth, { pos: [wr, 0, 0], rot: [0, 0, Math.PI] }, Math.PI, 4, 10);
  wb.sphere(wt, c.mouth, { pos: [2 * wr, 0, 0] }, 5, 3);
  wb.sphere(wt, c.mouth, { pos: [-2 * wr, 0, 0] }, 5, 3);
  const lineLen = Math.max(0.004, l.noseY - l.mouthY - 0.03);
  wb.capsule(wt * 0.9, lineLen, c.mouth, { pos: [0, lineLen / 2 + 0.002, -0.002] }, 1, 5);
  const mouthW = new THREE.Mesh(wb.geometry(), skin);
  mouthW.name = 'bouche:ω';
  // Bouche ouverte : ovale sombre, langue rose, deux incisives en haut (dents de lapin).
  const ob = new MeshBuilder();
  ob.sphere(0.045, '#6B3A48', { pos: [0, -0.022, 0], scale: [1, 0.85, 0.3] }, 14, 7);
  ob.sphere(0.028, '#F08CA0', { pos: [0, -0.042, 0.007], scale: [1.15, 0.55, 0.3] }, 8, 5);
  if (p.species !== 'renard') {
    ob.box(0.02, 0.024, 0.008, '#FFFFFF', { pos: [-0.011, 0.006, 0.012] });
    ob.box(0.02, 0.024, 0.008, '#FFFFFF', { pos: [0.011, 0.006, 0.012] });
  }
  const mouthOpen = new THREE.Mesh(ob.geometry(), skin);
  mouthOpen.name = 'bouche:ouverte';
  mouthOpen.visible = false;
  mouth.add(mouthW, mouthOpen);
  meshes.push(mouthW, mouthOpen);

  let eyesMode: EyeMode = 'open';
  let mouthMode: MouthMode = 'smile';
  let openness = 1;
  const noseY0 = nose.position.y;

  const applyEyes = (): void => {
    const arc = eyesMode === 'closed' || eyesMode === 'happy';
    eyesOpen.visible = !arc;
    eyesArc.visible = arc;
    eyesArc.scale.y = eyesMode === 'closed' ? -1 : 1;
    eyesArc.position.y = eyesMode === 'closed' ? -l.eyeR * 0.25 : -l.eyeR * 0.1;
    let sx = 1;
    let sy = 1;
    if (eyesMode === 'wide') {
      sx = 1.08;
      sy = 1.14;
    } else if (eyesMode === 'half') {
      sx = 1.04;
      sy = 0.55;
    }
    const k = sy * openness;
    eyesOpen.scale.set(sx, k, 1);
    // La paupière descend : le bas de l'œil reste en place (sauf pour les grands yeux qui s'ouvrent vers le haut).
    eyesOpen.position.y = k < 1 ? -l.eyeR * 1.08 * (1 - k) : 0;
  };

  const applyMouth = (): void => {
    const w = mouthMode === 'smile' || mouthMode === 'neutral' || mouthMode === 'chew';
    mouthW.visible = w;
    mouthOpen.visible = !w;
    mouthW.scale.set(1, 1, 1);
    mouthW.position.set(0, 0, 0);
    switch (mouthMode) {
      case 'neutral':
        mouth.scale.set(0.8, 0.45, 1);
        break;
      case 'open':
        mouth.scale.set(1, 1, 1);
        break;
      case 'o':
        mouth.scale.set(0.62, 0.78, 1);
        break;
      case 'teeth':
        mouth.scale.set(1.5, 0.78, 1);
        break;
      case 'yawn':
        mouth.scale.set(1.2, 1.9, 1);
        break;
      default:
        mouth.scale.set(1, 1, 1);
    }
  };

  applyEyes();
  applyMouth();

  return {
    eyes,
    eyesOpen,
    eyesArc,
    mouth,
    mouthW,
    mouthOpen,
    nose,
    mouthSocket,
    meshes,
    setEyes(mode) {
      if (mode === eyesMode) return;
      eyesMode = mode;
      applyEyes();
    },
    setMouth(mode) {
      if (mode === mouthMode) return;
      mouthMode = mode;
      applyMouth();
    },
    getEyes: () => eyesMode,
    getMouth: () => mouthMode,
    setEyeOpenness(v) {
      const o = Math.max(0.06, Math.min(1, v));
      if (o === openness) return;
      openness = o;
      applyEyes();
    },
    setNoseSquash(v) {
      nose.scale.set(1 + (1 - v) * 0.5, v, 1);
    },
    setChew(v) {
      if (mouthMode !== 'chew') return;
      mouthW.scale.set(1 + 0.2 * v, 1 - 0.4 * v, 1);
      mouthW.position.set(0, 0.006 * v, 0);
      nose.position.y = noseY0 + 0.005 * v;
    },
  };
}
