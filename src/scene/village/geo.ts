import * as THREE from 'three';
import type { MeshBuilder, PartOpts } from '../MeshBuilder';

/**
 * Petits outils de construction pour le village (murs percés, toits, aiguilles, formes plates).
 * Tout passe par MeshBuilder : la géométrie est fusionnée par bâtiment et par pièce.
 */

/** Ouverture dans un mur. Coordonnées dans le plan du mur : a = x (mur XY) ou z (mur ZY), y = hauteur. */
export type Hole =
  | { kind: 'rect'; a0: number; a1: number; y0: number; y1: number }
  | { kind: 'arch'; a0: number; a1: number; y0: number; y1: number }
  | { kind: 'circle'; ca: number; cy: number; r: number };

/** Plan d'un mur : XY (normale ±z, extrudé vers +z depuis `at`) ou ZY (normale ±x, extrudé vers −x depuis `at`). */
export type WallPlane = 'XY' | 'ZY';

function addHolePath(p: THREE.Path, h: Hole): void {
  if (h.kind === 'rect') {
    p.moveTo(h.a0, h.y0);
    p.lineTo(h.a1, h.y0);
    p.lineTo(h.a1, h.y1);
    p.lineTo(h.a0, h.y1);
    p.lineTo(h.a0, h.y0);
  } else if (h.kind === 'arch') {
    const r = (h.a1 - h.a0) / 2;
    const cx = (h.a0 + h.a1) / 2;
    p.moveTo(h.a0, h.y0);
    p.lineTo(h.a1, h.y0);
    p.lineTo(h.a1, h.y1 - r);
    p.absarc(cx, h.y1 - r, r, 0, Math.PI, false);
    p.lineTo(h.a0, h.y0);
  } else {
    p.absarc(h.ca, h.cy, h.r, 0, Math.PI * 2, false);
  }
}

/** Forme pleine d'une ouverture (pour les vitres). */
export function holeShape(h: Hole): THREE.Shape {
  const s = new THREE.Shape();
  addHolePath(s, h);
  return s;
}

function placeOpts(plane: WallPlane, at: number): PartOpts {
  return plane === 'XY' ? { pos: [0, 0, at] } : { pos: [at, 0, 0], rot: [0, -Math.PI / 2, 0] };
}

/**
 * Panneau extrudé (mur, pignon) : contour polygonal + ouvertures.
 * XY : contour en (x, y), épaisseur de `at` à `at + depth` en z.
 * ZY : contour en (z, y), épaisseur de `at − depth` à `at` en x.
 */
export function panel(
  mb: MeshBuilder,
  plane: WallPlane,
  outline: readonly [number, number][],
  at: number,
  depth: number,
  color: THREE.ColorRepresentation,
  holes: readonly Hole[] = [],
  curveSegments = 8,
): void {
  const s = new THREE.Shape();
  outline.forEach(([a, y], i) => (i === 0 ? s.moveTo(a, y) : s.lineTo(a, y)));
  s.closePath();
  for (const h of holes) {
    const p = new THREE.Path();
    addHolePath(p, h);
    s.holes.push(p);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments });
  mb.add(g, color, placeOpts(plane, at));
}

/** Rectangle (a0..a1 × y0..y1) sous forme de contour. */
export function rectOutline(a0: number, a1: number, y0: number, y1: number): [number, number][] {
  return [
    [a0, y0],
    [a1, y0],
    [a1, y1],
    [a0, y1],
  ];
}

/** Vitres (formes plates) dans les ouvertures, à la cote `at` du plan. */
export function panes(mb: MeshBuilder, plane: WallPlane, holes: readonly Hole[], at: number, color: THREE.ColorRepresentation): void {
  for (const h of holes) mb.add(new THREE.ShapeGeometry(holeShape(h), 8), color, placeOpts(plane, at));
}

/**
 * Encadrements (tranche crème) autour des ouvertures rectangulaires ou en arc, côté `at`
 * (débord de `t` vers l'extérieur du plan), avec un appui de fenêtre.
 */
export function frames(
  mb: MeshBuilder,
  plane: WallPlane,
  holes: readonly Hole[],
  at: number,
  outward: 1 | -1,
  color: THREE.ColorRepresentation,
  t = 0.05,
  sill = true,
): void {
  const w = 0.07;
  for (const h of holes) {
    if (h.kind === 'circle') {
      const g = new THREE.TorusGeometry(h.r + w / 2, w / 2, 3, 14);
      addInPlane(mb, plane, g, color, h.ca, h.cy, at + (outward * t) / 2);
      continue;
    }
    const top = h.kind === 'arch' ? h.y1 - (h.a1 - h.a0) / 2 : h.y1;
    const H = top - h.y0;
    const midY = h.y0 + H / 2;
    // montants
    for (const a of [h.a0 - w / 2, h.a1 + w / 2]) addBoxInPlane(mb, plane, w, H, t, color, a, midY, at + (outward * t) / 2);
    if (h.kind === 'rect') {
      addBoxInPlane(mb, plane, h.a1 - h.a0 + 2 * w, w, t, color, (h.a0 + h.a1) / 2, h.y1 + w / 2, at + (outward * t) / 2);
    } else {
      const r = (h.a1 - h.a0) / 2;
      const g = new THREE.TorusGeometry(r + w / 2, w / 2, 3, 7, Math.PI);
      addInPlane(mb, plane, g, color, (h.a0 + h.a1) / 2, top, at + (outward * t) / 2);
    }
    if (sill && h.y0 > 0.3) {
      addBoxInPlane(mb, plane, h.a1 - h.a0 + 0.2, 0.06, t + 0.08, color, (h.a0 + h.a1) / 2, h.y0 - 0.03, at + (outward * (t + 0.08)) / 2);
    }
  }
}

/** Boîte placée dans le plan d'un mur : (a, y) dans le plan, `n` = cote selon la normale. */
export function addBoxInPlane(
  mb: MeshBuilder,
  plane: WallPlane,
  wa: number,
  h: number,
  d: number,
  color: THREE.ColorRepresentation,
  a: number,
  y: number,
  n: number,
): void {
  if (plane === 'XY') mb.box(wa, h, d, color, { pos: [a, y, n] });
  else mb.box(d, h, wa, color, { pos: [n, y, a] });
}

/** Géométrie plane (XY, face +z) placée dans le plan d'un mur, face vers l'extérieur choisi par la normale. */
export function addInPlane(
  mb: MeshBuilder,
  plane: WallPlane,
  g: THREE.BufferGeometry,
  color: THREE.ColorRepresentation,
  a: number,
  y: number,
  n: number,
  faceNeg = false,
): void {
  if (plane === 'XY') mb.add(g, color, { pos: [a, y, n], rot: [0, faceNeg ? Math.PI : 0, 0] });
  else mb.add(g, color, { pos: [n, y, a], rot: [0, faceNeg ? -Math.PI / 2 : Math.PI / 2, 0] });
}

/**
 * Pan de toit (planche) entre deux points (z, y) à longueur `len` selon x, centré en `xc`.
 * `outward` : côté de la normale (+1 = vers le haut).
 */
export function slab(
  mb: MeshBuilder,
  xc: number,
  len: number,
  zA: number,
  yA: number,
  zB: number,
  yB: number,
  th: number,
  color: THREE.ColorRepresentation,
  lift = 0,
): void {
  const dz = zB - zA;
  const dy = yB - yA;
  const L = Math.hypot(dz, dy);
  const ang = Math.atan2(dy, dz);
  // normale « vers le haut » du pan
  const nz = -Math.sin(ang);
  const ny = Math.cos(ang);
  const sgn = ny >= 0 ? 1 : -1;
  mb.box(len, th, L, color, {
    pos: [xc, (yA + yB) / 2 + sgn * ny * (th / 2 + lift), (zA + zB) / 2 + sgn * nz * (th / 2 + lift)],
    rot: [-ang, 0, 0],
  });
}

/**
 * Toit d'ardoises (ou de tuiles plates) : un pan découpé en `rows` rangées légèrement décalées,
 * pour un effet d'écailles lisible de loin. Pan de (zEave, yEave) à (zRidge, yRidge), long `len` selon x.
 */
export function shingledSlope(
  mb: MeshBuilder,
  xc: number,
  len: number,
  zEave: number,
  yEave: number,
  zRidge: number,
  yRidge: number,
  rows: number,
  colors: readonly THREE.ColorRepresentation[],
): void {
  for (let i = 0; i < rows; i++) {
    const t0 = i / rows;
    const t1 = (i + 1.25) / rows;
    const tt = Math.min(1, t1);
    const zA = zEave + (zRidge - zEave) * t0;
    const yA = yEave + (yRidge - yEave) * t0;
    const zB = zEave + (zRidge - zEave) * tt;
    const yB = yEave + (yRidge - yEave) * tt;
    slab(mb, xc, len, zA, yA, zB, yB, 0.07, colors[i % colors.length] ?? '#888888', 0.02 + (i % 2) * 0.012);
  }
}

/** Aiguille d'horloge : géométrie dont le pivot est au centre du cadran, pointant vers +y. */
export function handGeometry(len: number, width: number, color: THREE.ColorRepresentation, mb: MeshBuilder): THREE.BufferGeometry {
  mb.box(width, len, 0.02, color, { pos: [0, len / 2 - width * 0.6, 0] });
  mb.cylinder(width * 0.9, width * 0.9, 0.03, color, { pos: [0, 0, 0], rot: [Math.PI / 2, 0, 0] }, 8);
  return mb.geometry();
}

/** Cadran d'horloge (face vers +z) : disque blanc, bord coloré, 12 repères. */
export function clockFace(mb: MeshBuilder, x: number, y: number, z: number, r: number, rim: THREE.ColorRepresentation, ink: THREE.ColorRepresentation): void {
  mb.cylinder(r + 0.05, r + 0.05, 0.06, rim, { pos: [x, y, z + 0.03], rot: [Math.PI / 2, 0, 0] }, 14);
  mb.add(new THREE.CircleGeometry(r, 14), '#FFFDF7', { pos: [x, y, z + 0.066] });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const big = i % 3 === 0;
    const rr = r * (big ? 0.78 : 0.82);
    mb.plane(big ? r * 0.1 : r * 0.06, big ? r * 0.2 : r * 0.12, ink, {
      pos: [x + Math.sin(a) * rr, y + Math.cos(a) * rr, z + 0.077],
      rot: [0, 0, -a],
    });
  }
}

/** Étoile plate à 5 branches (plan XY). */
export function starShape(R: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const rr = i % 2 === 0 ? R : r;
    const x = Math.cos(a) * rr;
    const y = Math.sin(a) * rr;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  return s;
}

/**
 * Feuillage : icosaèdre à facettes. MeshToonMaterial n'a pas de flatShading : on recalcule des
 * normales par face (la géométrie de polyèdre n'est pas indexée), ce qui donne le même rendu facetté
 * avec le matériau commun (aucun draw call de plus).
 */
export function blob(mb: MeshBuilder, r: number, color: THREE.ColorRepresentation, o: PartOpts, detail = 1): void {
  const g = new THREE.IcosahedronGeometry(r, detail);
  g.computeVertexNormals();
  mb.add(g, color, o);
}

/** Petite pomme (sphère rouge, queue, feuille). */
export function apple(mb: MeshBuilder, x: number, y: number, z: number, r = 0.07): void {
  mb.sphere(r, '#E8574B', { pos: [x, y + r * 0.9, z], scale: [1, 0.9, 1] }, 7, 5);
  mb.cylinder(r * 0.12, r * 0.12, r * 0.6, '#8C5A3C', { pos: [x, y + r * 1.9, z] }, 4);
  mb.add(new THREE.OctahedronGeometry(r * 0.35, 0), '#5DAE4E', { pos: [x + r * 0.35, y + r * 1.95, z], scale: [1.4, 0.5, 0.8] });
}

// ───────────────────────────── Textures dessinées (créées une seule fois) ─────────────────────────────

/**
 * Fabrique de texture dessinée : renvoie null sous Node (pas de canvas) → le maillage garde une couleur unie.
 * Injectable pour les tests ou un rendu hors DOM.
 */
export type TextureFactory = (w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) => THREE.Texture | null;

export const defaultTextureFactory: TextureFactory = (w, h, draw) => {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
};

/** Tableau noir 512×256 : « A B C » à la craie et une pomme dessinée. */
export function drawBlackboard(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // fond vert ardoise avec quelques traces d'éponge
  ctx.fillStyle = '#2F5D50';
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 0.08;
  ctx.fillStyle = '#FFFFFF';
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.ellipse(40 + i * 70, 60 + ((i * 53) % 140), 60, 18, 0.2 * i, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // lettres à la craie (légèrement élargies : le tableau est vu de biais)
  ctx.save();
  ctx.scale(1.25, 1);
  ctx.fillStyle = '#FDFBF2';
  ctx.font = 'bold 132px "Fredoka", "Trebuchet MS", "Verdana", sans-serif';
  ctx.textBaseline = 'middle';
  const letters: [string, string][] = [
    ['A', '#FDFBF2'],
    ['B', '#FFE38A'],
    ['C', '#A8E0F0'],
  ];
  letters.forEach(([l, c], i) => {
    ctx.fillStyle = c;
    ctx.fillText(l, 14 + i * 86, h * 0.47);
  });
  ctx.restore();
  // trait de craie sous les lettres
  ctx.strokeStyle = '#FDFBF2';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(24, h * 0.8);
  ctx.quadraticCurveTo(170, h * 0.86, 318, h * 0.79);
  ctx.stroke();
  // pomme à la craie de couleur
  const ax = 425;
  const ay = h * 0.55;
  ctx.fillStyle = '#F2705F';
  ctx.beginPath();
  ctx.arc(ax - 26, ay, 44, 0, Math.PI * 2);
  ctx.arc(ax + 26, ay, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(ax, ay + 26, 54, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.ellipse(ax - 34, ay - 14, 10, 16, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#8C5A3C';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(ax, ay - 38);
  ctx.quadraticCurveTo(ax + 4, ay - 62, ax + 14, ay - 74);
  ctx.stroke();
  ctx.fillStyle = '#7DCB6A';
  ctx.beginPath();
  ctx.ellipse(ax + 34, ay - 62, 26, 12, -0.5, 0, Math.PI * 2);
  ctx.fill();
}
