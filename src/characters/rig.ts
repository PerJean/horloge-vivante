import * as THREE from 'three';
import type { OutfitId } from '../core/activities/types';
import { JOINT_NAMES } from '../scene/contracts';
import type { EyeMode, JointName, MouthMode, OutfitExtras, Rig } from '../scene/contracts';
import { MeshBuilder } from '../scene/MeshBuilder';
import { outlineMaterial, vertexBasic, vertexToon } from '../scene/materials';
import { buildFace, headSurfaceZ, headSurfaceYaw, type FaceLayout, type FaceRig } from './face';
import { inflate, revolve } from './geom';
import type { Dims } from './dims';
import { bodyRadiusAt, bodyProfile, dimsFor } from './dims';
import { buildOutfits, type Outfits } from './outfits';
import { HERO, MAITRESSE, MAMAN, PAPA, OUTLINE_COLOR, OUTLINE_WIDTH, RENARD, SOURIS, type CritterParams } from './palette';

/**
 * Fabrique de personnages (docs/conception.md §5) : un squelette de `Group` (l'origine de chaque
 * groupe est le pivot), la géométrie de chaque articulation fusionnée en UN maillage coloré par sommets.
 *
 *   root (au sol, entre les pieds ; regarde +z)
 *   └ hips (0 ; 0,30 ; 0)
 *     ├ body   corps en poire + coque de vêtements
 *     ├ tail   pompon
 *     ├ legL/R → footL/R (coussinets roses sous les pieds)
 *     └ chest  (0 ; 0,17 ; 0)
 *        ├ armL/R (épaule, repos rz ±0,30) → forearmL/R → prise handL/R
 *        ├ prise back (cartable)
 *        └ neck → head (centre ≈ y 0,84) : visage, mèche, earL1→earL2, earR1→earR2, prises hat et mouth
 *
 * Le héros mesure 1,15 u sans les oreilles. Les autres personnages ont le même squelette ;
 * l'échelle globale est portée par `root.scale` (ne pas la modifier de l'extérieur).
 */

export interface CritterRig extends Rig {
  readonly params: CritterParams;
  readonly face: FaceRig;
  /** Pose de repos : Float32Array(J × 9) = [rx, ry, rz, px, py, pz, sx, sy, sz] par articulation (ordre JOINT_NAMES). */
  readonly rest: Float32Array;
  /** Ombre de contact (enfant de root, reste au sol). */
  readonly shadow: THREE.Mesh | null;
  /** Hauteur (repère de root, sans l'échelle) du centre de la tête au repos. */
  readonly headHeight: number;
  /** Contour visible (désactivé en qualité « Économie »). */
  setOutline(on: boolean): void;
  hasOutline(): boolean;
  getEyes(): EyeMode;
  getMouth(): MouthMode;
  getExtras(): Readonly<Required<OutfitExtras>>;
  /** Tous les maillages hors contour. */
  meshes(): THREE.Mesh[];
  /** Maillages du contour (coques inversées). */
  outlineMeshes(): THREE.Mesh[];
}

export interface CritterOptions {
  /** Force le contour (sinon `params.outline`). */
  outline?: boolean;
  /** Tenue de départ (défaut : `jour`). */
  outfit?: OutfitId;
}

function faceLayout(p: CritterParams, d: Dims): FaceLayout {
  const h = d.head;
  const base = { hx: h.r * h.sx, hy: h.r * h.sy, hz: h.r * h.sz };
  const zAt = (y: number): number => base.hz * Math.sqrt(Math.max(0, 1 - (y / base.hy) ** 2));
  if (p.adult) {
    const my = -0.07;
    return { ...base, eyeX: 0.122, eyeY: 0.005, eyeR: 0.056, noseY: -0.045, mouthY: -0.09, muzzle: { y: my, z: zAt(my) - 0.05, rx: 0.13, ry: 0.085, rz: 0.062 } };
  }
  if (p.species === 'renard') {
    const my = -0.085;
    return { ...base, eyeX: 0.15, eyeY: 0.01, eyeR: 0.07, noseY: -0.06, mouthY: -0.12, muzzle: { y: my, z: zAt(my) - 0.03, rx: 0.15, ry: 0.092, rz: 0.13 } };
  }
  if (p.species === 'souris') {
    const my = -0.08;
    return { ...base, eyeX: 0.15, eyeY: -0.015, eyeR: 0.072, noseY: -0.055, mouthY: -0.11, muzzle: { y: my, z: zAt(my) - 0.06, rx: 0.14, ry: 0.092, rz: 0.1 } };
  }
  const my = -0.09;
  return { ...base, eyeX: 0.158, eyeY: -0.025, eyeR: 0.078, noseY: -0.058, mouthY: -0.112, muzzle: { y: my, z: zAt(my) - 0.055, rx: 0.15, ry: 0.098, rz: 0.084 } };
}

function group(name: string, parent: THREE.Object3D, pos: [number, number, number] = [0, 0, 0]): THREE.Group {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(pos[0], pos[1], pos[2]);
  parent.add(g);
  return g;
}

/** Maillage d'une articulation (+ son contour éventuel). */
function finish(
  joint: THREE.Object3D,
  name: string,
  mb: MeshBuilder,
  ob: MeshBuilder | null,
  meshes: THREE.Mesh[],
  outlines: THREE.Mesh[],
): THREE.Mesh | null {
  if (mb.count === 0) return null;
  const mesh = new THREE.Mesh(mb.geometry(), vertexToon('critter'));
  mesh.name = name;
  joint.add(mesh);
  meshes.push(mesh);
  if (ob && ob.count > 0) {
    const o = new THREE.Mesh(inflate(ob.geometry(), OUTLINE_WIDTH), outlineMaterial(OUTLINE_COLOR));
    o.name = `contour:${name}`;
    o.userData.outline = true;
    mesh.add(o);
    outlines.push(o);
  }
  return mesh;
}

/** Ombre de contact partagée (disque à dégradé radial, non éclairé, matériau en cache). */
function critterShadow(radius: number): THREE.Mesh {
  const g = new THREE.CircleGeometry(radius, 20);
  g.rotateX(-Math.PI / 2);
  const n = g.getAttribute('position').count;
  const col = new Float32Array(n * 4);
  const p = g.getAttribute('position');
  for (let i = 0; i < n; i++) {
    const t = Math.min(1, Math.hypot(p.getX(i), p.getZ(i)) / radius);
    col[i * 4] = 0.23;
    col[i * 4 + 1] = 0.18;
    col[i * 4 + 2] = 0.27;
    col[i * 4 + 3] = 0.3 * (1 - t * t);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  g.deleteAttribute('uv');
  const m = new THREE.Mesh(
    g,
    vertexBasic('ombre-personnage', { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
  );
  m.name = 'ombre';
  m.position.y = 0.004;
  m.renderOrder = 1;
  return m;
}

/** Fabrique générique : même squelette pour tous les personnages. */
export function createCritter(params: CritterParams, opts: CritterOptions = {}): CritterRig {
  const p = params;
  const c = p.colors;
  const d = dimsFor(p);
  const withOutline = opts.outline ?? p.outline;
  const meshes: THREE.Mesh[] = [];
  const outlines: THREE.Mesh[] = [];
  const ol = (): MeshBuilder | null => (withOutline ? new MeshBuilder() : null);

  const root = new THREE.Group();
  root.name = `perso:${p.name}`;
  root.scale.setScalar(p.scale);

  // ── Squelette.
  const hips = group('hips', root, [0, d.hipsY, 0]);
  const body = group('body', hips);
  const tail = group('tail', hips, d.tail);
  const legL = group('legL', hips, d.leg);
  const legR = group('legR', hips, [-d.leg[0], d.leg[1], d.leg[2]]);
  const footL = group('footL', legL, d.foot);
  const footR = group('footR', legR, d.foot);
  const chest = group('chest', hips, [0, d.chestY, 0]);
  const armL = group('armL', chest, d.shoulder);
  const armR = group('armR', chest, [-d.shoulder[0], d.shoulder[1], d.shoulder[2]]);
  armL.rotation.z = 0.36;
  armR.rotation.z = -0.36;
  const forearmL = group('forearmL', armL, [0, -d.armLen, 0]);
  const forearmR = group('forearmR', armR, [0, -d.armLen, 0]);
  const neck = group('neck', chest, [0, d.neckY, 0]);
  const head = group('head', neck, [0, d.headY, 0]);

  const hx = d.head.r * d.head.sx;
  const hy = d.head.r * d.head.sy;
  const hz = d.head.r * d.head.sz;
  const lay = faceLayout(p, d);

  // ── Corps (poire) : fourrure ; les vêtements sont des coques à part (outfits.ts).
  {
    const mb = new MeshBuilder();
    const ob = ol();
    const prof = bodyProfile(d);
    mb.add(revolve({ profile: prof, t0: 0, t1: Math.PI, rows: 10, seg: 16, sz: d.body.sz }), c.fur);
    // Ventre clair (visible seulement sans vêtements, ou sous une jupe).
    mb.sphere(d.body.rx * 0.62, c.furLight, { pos: [0, d.body.cy - 0.02, d.body.rx * d.body.sz * 0.62], scale: [1, 1.2, 0.5] }, 10, 6);
    ob?.add(revolve({ profile: prof, t0: 0, t1: Math.PI, rows: 9, seg: 14, sz: d.body.sz, offset: 0.016 }), '#000');
    finish(body, 'corps', mb, ob, meshes, outlines);
  }

  // ── Queue.
  {
    const mb = new MeshBuilder();
    const ob = ol();
    if (p.tail === 'pompon') {
      mb.add(new THREE.IcosahedronGeometry(0.085, 1), c.tail);
      mb.sphere(0.05, c.tail, { pos: [0.045, 0.035, -0.03] }, 6, 5);
      mb.sphere(0.048, c.tail, { pos: [-0.05, 0.02, -0.025] }, 6, 5);
      mb.sphere(0.046, c.tail, { pos: [0.0, -0.045, -0.035] }, 6, 5);
      ob?.add(new THREE.IcosahedronGeometry(0.1, 1), '#000');
    } else if (p.tail === 'thin') {
      // Fine queue de souris qui remonte en boucle.
      mb.torus(0.11, 0.016, c.tail, { pos: [0, 0.11, -0.02], rot: [0, Math.PI / 2, 0] }, Math.PI * 1.3, 5, 14);
      mb.sphere(0.02, c.tail, { pos: [0, 0.2, 0.06] }, 6, 4);
    } else {
      // Queue touffue de renard (bout crème, jamais noir).
      mb.sphere(0.11, c.tail, { pos: [0, 0.1, -0.14], rot: [-0.9, 0, 0], scale: [0.9, 1.7, 0.9] }, 12, 10);
      mb.sphere(0.075, c.furLight, { pos: [0, 0.25, -0.26], rot: [-0.9, 0, 0], scale: [1, 1.2, 1] }, 10, 8);
    }
    finish(tail, 'queue', mb, ob, meshes, outlines);
  }

  // ── Jambes et pieds (coussinets roses sous les pieds : visibles assis).
  const footC: [number, number, number] = [0, -0.012, 0.075];
  const footRad: [number, number, number] = [d.footR * 0.86, d.footR * 0.55, d.footR * 1.5];
  for (const side of [1, -1] as const) {
    const leg = side === 1 ? legL : legR;
    const foot = side === 1 ? footL : footR;
    {
      const mb = new MeshBuilder();
      const ob = ol();
      mb.sphere(d.thighR, c.fur, { pos: [0, 0, 0.01], scale: [1, 1.05, 1.1] }, 12, 8);
      ob?.sphere(d.thighR, '#000', { pos: [0, 0, 0.01], scale: [1, 1.05, 1.1] }, 10, 6);
      finish(leg, side === 1 ? 'cuisseG' : 'cuisseD', mb, ob, meshes, outlines);
    }
    {
      const mb = new MeshBuilder();
      const ob = ol();
      mb.sphere(1, c.fur, { pos: footC, scale: footRad }, 12, 7);
      // Bout de patte plus clair.
      mb.sphere(1, c.furLight, { pos: [0, footC[1] + 0.006, footC[2] + footRad[2] * 0.55], scale: [footRad[0] * 0.8, footRad[1] * 0.75, footRad[2] * 0.5] }, 8, 5);
      // Coussinets : un grand ovale et trois petits « haricots », posés sur la semelle.
      const sole = (x: number, z: number): number => {
        const q = 1 - (x / footRad[0]) ** 2 - ((z - footC[2]) / footRad[2]) ** 2;
        return footC[1] - footRad[1] * Math.sqrt(Math.max(0, q));
      };
      mb.sphere(0.042, c.pads, { pos: [0, sole(0, 0.05) + 0.004, 0.05], scale: [1, 0.3, 1.2] }, 8, 4);
      for (const k of [-1, 0, 1]) {
        const x = k * 0.032;
        const z = 0.135 + (k === 0 ? 0.016 : 0);
        mb.sphere(0.018, c.pads, { pos: [x, sole(x, z) + 0.004, z], scale: [1, 0.35, 1.1] }, 6, 3);
      }
      ob?.sphere(1, '#000', { pos: footC, scale: [footRad[0] + 0.012, footRad[1] + 0.012, footRad[2] + 0.012] }, 10, 6);
      finish(foot, side === 1 ? 'piedG' : 'piedD', mb, ob, meshes, outlines);
    }
  }

  // ── Bras : petit bras rond, avant-bras et patte claire.
  for (const side of [1, -1] as const) {
    const arm = side === 1 ? armL : armR;
    const fore = side === 1 ? forearmL : forearmR;
    {
      const mb = new MeshBuilder();
      const ob = ol();
      const len = d.armLen;
      mb.capsule(d.armR, len, c.fur, { pos: [0, -len / 2, 0] }, 3, 10);
      ob?.capsule(d.armR + 0.016, len, '#000', { pos: [0, -len / 2, 0] }, 2, 8);
      finish(arm, side === 1 ? 'brasG' : 'brasD', mb, ob, meshes, outlines);
    }
    {
      const mb = new MeshBuilder();
      const ob = ol();
      const len = d.foreLen * 0.7;
      mb.capsule(d.foreR, len, c.fur, { pos: [0, -len / 2, 0] }, 3, 10);
      mb.sphere(d.pawR, c.furLight, { pos: [0, -d.foreLen, 0.004], scale: [1, 0.95, 0.92] }, 10, 7);
      ob?.capsule(d.foreR + 0.012, len, '#000', { pos: [0, -len / 2, 0] }, 2, 8);
      ob?.sphere(d.pawR, '#000', { pos: [0, -d.foreLen, 0.004], scale: [1, 0.95, 0.92] }, 10, 6);
      finish(fore, side === 1 ? 'avantBrasG' : 'avantBrasD', mb, ob, meshes, outlines);
    }
  }

  // ── Tête : crâne, museau clair, joues roses, mèche, lunettes, nœud.
  {
    const mb = new MeshBuilder();
    const ob = ol();
    mb.sphere(d.head.r, c.fur, { scale: [d.head.sx, d.head.sy, d.head.sz] }, 22, 14);
    ob?.sphere(d.head.r, '#000', { scale: [d.head.sx, d.head.sy, d.head.sz] }, 18, 12);
    // Museau : tache claire autour du nez et de la bouche (le nez et la bouche sont posés dessus).
    const mz = lay.muzzle;
    mb.sphere(1, c.furLight, { pos: [0, mz.y, mz.z], scale: [mz.rx, mz.ry, mz.rz] }, 14, 8);
    if (p.species === 'renard') {
      // Joues blanches du renardeau.
      for (const s of [1, -1]) {
        mb.sphere(0.1, c.furLight, { pos: [s * 0.2, -0.1, headSurfaceZ(lay, 0.2, -0.1) - 0.04], scale: [1.2, 0.8, 0.6] }, 10, 6);
      }
    }
    // Joues : ovales roses collés au crâne, sous les yeux et vers l'extérieur.
    const cx = lay.eyeX + 0.06;
    const cy = lay.eyeY - lay.eyeR * 1.15;
    const cyaw = headSurfaceYaw(lay, cx, cy);
    for (const s of [1, -1]) {
      mb.sphere(0.052, c.cheeks, {
        pos: [s * cx, cy, headSurfaceZ(lay, cx, cy) - 0.012],
        rot: [0, s * cyaw, 0],
        scale: [1.3, 0.78, 0.35],
      }, 10, 5);
    }
    if (p.tuft) {
      // Mèche blanche : trois petites touffes sur le front (signature).
      const tufts: [number, number, number, number, number, number][] = [
        // x, y, z, rayon, inclinaison avant, inclinaison latérale
        [0, 0.305, 0.1, 0.05, 0.55, 0],
        [-0.052, 0.282, 0.13, 0.041, 0.75, 0.55],
        [0.05, 0.286, 0.128, 0.039, 0.75, -0.6],
      ];
      for (const [x, y, z, r, rx, rz] of tufts) {
        const o = { pos: [x, y * (hy / 0.316), z] as [number, number, number], rot: [rx, 0, rz] as [number, number, number], scale: [0.82, 1.35, 0.82] as [number, number, number] };
        mb.sphere(r, c.tuft, o, 8, 6);
        ob?.sphere(r, '#000', o, 8, 6);
      }
    }
    if (p.glasses) {
      // Lunettes rondes : deux anneaux devant les yeux et un pont.
      const gz = headSurfaceZ(lay, lay.eyeX, lay.eyeY) + 0.03;
      const gyaw = headSurfaceYaw(lay, lay.eyeX, lay.eyeY) * 0.6;
      for (const s of [1, -1]) {
        mb.torus(lay.eyeR * 1.45, 0.011, p.glasses, { pos: [s * lay.eyeX, lay.eyeY, gz], rot: [0, s * gyaw, 0] }, Math.PI * 2, 4, 16);
      }
      mb.torus(0.035, 0.009, p.glasses, { pos: [0, lay.eyeY + 0.02, gz + 0.012] }, Math.PI, 4, 8);
    }
    if (p.headBow) {
      // Nœud sur le côté de la tête (souris).
      const bx = 0.12;
      const by = hy * 0.82;
      const bz = 0.12;
      mb.cone(0.055, 0.1, p.headBow, { pos: [bx + 0.045, by, bz], rot: [0, 0, Math.PI / 2] }, 8);
      mb.cone(0.055, 0.1, p.headBow, { pos: [bx - 0.045, by, bz], rot: [0, 0, -Math.PI / 2] }, 8);
      mb.sphere(0.028, p.headBow, { pos: [bx, by, bz] }, 8, 6);
    }
    finish(head, 'tete', mb, ob, meshes, outlines);
  }

  const face = buildFace(p, head, lay);
  meshes.push(...face.meshes);

  // ── Oreilles.
  const earL1 = group('earL1', head);
  const earR1 = group('earR1', head);
  const earL2 = group('earL2', earL1);
  const earR2 = group('earR2', earR1);
  {
    const sc = p.adult ? 0.88 : 1;
    if (p.ears === 'long') {
      const bx = 0.13 * sc;
      const by = hy * 0.78;
      earL1.position.set(bx, by, -0.05);
      earR1.position.set(-bx, by, -0.05);
      earL1.rotation.set(-0.12, 0, -0.2);
      earR1.rotation.set(-0.12, 0, 0.2);
      // Oreille pliée : pli à mi-hauteur (segment de base plus court, pointe plus longue).
      const fold = p.earFold;
      const lens: [number, number][] = [
        fold ? [0.2 * sc, 0.19 * sc] : [0.26 * sc, 0.13 * sc],
        [0.26 * sc, 0.13 * sc],
      ];
      earL2.position.set(0, (lens[0] as [number, number])[0], 0);
      earR2.position.set(0, (lens[1] as [number, number])[0], 0);
      if (fold) {
        // La pointe retombe mollement vers l'avant, vers le bas et un peu en dehors (signature).
        earL2.rotation.set(2.25, 0.2, -0.45);
      } else {
        earL2.rotation.set(0.12, 0, 0);
      }
      earR2.rotation.set(0.12, 0, 0);
      const pairs = [[earL1, earL2, 'G'], [earR1, earR2, 'D']] as const;
      pairs.forEach(([j1, j2, nm], i) => {
        const [L1, L2] = lens[i] as [number, number];
        const folded = fold && i === 0;
        const r1 = 0.072 * sc;
        const mb1 = new MeshBuilder();
        const ob1 = ol();
        mb1.capsule(r1, L1 - 0.06, c.fur, { pos: [0, L1 / 2 - 0.01, 0], scale: [1, 1, 0.5] }, 3, 10);
        mb1.capsule(r1 * 0.56, L1 - 0.08, c.earInner, { pos: [0, L1 / 2 + 0.005, r1 * 0.38], scale: [1, 1, 0.3] }, 2, 8);
        ob1?.capsule(r1, L1 - 0.06, '#000', { pos: [0, L1 / 2 - 0.01, 0], scale: [1, 1, 0.5] }, 2, 8);
        finish(j1, `oreille${nm}1`, mb1, ob1, meshes, outlines);
        const r2 = (folded ? 0.07 : 0.068) * sc;
        const mb2 = new MeshBuilder();
        const ob2 = ol();
        // La pointe part du pivot (rien ne dépasse derrière le pli).
        const cy = L2 / 2 + r2 * 0.55;
        if (folded) mb2.sphere(r1 * 0.92, c.fur, { scale: [1, 1, 0.5] }, 12, 8);
        mb2.capsule(r2, L2, c.fur, { pos: [0, cy, 0], scale: [1, 1, 0.5] }, 3, 10);
        mb2.capsule(r2 * 0.55, L2 * 0.9, c.earInner, { pos: [0, cy - 0.006, r2 * 0.38], scale: [1, 1, 0.3] }, 2, 8);
        if (folded) ob2?.sphere(r1 * 0.92, '#000', { scale: [1, 1, 0.5] }, 10, 6);
        ob2?.capsule(r2, L2, '#000', { pos: [0, cy, 0], scale: [1, 1, 0.5] }, 2, 8);
        finish(j2, `oreille${nm}2`, mb2, ob2, meshes, outlines);
      });
    } else if (p.ears === 'round') {
      earL1.position.set(0.2, hy * 0.62, -0.03);
      earR1.position.set(-0.2, hy * 0.62, -0.03);
      earL1.rotation.set(-0.1, 0, -0.55);
      earR1.rotation.set(-0.1, 0, 0.55);
      earL2.position.set(0, 0.24, 0);
      earR2.position.set(0, 0.24, 0);
      for (const [j1, nm] of [[earL1, 'G'], [earR1, 'D']] as const) {
        const mb = new MeshBuilder();
        mb.sphere(0.16, c.fur, { pos: [0, 0.13, 0], scale: [1, 1, 0.3] }, 16, 8);
        mb.sphere(0.11, c.earInner, { pos: [0, 0.125, 0.026], scale: [1, 1, 0.22] }, 14, 6);
        finish(j1, `oreille${nm}1`, mb, null, meshes, outlines);
      }
    } else {
      earL1.position.set(0.17, hy * 0.72, -0.03);
      earR1.position.set(-0.17, hy * 0.72, -0.03);
      earL1.rotation.set(-0.08, 0, -0.32);
      earR1.rotation.set(-0.08, 0, 0.32);
      earL2.position.set(0, 0.24, 0);
      earR2.position.set(0, 0.24, 0);
      for (const [j1, nm] of [[earL1, 'G'], [earR1, 'D']] as const) {
        const mb = new MeshBuilder();
        mb.cone(0.11, 0.26, c.fur, { pos: [0, 0.11, 0], scale: [1, 1, 0.45] }, 10);
        mb.cone(0.068, 0.17, c.earInner, { pos: [0, 0.09, 0.024], scale: [1, 1, 0.3] }, 8);
        finish(j1, `oreille${nm}1`, mb, null, meshes, outlines);
      }
    }
  }

  // ── Prises.
  const handL = group('prise:handL', forearmL, [0, -d.foreLen, d.pawR * 0.55]);
  const handR = group('prise:handR', forearmR, [0, -d.foreLen, d.pawR * 0.55]);
  const backY = -0.05;
  const back = group('prise:back', chest, [0, backY, -bodyRadiusAt(d, d.chestY + backY) * d.body.sz - 0.005]);
  const hat = group('prise:hat', head, [0, hy * 0.93, 0.03]);
  const sockets = { handL, handR, back, hat, mouth: face.mouthSocket };

  const joints = {
    hips, body, chest, neck, head,
    earL1, earL2, earR1, earR2,
    armL, forearmL, armR, forearmR,
    legL, footL, legR, footR,
    tail,
  } satisfies Record<JointName, THREE.Group>;

  // ── Tenues (coques partagées) et accessoires.
  const outfits: Outfits = buildOutfits(p, d, joints, sockets, { outline: withOutline });
  meshes.push(...outfits.meshes);
  outlines.push(...outfits.outlines);

  // ── Ombre de contact.
  let shadow: THREE.Mesh | null = null;
  if (p.shadow) {
    shadow = critterShadow(0.36);
    root.add(shadow);
    meshes.push(shadow);
  }

  // ── Pose de repos (pour l'animation : les poses sont des décalages par rapport à elle).
  const rest = new Float32Array(JOINT_NAMES.length * 9);
  JOINT_NAMES.forEach((n, i) => {
    const j = joints[n];
    rest.set([j.rotation.x, j.rotation.y, j.rotation.z, j.position.x, j.position.y, j.position.z, j.scale.x, j.scale.y, j.scale.z], i * 9);
  });

  const headHeight = d.hipsY + d.chestY + d.neckY + d.headY;
  const bounds = { center: new THREE.Vector3(0, headHeight * 0.62, 0.02), radius: headHeight * 0.68 };

  let outlineOn = withOutline;
  outfits.setOutfit(opts.outfit ?? 'jour');

  const rig: CritterRig = {
    root,
    joints,
    sockets,
    params: p,
    face,
    rest,
    shadow,
    headHeight,
    bounds,
    setEyes: (m) => face.setEyes(m),
    setMouth: (m) => face.setMouth(m),
    getEyes: () => face.getEyes(),
    getMouth: () => face.getMouth(),
    setOutfit: (o, extras) => outfits.setOutfit(o, extras),
    getOutfit: () => outfits.getOutfit(),
    getExtras: () => outfits.getExtras(),
    setOutline(on) {
      outlineOn = on && withOutline;
      for (const m of outlines) m.visible = outlineOn;
    },
    hasOutline: () => outlineOn,
    meshes: () => meshes.slice(),
    outlineMeshes: () => outlines.slice(),
    dispose() {
      root.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
      root.removeFromParent();
    },
  };
  return rig;
}

/** Lapinou, le héros (contour activé sauf `outline: false` en qualité « Économie »). */
export function createBunny(opts: CritterOptions = {}): CritterRig {
  return createCritter(HERO, opts);
}

export function createMaman(opts: CritterOptions = {}): CritterRig {
  return createCritter(MAMAN, opts);
}

export function createPapa(opts: CritterOptions = {}): CritterRig {
  return createCritter(PAPA, opts);
}

export function createCopain(kind: 'souris' | 'renard', opts: CritterOptions = {}): CritterRig {
  return createCritter(kind === 'souris' ? SOURIS : RENARD, opts);
}

export function createMaitresse(opts: CritterOptions = {}): CritterRig {
  return createCritter(MAITRESSE, opts);
}
