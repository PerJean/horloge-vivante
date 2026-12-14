import * as THREE from 'three';
import { Xf, heartShape, starShape } from '../build';
import { C } from '../palette';

/**
 * Meubles réutilisables, décrits dans leur repère local (sol en y 0, devant = +z) et posés avec un Xf.
 */

/** Chaise à barreaux (assise à `seat`), dossier à lattes. */
export function chair(x: Xf, seat = 0.48, wood: THREE.ColorRepresentation = C.bois, cushion?: THREE.ColorRepresentation): void {
  const w = 0.42;
  const d = 0.4;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      x.cylinder(0.025, 0.022, seat - 0.04, wood, { pos: [sx * (w / 2 - 0.04), (seat - 0.04) / 2, sz * (d / 2 - 0.04)] }, 6);
    }
  }
  x.roundedBox(w, 0.05, d, 0.02, wood, { pos: [0, seat - 0.045, 0] });
  if (cushion) x.roundedBox(w - 0.05, 0.045, d - 0.05, 0.02, cushion, { pos: [0, seat - 0.002, 0.01] });
  // dossier : 2 montants + 3 lattes
  for (const sx of [-1, 1]) {
    x.cylinder(0.025, 0.025, 0.5, wood, { pos: [sx * (w / 2 - 0.04), seat + 0.22, -d / 2 + 0.03] }, 6);
  }
  for (let i = 0; i < 3; i++) {
    x.box(w - 0.06, 0.045, 0.025, wood, { pos: [0, seat + 0.16 + i * 0.13, -d / 2 + 0.03] });
  }
}

/** Chaise du lapin : haute (assise 0,55), dossier en cœur, coussin rose, repose-pieds. */
export function bunnyChair(x: Xf): void {
  const seat = 0.55;
  const w = 0.46;
  const d = 0.42;
  const wood = C.boisClair;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      x.cylinder(0.028, 0.024, seat - 0.05, wood, { pos: [sx * (w / 2 - 0.05), (seat - 0.05) / 2, sz * (d / 2 - 0.05)] }, 6);
    }
  }
  // repose-pieds
  x.box(w - 0.08, 0.035, 0.05, wood, { pos: [0, 0.2, d / 2 - 0.05] });
  x.roundedBox(w, 0.05, d, 0.02, wood, { pos: [0, seat - 0.065, 0] });
  x.roundedBox(w - 0.04, 0.05, d - 0.04, 0.025, C.rose, { pos: [0, seat - 0.02, 0.01] });
  for (const sx of [-1, 1]) {
    x.cylinder(0.026, 0.026, 0.42, wood, { pos: [sx * (w / 2 - 0.05), seat + 0.18, -d / 2 + 0.04] }, 6);
  }
  x.extrude(heartShape(0.17), 0.04, C.rouge, { pos: [0, seat + 0.36, -d / 2 + 0.02] }, 0.012);
}

/** Petit cadre « dessin d'enfant » (papier + soleil + lapin bâton), face +z. */
export function kidDrawing(x: Xf, w = 0.26, h = 0.2): void {
  x.box(w, h, 0.006, '#FFFFFF', { pos: [0, 0, 0] });
  x.cylinder(0.035, 0.035, 0.004, '#FFC94A', { pos: [-w * 0.28, h * 0.22, 0.004], rot: [Math.PI / 2, 0, 0] }, 10);
  x.box(w * 0.9, 0.02, 0.004, '#7DBA62', { pos: [0, -h * 0.36, 0.004] });
  x.sphere(0.03, '#A8A4AE', { pos: [w * 0.15, -h * 0.12, 0.004], scale: [1, 1, 0.15] }, 8, 6);
  x.sphere(0.022, '#A8A4AE', { pos: [w * 0.15, h * 0.02, 0.004], scale: [1, 1, 0.15] }, 8, 6);
  x.box(0.012, 0.06, 0.004, '#A8A4AE', { pos: [w * 0.13, h * 0.15, 0.004], rot: [0, 0, 0.2] });
  x.box(0.012, 0.06, 0.004, '#A8A4AE', { pos: [w * 0.18, h * 0.15, 0.004], rot: [0, 0, -0.2] });
  x.sphere(0.01, '#2B2633', { pos: [w * 0.14, h * 0.03, 0.008] }, 6, 4);
}

/** Pied de lit / tête de lit « nuage » : 3 bosses (cylindres) sur un rectangle. Face +z, épaisseur e. */
export function cloudBoard(x: Xf, w: number, base: number, top: number, e: number, color: THREE.ColorRepresentation): void {
  x.box(w - 0.1, base, e, color, { pos: [0, base / 2, 0] });
  const r1 = w * 0.25;
  const r2 = (top - base) * 1.0;
  x.cylinder(r1, r1, e, color, { pos: [-w * 0.27, base, 0], rot: [Math.PI / 2, 0, 0] }, 20);
  x.cylinder(r1, r1, e, color, { pos: [w * 0.27, base, 0], rot: [Math.PI / 2, 0, 0] }, 20);
  x.cylinder(r2, r2, e, color, { pos: [0, top - r2, 0], rot: [Math.PI / 2, 0, 0] }, 24);
}

/** Petite étoile plate (face +z). */
export function flatStar(x: Xf, r: number, color: THREE.ColorRepresentation, pos: [number, number, number], rotZ = 0): void {
  x.extrude(starShape(r, r * 0.45), 0.008, color, { pos, rot: [0, 0, rotZ] });
}

/** Plante en pot (feuilles en gouttes autour d'une tige). */
export function pottedPlant(x: Xf, h = 0.9, pot: THREE.ColorRepresentation = C.rouge): void {
  x.cylinder(0.17, 0.13, 0.3, pot, { pos: [0, 0.15, 0] }, 12);
  x.cylinder(0.18, 0.18, 0.04, '#C85A4A', { pos: [0, 0.3, 0] }, 12);
  x.cylinder(0.15, 0.15, 0.02, C.terre, { pos: [0, 0.31, 0] }, 12);
  const leaves = 7;
  for (let i = 0; i < leaves; i++) {
    const a = (i / leaves) * Math.PI * 2 + 0.3;
    const lh = 0.35 + (i % 3) * 0.16;
    const tilt = 0.55 + (i % 2) * 0.25;
    x.cylinder(0.012, 0.012, lh, C.fane, { pos: [Math.cos(a) * 0.06, 0.32 + lh / 2, Math.sin(a) * 0.06], rot: [Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25] }, 4);
    x.sphere(0.13, i % 2 ? C.feuillage : C.feuillage3, {
      pos: [Math.cos(a) * (0.12 + lh * 0.35), 0.32 + lh, Math.sin(a) * (0.12 + lh * 0.35)],
      rot: [Math.sin(a) * tilt, 0, -Math.cos(a) * tilt],
      scale: [1, 0.35, 0.62],
    }, 10, 6);
  }
  void h;
}
