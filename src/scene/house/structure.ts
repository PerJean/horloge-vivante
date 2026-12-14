import * as THREE from 'three';
import { MeshBuilder } from '../MeshBuilder';
import { C } from './palette';
import { wallXY, wallZY, type Hole, starShape, flatShape, blob, LowBuilder } from './build';

/**
 * Coque de la maison de poupée : dalles, murs extérieurs (crème), tranches blanches, toit à 2 pans en tuiles,
 * cheminée. Les « papiers peints » intérieurs sont posés par chaque pièce.
 */

/** Ouvertures du mur du fond (coordonnées monde x, y). */
export const BACK_HOLES: Hole[] = [
  { kind: 'rect', x0: -2.7, x1: -1.7, y0: 1.1, y1: 2.0 }, // fenêtre cuisine
  { kind: 'rect', x0: 3.5, x1: 4.5, y0: 1.0, y1: 2.0 }, // fenêtre salon
  { kind: 'arch', x0: 0.3, x1: 1.1, y0: 0, y1: 1.8 }, // coulisse cuisine
  { kind: 'arch', x0: 0.6, x1: 1.4, y0: 2.8, y1: 4.6 }, // coulisse chambre
  { kind: 'circle', cx: -3.55, cy: 4.35, r: 0.32 }, // hublot salle de bain
  { kind: 'rect', x0: 3.8, x1: 4.8, y0: 4.25, y1: 5.05 }, // fenêtre chambre
];
export const OCULUS = { cx: 0, cy: 7.0, r: 0.4 };
/** Porte d'entrée (mur gauche) : trou en (z, y). */
export const FRONT_DOOR: Hole = { kind: 'arch', x0: -0.75, x1: 0.15, y0: 0, y1: 1.7 };
/** Porte-fenêtre (mur droit) : trou en (z, y). */
export const FRENCH_DOOR: Hole = { kind: 'rect', x0: -1.15, x1: -0.05, y0: 0, y1: 1.9 };

/** Portes de cloison, en (z, y) : entrée ↔ cuisine (x −3,6), cuisine ↔ salon (arche, x 1,6), sdb ↔ chambre (x −2,2). */
export const DOOR_ENT_CUI: Hole = { kind: 'arch', x0: -0.6, x1: 0.3, y0: 0, y1: 1.85 };
export const DOOR_CUI_SAL: Hole = { kind: 'arch', x0: -0.45, x1: 0.45, y0: 0, y1: 2.05 };
export const DOOR_SDB_CH: Hole = { kind: 'arch', x0: -0.3, x1: 0.6, y0: 2.8, y1: 4.65 };
/** Cloisons (x de la face gauche, épaisseur 0,1). */
export const PARTITIONS = { entCui: -3.65, cuiSal: 1.55, sdbCh: -2.25 } as const;

/** Toit : avant-toit et faîtage. */
export const ROOF = { eaveX: 6.6, eaveY: 5.35, ridgeY: 8.65, z0: -2.6, z1: 2.45 };

export function roofY(x: number): number {
  return ROOF.ridgeY - (ROOF.ridgeY - ROOF.eaveY) * (Math.abs(x) / ROOF.eaveX);
}

export function buildStructure(): MeshBuilder {
  const mb = new LowBuilder();
  const zF = 2.0; // façade ouverte
  const zB = -2.15; // face extérieure du mur du fond

  // ── Dalles (tranches blanches visibles à l'avant) ──
  // (dessus 1,5 cm sous les parquets : pas de scintillement, et la tranche du parquet se voit à l'avant)
  mb.box(12.3, 0.22, zF - zB, C.tranche, { pos: [0, -0.125, (zF + zB) / 2] });
  mb.box(12.3, 0.2, zF - zB, C.tranche, { pos: [0, 2.685, (zF + zB) / 2] });
  mb.box(12.3, 0.2, zF - zB, C.tranche, { pos: [0, 5.5, (zF + zB) / 2] });
  // liseré coloré sous chaque dalle, côté façade (rappel « maison de poupée »)
  for (const y of [2.6, 5.4]) {
    mb.box(12.3, 0.04, 0.04, C.tuile, { pos: [0, y + 0.02, zF - 0.01] });
  }

  // ── Mur du fond (crème, extérieur), percé ──
  wallXY(mb, -6.15, 6.15, -0.2, 5.6, zB, 0.18, C.facade, BACK_HOLES);
  // pignon du grenier avec oculus
  const gable = new THREE.Shape();
  gable.moveTo(-6.15, 5.6);
  gable.lineTo(6.15, 5.6);
  gable.lineTo(0, roofY(0) - 0.25);
  gable.closePath();
  gable.holes.push(new THREE.Path().absarc(OCULUS.cx, OCULUS.cy, OCULUS.r, 0, Math.PI * 2, true));
  mb.add(new THREE.ExtrudeGeometry(gable, { depth: 0.18, bevelEnabled: false, curveSegments: 16 }), C.facade, {
    pos: [0, 0, zB],
  });

  // ── Murs de côté (crème dehors) ──
  wallZY(mb, zB, zF, -0.2, 5.6, -6.15, 0.2, C.facade, [FRONT_DOOR]);
  wallZY(mb, zB, zF, -0.2, 5.6, 5.95, 0.2, C.facade, [FRENCH_DOOR]);
  // tranches avant des murs de côté
  for (const x of [-6.05, 6.05]) mb.box(0.22, 5.8, 0.03, C.tranche, { pos: [x, 2.7, zF + 0.005] });

  // ── Soubassement en pierre (bande basse autour de la maison) ──
  mb.box(0.06, 0.32, 4.25, C.soubassement, { pos: [-6.18, 0.12, -0.075] });
  mb.box(0.06, 0.32, 4.25, C.soubassement, { pos: [6.18, 0.12, -0.075] });
  mb.box(12.42, 0.32, 0.06, C.soubassement, { pos: [0, 0.12, zB - 0.03] });
  // pierres (petits pavés clairs)
  for (let i = 0; i < 9; i++) {
    const z = -1.9 + i * 0.47;
    if (z > -0.85 && z < 0.25) continue; // pas sous la porte
    mb.box(0.03, 0.12, 0.3, C.soubassement2, { pos: [-6.22, 0.12 + (i % 2) * 0.06, z] });
  }

  // ── Encadrements extérieurs (porte d'entrée, porte-fenêtre) ──
  // porte d'entrée : arc blanc + marche + petite lanterne
  mb.box(0.12, 0.06, 1.25, C.tranche, { pos: [-6.2, 0.03, -0.3] });
  mb.box(0.3, 0.1, 1.2, C.soubassement, { pos: [-6.35, 0.05, -0.3] });
  mb.torus(0.47, 0.05, C.tranche, { pos: [-6.18, 1.25, -0.3], rot: [0, Math.PI / 2, 0] }, Math.PI, 6, 16);
  mb.box(0.06, 1.25, 0.08, C.tranche, { pos: [-6.18, 0.62, -0.78] });
  mb.box(0.06, 1.25, 0.08, C.tranche, { pos: [-6.18, 0.62, 0.18] });
  mb.box(0.06, 0.06, 0.18, C.encre, { pos: [-6.2, 1.55, 0.45] });
  mb.cylinder(0.07, 0.09, 0.18, C.jaune, { pos: [-6.28, 1.45, 0.45] }, 8);
  mb.cone(0.11, 0.1, C.encre, { pos: [-6.28, 1.59, 0.45] }, 8);
  // porte-fenêtre : cadre blanc et marche en bois
  mb.box(0.06, 0.08, 1.3, C.tranche, { pos: [6.18, 1.94, -0.6] });
  mb.box(0.06, 1.95, 0.08, C.tranche, { pos: [6.18, 0.97, -1.19] });
  mb.box(0.06, 1.95, 0.08, C.tranche, { pos: [6.18, 0.97, -0.01] });

  // ── Jardinière sous le hublot extérieur… rosiers grimpants sur les murs de côté ──
  for (const [x, side] of [[-6.2, -1], [6.2, 1]] as const) {
    for (let i = 0; i < 7; i++) {
      const y = 0.4 + i * 0.55;
      const z = 1.65 + Math.sin(i * 1.7) * 0.12;
      blob(mb, 0.13, i % 2 ? C.feuillage : C.feuillage2, { pos: [x + side * 0.05, y, z], scale: [0.6, 1, 1] }, 0);
      if (i % 2 === 0) mb.sphere(0.06, C.fleurRose, { pos: [x + side * 0.12, y + 0.08, z + 0.05] }, 8, 6);
    }
  }

  // ── Cloisons (âme blanche ; chaque pièce peint sa face) ──
  wallZY(mb, -1.97, zF, -0.05, 2.6, PARTITIONS.entCui, 0.1, C.tranche, [DOOR_ENT_CUI]);
  wallZY(mb, -1.97, zF, -0.05, 2.6, PARTITIONS.cuiSal, 0.1, C.tranche, [DOOR_CUI_SAL]);
  wallZY(mb, -1.97, zF, 2.75, 5.4, PARTITIONS.sdbCh, 0.1, C.tranche, [DOOR_SDB_CH]);

  // ── Niches sombres derrière les portes de coulisse (on ne doit pas voir le décor du ciel) ──
  for (const h of BACK_HOLES) {
    if (h.kind !== 'arch') continue;
    const w = h.x1 - h.x0;
    mb.box(w + 0.2, h.y1 - h.y0 + 0.1, 0.04, C.arriereCoulisse, { pos: [(h.x0 + h.x1) / 2, (h.y0 + h.y1) / 2, zB - 0.25] });
    // joues de la niche (bois sombre) : on devine un petit passage
    for (const sx of [h.x0 - 0.08, h.x1 + 0.08]) {
      mb.box(0.04, h.y1 - h.y0, 0.28, '#4A4155', { pos: [sx, (h.y0 + h.y1) / 2, zB - 0.12] });
    }
    mb.box(w + 0.2, 0.04, 0.28, '#4A4155', { pos: [(h.x0 + h.x1) / 2, h.y0 + 0.005, zB - 0.12] });
  }

  // ── Grenier : plancher, pignon intérieur en bois, doublage sous le toit ──
  const gableIn = new THREE.Shape();
  gableIn.moveTo(-5.7, 5.6);
  gableIn.lineTo(5.7, 5.6);
  gableIn.lineTo(0, roofY(0) - 0.4);
  gableIn.closePath();
  gableIn.holes.push(new THREE.Path().absarc(OCULUS.cx, OCULUS.cy, OCULUS.r, 0, Math.PI * 2, true));
  mb.add(new THREE.ExtrudeGeometry(gableIn, { depth: 0.015, bevelEnabled: false, curveSegments: 16 }), C.murGrenier, {
    pos: [0, 0, zB + 0.18],
  });
  // poutres verticales du pignon
  for (const x of [-3.2, 3.2]) {
    mb.box(0.12, roofY(x) - 5.75, 0.05, C.boisFonce, { pos: [x, 5.6 + (roofY(x) - 5.75) / 2, zB + 0.21] });
  }
  // cadre de l'oculus
  mb.torus(OCULUS.r + 0.03, 0.05, C.boisFonce, { pos: [OCULUS.cx, OCULUS.cy, zB + 0.2] }, Math.PI * 2, 6, 24);
  mb.box(0.04, OCULUS.r * 2, 0.03, C.boisFonce, { pos: [OCULUS.cx, OCULUS.cy, zB + 0.19] });
  mb.box(OCULUS.r * 2, 0.04, 0.03, C.boisFonce, { pos: [OCULUS.cx, OCULUS.cy, zB + 0.19] });

  // ── Toit à deux pans ──
  buildRoof(mb);

  // ── Cheminée (3,6 ; 6,8 → 8,6 ; −0,8) ──
  mb.box(0.55, 1.8, 0.55, C.cheminee, { pos: [3.6, 7.7, -0.8] });
  for (let i = 0; i < 4; i++) {
    mb.box(0.57, 0.035, 0.57, C.chemineeHaut, { pos: [3.6, 7.75 + i * 0.22, -0.8] });
  }
  mb.box(0.72, 0.14, 0.72, C.chemineeHaut, { pos: [3.6, 8.66, -0.8] });
  mb.box(0.4, 0.06, 0.4, '#5A3A35', { pos: [3.6, 8.74, -0.8] });

  return mb;
}

function buildRoof(mb: MeshBuilder): void {
  const { eaveX, eaveY, ridgeY, z0, z1 } = ROOF;
  const rise = ridgeY - eaveY;
  const L = Math.hypot(eaveX, rise);
  const ang = Math.atan2(rise, eaveX);
  const depth = z1 - z0;
  const zc = (z0 + z1) / 2;
  const th = 0.2;
  const zcIn0 = -1.97;
  for (const side of [-1, 1] as const) {
    // planche de toit (tranche blanche)
    const mx = (side * eaveX) / 2;
    const my = (eaveY + ridgeY) / 2;
    // normale extérieure du pan
    const nx = side * Math.sin(ang);
    const ny = Math.cos(ang);
    mb.box(L + 0.1, th, depth, C.tranche, {
      pos: [mx - nx * th * 0.5, my - ny * th * 0.5, zc],
      rot: [0, 0, -side * ang],
    });
    // rangées de tuiles arrondies (les bouts forment des écailles sur la tranche avant)
    const rows = 13;
    for (let i = 0; i < rows; i++) {
      const t = (i + 0.5) / rows;
      const px = side * eaveX * (1 - t);
      const py = eaveY + rise * t;
      const col = i % 3 === 0 ? C.tuile2 : i % 3 === 1 ? C.tuile : C.tuile3;
      mb.cylinder(0.2, 0.2, depth + 0.04, col, {
        pos: [px + nx * 0.02, py + ny * 0.02, zc],
        rot: [Math.PI / 2, 0, 0],
        scale: [1, 1, 0.55],
      }, 10);
    }
    // doublage intérieur en bois (vu depuis la façade ouverte)
    mb.box(L - 0.25, 0.03, z1 - 0.3 - zcIn0, C.murGrenier, {
      pos: [mx - nx * (th + 0.02), my - ny * (th + 0.02), (z1 - 0.3 + zcIn0) / 2],
      rot: [0, 0, -side * ang],
    });
    // chevrons
    for (let k = 1; k < 4; k++) {
      const t = k / 4;
      mb.box(0.08, 0.08, z1 - 0.3 - zcIn0, C.boisFonce, {
        pos: [side * eaveX * (1 - t) - nx * (th + 0.06), eaveY + rise * t - ny * (th + 0.06), (z1 - 0.3 + zcIn0) / 2],
        rot: [0, 0, -side * ang],
      });
    }
    // planche de rive blanche (bord avant)
    mb.box(L + 0.2, 0.12, 0.08, C.tranche, {
      pos: [mx + nx * 0.1, my + ny * 0.1, z1 + 0.06],
      rot: [0, 0, -side * ang],
    });
  }
  // faîtage
  mb.cylinder(0.16, 0.16, depth + 0.1, C.tuile2, { pos: [0, ridgeY + 0.05, zc], rot: [Math.PI / 2, 0, 0] }, 10);
  // petite étoile décorative au sommet du pignon
  flatShape(mb, starShape(0.2, 0.09), C.jaune, { pos: [0, ridgeY + 0.35, z1 + 0.08] });
  mb.cylinder(0.025, 0.025, 0.3, C.tranche, { pos: [0, ridgeY + 0.12, z1 + 0.06] }, 6);
}
