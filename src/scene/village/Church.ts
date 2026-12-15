import * as THREE from 'three';
import { MeshBuilder } from '../MeshBuilder';
import { roomToon, vertexBasic } from '../materials';
import type { RoomId } from '../../core/activities/types';
import type { SkyState } from '../../core/sky';
import { V, VITRAIL } from './palette';
import { CANDLE_STAND, CHURCH, CHURCH_SITE, FAMILY_PEW, PARVIS_LOCAL, PEWS, PEW_ROT } from './layout';
import { blob, clockFace, frames, holeShape, panel, rectOutline, shingledSlope, slab, type Hole } from './geo';
import { type Building, ClockHandsSet, type ClockSpec, type VillageMats, glowStrength, named, roomGlow } from './common';
import { bellProfile } from './School';

/**
 * L'ÉGLISE (repère local : façade longue ouverte vers +z, sol à y 0 ; le groupe est posé en CHURCH_SITE).
 *
 *   x −3,6 ─────────────── nef ─────────────── 3,6 │ clocher (x 3,6 → 5,2 ; z −2,6 → −1)
 *     autel (mur gauche, tourné de ¾)   bancs « en épi »   porte-cierges │ porte (mur droit) → parvis
 *   mur du fond : rosace au-dessus de l'autel, 3 baies à vitraux ; taches colorées au sol (pulsation 8 s).
 *
 * Ton SOBRE : ni clergé ni rite ; un autel nu avec nappe, croix, fleurs, bancs, lumignons.
 *
 * Maillages : coque | intérieur | vitraux | taches de lumière | flammes (instanciées) | cloche |
 * aiguilles (instanciées) | lampes | 2 vantaux = 10 draw calls, ≈ 5 k triangles.
 */
export interface ChurchBuild extends Building {
  /** Fait sonner la cloche pendant `seconds` (balancement amorti). */
  ringBell(seconds?: number): void;
  /** Le nouveau lumignon (0 = éteint, 1 = flamme entière), pour le geste « allumer un lumignon ». */
  setCandle(p: number): void;
  /** Ouvre (1) ou ferme (0) les deux vantaux de la porte. */
  setDoor(open: number): void;
}

const C = CHURCH;
const XI0 = C.x0 + C.wall; // face intérieure du mur gauche
const XI1 = C.x1 - C.wall; // face intérieure du mur droit
const ZI0 = C.zBack + C.wall; // face intérieure du mur du fond
const ZF = C.zFront;
const FY = C.floorY;
const WT = C.wallTop;
const HALF_PI = Math.PI / 2;
const T = C.tower;
const TX = (T.x0 + T.x1) / 2;
const TZ = (T.z0 + T.z1) / 2;

/** Porte (mur droit, plan ZY : a = z). */
const DOOR: Extract<Hole, { kind: 'arch' }> = {
  kind: 'arch',
  a0: C.door.z - C.door.w / 2,
  a1: C.door.z + C.door.w / 2,
  y0: FY,
  y1: FY + C.door.h,
};
/** 3 baies hautes à vitraux sur le mur du fond. */
const BAIE_X = [-0.85, 0.75, 2.35] as const;
const BAIES: Hole[] = BAIE_X.map((x) => ({ kind: 'arch', a0: x - 0.27, a1: x + 0.27, y0: 1.5, y1: 2.95 }) as Hole);
/** Rosace (mur du fond, au-dessus de l'autel : vue de face par la caméra). */
export const ROSACE = { x: -2.45, y: 2.5, r: 0.52 } as const;
const ROSACE_HOLE: Hole = { kind: 'circle', ca: ROSACE.x, cy: ROSACE.y, r: ROSACE.r };
const BACK_HOLES: Hole[] = [...BAIES, ROSACE_HOLE];

/** Autel : contre le mur gauche, tourné de ¾ vers la nef et la caméra (face avant = (sin r, cos r)). */
export const ALTAR = { x: -2.72, z: -0.72, rot: 1.02, w: 1.25, d: 0.52, h: 0.8 } as const;
/** Estrade de l'autel (une marche). */
const STEP = { x0: XI0, x1: -1.9, z0: -1.95, z1: 0.6, h: 0.18 } as const;
/** Tapis rouge à l'avant (de l'estrade vers le porte-cierges). */
const CARPET = { x0: -1.9, x1: 1.75, z0: 0.9, z1: 1.5 } as const;

/** Horloge du clocher (face avant du clocher, vers +z). */
const CLOCK: ClockSpec = { x: TX, y: 3.55, z: T.z1, r: 0.3 };
/** Pivot de la cloche (axe selon z, dans la chambre des cloches). */
const BELL_PIVOT: [number, number, number] = [TX, 5.22, TZ];
const BELL_SCALE = 1.55;

/**
 * Lumignons du porte-cierges : 2 gradins de 4 (0 à 3 devant, 4 à 7 derrière) ; LIT = allumés d'office ;
 * NEW = celui que le lapin allume (devant, à gauche : à portée de main depuis l'ancre egl.cierges).
 */
const CANDLE_LIT = [2, 4, 7] as const;
const CANDLE_NEW = 0;

/** Ajoute une boîte dans le repère d'un objet posé en (x, y, z) et tourné de `r` autour de y. */
function rbox(mb: MeshBuilder, x: number, y: number, z: number, r: number, ox: number, oy: number, oz: number, w: number, h: number, d: number, color: THREE.ColorRepresentation): void {
  const c = Math.cos(r);
  const s = Math.sin(r);
  mb.box(w, h, d, color, { pos: [x + ox * c + oz * s, y + oy, z - ox * s + oz * c], rot: [0, r, 0] });
}

/** Point local (ox, oz) d'un objet posé en (x, z), tourné de r. */
function rpt(x: number, z: number, r: number, ox: number, oz: number): [number, number] {
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [x + ox * c + oz * s, z - ox * s + oz * c];
}

/** Positions (repère local de l'église) des lumignons du porte-cierges. */
function candleSpots(): [number, number, number][] {
  const [sx, , sz] = CANDLE_STAND.pos;
  const out: [number, number, number][] = [];
  for (let tier = 0; tier < 2; tier++) {
    const y = FY + (tier === 0 ? 0.56 : 0.68) + 0.025;
    const z = sz + (tier === 0 ? 0.08 : -0.1);
    for (let k = 0; k < 4; k++) out.push([sx - 0.33 + k * 0.22 + (tier ? 0.06 : 0), y, z]);
  }
  return out;
}

// ─────────────────────────────────── Coque (pierre claire, toit, clocher) ───────────────────────────────────

function buildShell(mb: MeshBuilder): void {
  // Dalle de sol (tranche claire à l'avant) et soubassement
  mb.box(C.x1 - C.x0, FY, ZF - C.zBack, V.pierre3, { pos: [0, FY / 2, (ZF + C.zBack) / 2] });
  mb.box(C.x1 - C.x0 + 0.08, 0.42, 0.05, V.pierre2, { pos: [0, 0.21, C.zBack - 0.025] });
  for (const x of [C.x0 - 0.025, C.x1 + 0.025]) mb.box(0.05, 0.42, ZF - C.zBack, V.pierre2, { pos: [x, 0.21, (ZF + C.zBack) / 2] });

  // Murs percés (pierre claire)
  panel(mb, 'XY', rectOutline(C.x0, C.x1, FY, WT), C.zBack, C.wall, V.pierre, BACK_HOLES, 6);
  panel(mb, 'ZY', rectOutline(C.zBack, ZF, FY, WT), XI0, C.wall, V.pierre);
  panel(mb, 'ZY', rectOutline(C.zBack, ZF, FY, WT), C.x1, C.wall, V.pierre, [DOOR], 6);
  // Tranches avant (maison de poupée) et liseré sous la dalle de plafond
  for (const x of [C.x0 + C.wall / 2, C.x1 - C.wall / 2]) mb.box(C.wall + 0.03, WT, 0.03, V.pierre3, { pos: [x, WT / 2, ZF + 0.015] });
  mb.box(C.x1 - C.x0, C.roofBaseY - WT, ZF - C.zBack, V.pierre3, { pos: [0, (WT + C.roofBaseY) / 2, (ZF + C.zBack) / 2] });
  mb.box(C.x1 - C.x0, 0.05, 0.04, V.toitEglise, { pos: [0, WT + 0.03, ZF + 0.01] });

  // Chaînages d'angle (gros blocs alternés) sur les angles avant visibles
  for (let i = 0; i < 5; i++) {
    const L = i % 2 === 0 ? 0.48 : 0.3;
    const y = 0.62 + i * 0.6;
    mb.box(0.035, 0.4, L, V.pierre3, { pos: [C.x1 + 0.015, y, ZF - L / 2] });
    mb.box(0.035, 0.4, L, V.pierre3, { pos: [C.x0 - 0.015, y, ZF - L / 2] });
  }
  // Porte : voussure de pierre, 2 marches, petite lanterne
  frames(mb, 'ZY', [DOOR], C.x1, 1, V.pierre3, 0.07, false);
  mb.box(0.25, 0.1, C.door.w + 0.5, V.pierre2, { pos: [C.x1 + 0.125, 0.05, C.door.z] });
  mb.box(0.25, 0.05, C.door.w + 0.7, V.pierre2, { pos: [C.x1 + 0.375, 0.025, C.door.z] });
  mb.box(0.2, 0.04, 0.04, V.fer, { pos: [C.x1 + 0.1, 2.62, DOOR.a1 + 0.3] });
  mb.box(0.03, 0.12, 0.03, V.fer, { pos: [C.x1 + 0.2, 2.56, DOOR.a1 + 0.3] });
  mb.cone(0.13, 0.12, V.fer, { pos: [C.x1 + 0.2, 2.46, DOOR.a1 + 0.3], rot: [0, Math.PI / 4, 0] }, 4);
  mb.box(0.12, 0.03, 0.12, V.fer, { pos: [C.x1 + 0.2, 2.2, DOOR.a1 + 0.3] });

  // Contreforts du mur du fond et du mur gauche (silhouette depuis les côtés)
  for (const x of [-1.65, 1.55]) {
    mb.box(0.3, 1.9, 0.32, V.pierre2, { pos: [x, 0.95, C.zBack - 0.16] });
    slab(mb, x, 0.3, C.zBack - 0.32, 1.9, C.zBack, 2.4, 0.08, V.pierre3);
  }

  // Pignons et toit d'ardoises bleu-gris (faîtage selon x)
  const gable: [number, number][] = [
    [ZF, C.roofBaseY - 0.02],
    [ZF, C.roofBaseY + 0.1],
    [C.ridgeZ, C.ridgeY - 0.08],
    [C.zBack, C.roofBaseY + 0.1],
    [C.zBack, C.roofBaseY - 0.02],
  ];
  panel(mb, 'ZY', gable, XI0, C.wall, V.pierre);
  panel(mb, 'ZY', gable, C.x1, C.wall, V.pierre);
  const eaveF = ZF + 0.3;
  const eaveB = C.zBack - 0.3;
  const eaveY = C.roofBaseY - 0.12;
  const len = C.x1 - C.x0 + 0.6;
  const tiles = [V.toitEglise, V.toitEglise3, V.toitEglise2];
  shingledSlope(mb, 0, len, eaveF, eaveY, C.ridgeZ, C.ridgeY, 5, tiles);
  shingledSlope(mb, 0, len, eaveB, eaveY, C.ridgeZ, C.ridgeY, 5, tiles);
  mb.box(len + 0.06, 0.12, 0.22, V.toitEglise2, { pos: [0, C.ridgeY + 0.08, C.ridgeZ] });
  for (const x of [C.x0 - 0.28, C.x1 + 0.28]) {
    slab(mb, x, 0.07, eaveF, eaveY, C.ridgeZ, C.ridgeY, 0.13, V.pierre3, 0.04);
    slab(mb, x, 0.07, eaveB, eaveY, C.ridgeZ, C.ridgeY, 0.13, V.pierre3, 0.04);
  }
  // Petite croix de pierre au sommet du pignon gauche
  mb.box(0.08, 0.42, 0.08, V.pierre3, { pos: [C.x0 - 0.05, C.ridgeY + 0.35, C.ridgeZ] });
  mb.box(0.08, 0.08, 0.28, V.pierre3, { pos: [C.x0 - 0.05, C.ridgeY + 0.42, C.ridgeZ] });

  // ── Clocher (arrière droit) ──
  const tw = T.x1 - T.x0;
  const td = T.z1 - T.z0;
  const belfry0 = 4.3; // bas de la chambre des cloches
  mb.box(tw, belfry0, td, V.pierre, { pos: [TX, belfry0 / 2, TZ] });
  mb.box(tw + 0.08, 0.42, td + 0.08, V.pierre2, { pos: [TX, 0.21, TZ] });
  // chaînages des angles avant du clocher
  for (let i = 0; i < 6; i++) {
    const L = i % 2 === 0 ? 0.36 : 0.22;
    const y = 0.62 + i * 0.6;
    mb.box(L, 0.4, 0.035, V.pierre3, { pos: [T.x1 - L / 2, y, T.z1 + 0.015] });
    mb.box(0.035, 0.4, L, V.pierre3, { pos: [T.x1 + 0.015, y, T.z1 - L / 2] });
  }
  // meurtrière (fente sombre) sous l'horloge
  mb.plane(0.12, 0.5, V.encre, { pos: [TX, 2.2, T.z1 + 0.005] });
  mb.box(0.24, 0.05, 0.06, V.pierre3, { pos: [TX, 1.93, T.z1 + 0.03] });
  // corniche, chambre des cloches à 4 baies cintrées, corniche haute
  mb.box(tw + 0.16, 0.12, td + 0.16, V.pierre3, { pos: [TX, belfry0 + 0.06, TZ] });
  const top = T.top;
  const bh0 = belfry0 + 0.12;
  const arch = (a: number): Hole => ({ kind: 'arch', a0: a - 0.38, a1: a + 0.38, y0: bh0 + 0.15, y1: top - 0.18 });
  const th = 0.16;
  panel(mb, 'XY', rectOutline(T.x0, T.x1, bh0, top), T.z1 - th, th, V.pierre, [arch(TX)], 5);
  panel(mb, 'XY', rectOutline(T.x0, T.x1, bh0, top), T.z0, th, V.pierre, [arch(TX)], 5);
  panel(mb, 'ZY', rectOutline(T.z0 + th, T.z1 - th, bh0, top), T.x1, th, V.pierre, [arch(TZ)], 5);
  panel(mb, 'ZY', rectOutline(T.z0 + th, T.z1 - th, bh0, top), T.x0 + th, th, V.pierre, [arch(TZ)], 5);
  // abat-son : une lame basse dans chaque baie visible (la cloche reste visible au-dessus)
  mb.box(0.74, 0.035, 0.1, V.boisFonce, { pos: [TX, bh0 + 0.22, T.z1 - th / 2], rot: [0.5, 0, 0] });
  mb.box(0.1, 0.035, 0.74, V.boisFonce, { pos: [T.x1 - th / 2, bh0 + 0.22, TZ], rot: [0, 0, -0.5] });
  // poutre qui porte la cloche (axe selon z)
  mb.box(0.12, 0.12, td - 0.1, V.boisFonce, { pos: [TX, BELL_PIVOT[1] + 0.06, TZ] });
  mb.box(tw + 0.18, 0.14, td + 0.18, V.pierre3, { pos: [TX, top + 0.07, TZ] });
  // flèche à 4 pans et croix dorée
  const r = (tw / 2 + 0.12) * Math.SQRT2;
  mb.cone(r, T.spire, V.toitEglise, { pos: [TX, top + 0.14 + T.spire / 2, TZ], rot: [0, Math.PI / 4, 0] }, 4);
  const apex = top + 0.14 + T.spire;
  mb.sphere(0.07, V.or, { pos: [TX, apex + 0.02, TZ] }, 6, 4);
  mb.box(0.05, 0.5, 0.05, V.or, { pos: [TX, apex + 0.3, TZ] });
  mb.box(0.28, 0.05, 0.05, V.or, { pos: [TX, apex + 0.4, TZ] });

  // Cadran (horloge à l'heure réelle : aiguilles instanciées à part)
  clockFace(mb, CLOCK.x, CLOCK.y, CLOCK.z, CLOCK.r, V.toitEglise2, V.encre);
  mb.cylinder(0.03, 0.03, 0.03, V.encre, { pos: [CLOCK.x, CLOCK.y, CLOCK.z + 0.12], rot: [HALF_PI, 0, 0] }, 6);

  // Parvis dallé devant la porte
  const [px, , pz] = PARVIS_LOCAL;
  const flag = [V.pierre2, V.dalle, V.pierre3];
  let f = 0;
  for (let ix = 0; ix < 3; ix++) {
    for (let iz = 0; iz < 3; iz++) {
      const x = C.x1 + 0.7 + ix * 0.5;
      const z = pz - 0.55 + iz * 0.55;
      if (Math.hypot(x - px, z - pz) > 1.15) continue;
      mb.box(0.46, 0.035, 0.5, flag[f++ % flag.length] ?? V.dalle, { pos: [x, 0.0, z] });
    }
  }

  // Verdure autour : arbre rond à l'arrière gauche, buissons, fleurs le long du mur droit
  const tx0 = C.x0 - 1.1;
  const tz0 = C.zBack - 0.9;
  mb.cylinder(0.13, 0.18, 1.8, V.tronc, { pos: [tx0, 0.9, tz0] }, 6);
  blob(mb, 1.05, V.feuillage, { pos: [tx0, 2.45, tz0], scale: [1, 0.95, 1] });
  blob(mb, 0.7, V.feuillage2, { pos: [tx0 + 0.65, 2.1, tz0 + 0.35] }, 0);
  for (const [x, z, rr] of [[C.x0 - 0.5, 0.9, 0.45], [C.x0 - 0.45, -1.1, 0.4], [T.x1 + 0.45, T.z0 + 0.2, 0.42], [C.x1 + 0.4, ZF - 0.15, 0.36]] as const) {
    blob(mb, rr, V.feuillage3, { pos: [x, rr * 0.55, z], scale: [1, 0.8, 1] }, 0);
  }
  const cols = [V.fleurRose, V.fleurBlanche, V.fleurJaune, V.fleurViolette];
  for (let k = 0; k < 4; k++) {
    const z = 0.75 + k * 0.24;
    const x = C.x1 + 0.2 + (k % 2) * 0.1;
    mb.cylinder(0.012, 0.012, 0.26, V.tige, { pos: [x, 0.13, z] }, 3);
    mb.add(new THREE.IcosahedronGeometry(0.07, 0), cols[k] ?? V.fleurRose, { pos: [x, 0.28, z], scale: [1, 0.55, 1] });
  }
}

// ─────────────────────────────────── Intérieur ───────────────────────────────────

function buildInterior(mb: MeshBuilder): void {
  // Dallage en damier (carreaux de 0,5), par-dessus la dalle ; bord avant laissé clair
  const zA = ZI0;
  const zB = ZF - 0.05;
  mb.plane(XI1 - XI0, zB - zA, V.dallage1, { pos: [0, FY + 0.001, (zA + zB) / 2], rot: [-HALF_PI, 0, 0] });
  const c = 0.5;
  for (let ix = 0; XI0 + ix * c < XI1; ix++) {
    for (let iz = 0; zA + iz * c < zB; iz++) {
      if ((ix + iz) % 2) continue;
      const ax = XI0 + ix * c;
      const bx = Math.min(XI1, ax + c);
      const az = zA + iz * c;
      const bz = Math.min(zB, az + c);
      mb.plane(bx - ax, bz - az, V.dallage2, { pos: [(ax + bx) / 2, FY + 0.002, (az + bz) / 2], rot: [-HALF_PI, 0, 0] });
    }
  }
  // Tapis rouge à liseré d'or
  const cw = CARPET.x1 - CARPET.x0;
  const ccx = (CARPET.x0 + CARPET.x1) / 2;
  const ccz = (CARPET.z0 + CARPET.z1) / 2;
  mb.plane(cw, CARPET.z1 - CARPET.z0, V.or, { pos: [ccx, FY + 0.003, ccz], rot: [-HALF_PI, 0, 0] });
  mb.plane(cw - 0.08, CARPET.z1 - CARPET.z0 - 0.08, V.tapis, { pos: [ccx, FY + 0.004, ccz], rot: [-HALF_PI, 0, 0] });

  // Enduits intérieurs (le soir, ils reçoivent la lueur des lampes) et soubassement de pierre
  panel(mb, 'XY', rectOutline(XI0, XI1, FY, WT), ZI0, 0.01, V.egliseMur, BACK_HOLES, 6);
  panel(mb, 'ZY', rectOutline(ZI0, ZF - 0.02, FY, WT), XI1, 0.01, V.egliseMur, [DOOR], 6);
  panel(mb, 'ZY', rectOutline(ZI0, ZF - 0.02, FY, WT), XI0 + 0.01, 0.01, V.egliseMur);
  const lh = 0.7;
  mb.box(XI1 - XI0, lh, 0.02, V.pierre2, { pos: [0, FY + lh / 2, ZI0 + 0.02] });
  mb.box(XI1 - XI0, 0.04, 0.04, V.pierre3, { pos: [0, FY + lh, ZI0 + 0.03] });
  mb.box(0.02, lh, ZF - 0.03 - ZI0, V.pierre2, { pos: [XI0 + 0.02, FY + lh / 2, (ZI0 + ZF - 0.03) / 2] });
  for (const [z0, z1] of [[ZI0, DOOR.a0 - 0.08], [DOOR.a1 + 0.08, ZF - 0.03]] as const) {
    mb.box(0.02, lh, z1 - z0, V.pierre2, { pos: [XI1 - 0.02, FY + lh / 2, (z0 + z1) / 2] });
  }
  // Voûte bleutée (sous-face du plafond) et arcs doubleaux posés sur des pilastres
  mb.plane(XI1 - XI0, ZF - ZI0, V.voute, { pos: [0, WT - 0.002, (ZI0 + ZF) / 2], rot: [HALF_PI, 0, 0] });
  for (const x of [-1.65, 1.55]) {
    mb.box(0.22, 0.14, ZF - ZI0, V.pierre3, { pos: [x, WT - 0.07, (ZI0 + ZF) / 2] });
    mb.box(0.24, WT - FY - 0.14, 0.08, V.pierre3, { pos: [x, (FY + WT - 0.14) / 2, ZI0 + 0.05] });
    mb.box(0.32, 0.08, 0.14, V.pierre3, { pos: [x, WT - 0.18, ZI0 + 0.07] });
  }

  // Baies et rosace : encadrements, plombs
  frames(mb, 'XY', BACK_HOLES, ZI0 + 0.01, 1, V.pierre3, 0.05, true);
  const zl = C.zBack + C.wall / 2 + 0.012;
  for (const x of BAIE_X) {
    mb.box(0.025, 1.18, 0.02, V.plomb, { pos: [x, 2.08, zl] });
    for (const y of [1.88, 2.3]) mb.box(0.54, 0.022, 0.02, V.plomb, { pos: [x, y, zl] });
  }
  for (let i = 0; i < 4; i++) {
    mb.box(0.022, ROSACE.r * 2, 0.02, V.plomb, { pos: [ROSACE.x, ROSACE.y, zl], rot: [0, 0, (i * Math.PI) / 4] });
  }
  mb.torus(ROSACE.r * 0.36, 0.018, V.plomb, { pos: [ROSACE.x, ROSACE.y, zl] }, Math.PI * 2, 3, 12);

  // ── Estrade et autel (sobre) ──
  mb.box(STEP.x1 - STEP.x0, STEP.h, STEP.z1 - STEP.z0, V.pierre3, { pos: [(STEP.x0 + STEP.x1) / 2, FY + STEP.h / 2, (STEP.z0 + STEP.z1) / 2] });
  mb.box(0.05, 0.03, STEP.z1 - STEP.z0 + 0.02, V.or, { pos: [STEP.x1 + 0.005, FY + STEP.h - 0.015, (STEP.z0 + STEP.z1) / 2] });
  const ay = FY + STEP.h;
  const { x: ax, z: az, rot: ar, w: aw, d: ad, h: ah } = ALTAR;
  rbox(mb, ax, ay, az, ar, 0, ah / 2, 0, aw, ah, ad, V.pierre3);
  rbox(mb, ax, ay, az, ar, 0, ah + 0.02, 0, aw + 0.1, 0.04, ad + 0.08, V.nappe);
  rbox(mb, ax, ay, az, ar, 0, ah - 0.18, ad / 2 + 0.045, aw + 0.1, 0.36, 0.015, V.nappe);
  rbox(mb, ax, ay, az, ar, 0, ah - 0.34, ad / 2 + 0.055, aw + 0.1, 0.05, 0.015, V.or);
  rbox(mb, ax, ay, az, ar, 0, ah - 0.15, ad / 2 + 0.056, 0.05, 0.2, 0.012, V.or);
  rbox(mb, ax, ay, az, ar, 0, ah - 0.1, ad / 2 + 0.056, 0.16, 0.05, 0.012, V.or);
  // chandeliers (les flammes sont instanciées)
  for (const ox of [-0.45, 0.45]) {
    const [cx, cz] = rpt(ax, az, ar, ox, -0.05);
    mb.cylinder(0.07, 0.08, 0.04, V.bronze, { pos: [cx, ay + ah + 0.06, cz] }, 6);
    mb.cylinder(0.022, 0.03, 0.16, V.bronze, { pos: [cx, ay + ah + 0.15, cz] }, 6);
    mb.cylinder(0.035, 0.035, 0.24, V.cire, { pos: [cx, ay + ah + 0.35, cz] }, 6);
  }
  // croix de bois debout derrière l'autel
  const [kx, kz] = rpt(ax, az, ar, 0, -0.55);
  rbox(mb, kx, ay, kz, ar, 0, 0.95, 0, 0.1, 1.9, 0.08, V.bois);
  rbox(mb, kx, ay, kz, ar, 0, 1.4, 0, 0.66, 0.1, 0.08, V.bois);
  rbox(mb, kx, ay, kz, ar, 0, 0.06, 0, 0.32, 0.12, 0.28, V.boisFonce);
  // deux vases de fleurs au bord de l'estrade
  const fl = [V.fleurBlanche, V.fleurJaune, V.fleurRose];
  for (const [vx, vz] of [[-2.15, 0.35], [-2.2, -1.75]] as const) {
    mb.cylinder(0.09, 0.07, 0.3, V.bronze, { pos: [vx, ay + 0.15, vz] }, 6);
    blob(mb, 0.16, V.feuillage, { pos: [vx, ay + 0.4, vz], scale: [1, 0.8, 1] }, 0);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + vx;
      mb.add(new THREE.OctahedronGeometry(0.065, 0), fl[k] ?? V.fleurBlanche, { pos: [vx + Math.cos(a) * 0.1, ay + 0.5, vz + Math.sin(a) * 0.1] });
    }
  }

  // ── Bancs « en épi » (tournés vers l'autel, de ¾ vers la caméra) ──
  const seat = FY + C.pewSeatH;
  for (const p of PEWS) {
    const [x, , z] = p.center;
    const L = p.length;
    const r = PEW_ROT;
    rbox(mb, x, 0, z, r, 0, seat - 0.03, 0, L, 0.06, 0.42, V.bois);
    rbox(mb, x, 0, z, r, 0, seat + 0.26, -0.23, L, 0.38, 0.05, V.bois);
    rbox(mb, x, 0, z, r, 0, seat + 0.47, -0.235, L + 0.04, 0.05, 0.09, V.boisFonce);
    for (const ox of [-L / 2 + 0.03, L / 2 - 0.03]) rbox(mb, x, 0, z, r, ox, (FY + seat + 0.42) / 2, -0.04, 0.06, seat + 0.42 - FY, 0.5, V.boisFonce);
    rbox(mb, x, 0, z, r, 0, FY + 0.12, 0.32, L - 0.12, 0.05, 0.1, V.boisFonce);
    // un petit livre de chants au bout du banc
    rbox(mb, x, 0, z, r, L / 2 - 0.22, seat + 0.025, 0.05, 0.14, 0.04, 0.19, [V.sarcelle, V.tapis, V.bleu][PEWS.indexOf(p) % 3] ?? V.sarcelle);
  }
  // coussin rouge du lapin (le lapin est assis dessus : egl.banc)
  const [fx, , fz] = FAMILY_PEW.center;
  mb.box(0.5, C.cushionH, 0.36, V.coussin, { pos: [fx, seat + C.cushionH / 2, fz], rot: [0, PEW_ROT, 0] });

  // ── Porte-cierges (fer, 2 gradins de 4 lumignons), boîte de cierges neufs ──
  const [sx, , sz] = CANDLE_STAND.pos;
  for (const dx of [-0.44, 0.44]) {
    for (const dz of [-0.2, 0.16]) mb.box(0.03, 0.68, 0.03, V.fer, { pos: [sx + dx, FY + 0.34, sz + dz] });
  }
  mb.box(0.98, 0.03, 0.2, V.fer, { pos: [sx, FY + 0.56, sz + 0.08] });
  mb.box(0.98, 0.03, 0.2, V.fer, { pos: [sx, FY + 0.68, sz - 0.1] });
  mb.box(0.98, 0.03, 0.03, V.bronze, { pos: [sx, FY + 0.6, sz + 0.18] });
  mb.box(0.9, 0.025, 0.3, V.fer, { pos: [sx, FY + 0.12, sz - 0.02] });
  candleSpots().forEach(([x, y, z], i) => {
    mb.cylinder(0.05, 0.042, 0.07, i % 3 === 1 ? V.moutarde : V.tapis, { pos: [x, y + 0.035, z] }, 5);
    mb.disc(0.04, V.cire, { pos: [x, y + 0.072, z] }, 5);
  });
  mb.box(0.24, 0.1, 0.16, V.bois, { pos: [sx + 0.62, FY + 0.05, sz - 0.05] });
  for (let k = 0; k < 4; k++) mb.cylinder(0.022, 0.022, 0.06, V.cire, { pos: [sx + 0.54 + k * 0.05, FY + 0.12, sz - 0.05] }, 5);

  // Bénitier près de la porte (pierre)
  mb.cylinder(0.06, 0.09, 0.62, V.pierre2, { pos: [XI1 - 0.25, FY + 0.31, DOOR.a0 - 0.45] }, 6);
  mb.cylinder(0.2, 0.12, 0.14, V.pierre3, { pos: [XI1 - 0.25, FY + 0.69, DOOR.a0 - 0.45] }, 8);
  mb.disc(0.16, V.bleu, { pos: [XI1 - 0.25, FY + 0.755, DOOR.a0 - 0.45] }, 8);

  // Suspensions (chaîne et monture de fer ; les globes sont dans le maillage des lampes)
  for (const x of LAMPS_X) {
    mb.box(0.015, 0.6, 0.015, V.fer, { pos: [x, WT - 0.3, LAMP_Z] });
    mb.torus(0.17, 0.015, V.fer, { pos: [x, WT - 0.62, LAMP_Z], rot: [HALF_PI, 0, 0] }, Math.PI * 2, 3, 8);
    mb.cone(0.08, 0.08, V.fer, { pos: [x, WT - 0.58, LAMP_Z] }, 6);
  }
}

const LAMPS_X = [-0.45, 1.6] as const;
const LAMP_Z = -0.55;

// ─────────────────────────────────── Vitraux et taches de lumière ───────────────────────────────────

/** Verres colorés (non éclairés : ils « brillent ») dans les baies et la rosace. */
function buildGlass(mb: MeshBuilder): void {
  const z = C.zBack + C.wall / 2;
  BAIES.forEach((h, i) => {
    if (h.kind !== 'arch') return;
    const base = VITRAIL[(i * 3) % VITRAIL.length] ?? V.bleu;
    mb.add(new THREE.ShapeGeometry(holeShape(h), 5), base, { pos: [0, 0, z] });
    const cx = (h.a0 + h.a1) / 2;
    // médaillon (losange) et bandeau bas d'autres couleurs, juste devant
    mb.add(new THREE.CircleGeometry(0.17, 4), VITRAIL[(i * 3 + 1) % VITRAIL.length] ?? V.jaune, { pos: [cx, 2.3, z + 0.004] });
    mb.plane(h.a1 - h.a0, 0.36, VITRAIL[(i * 3 + 2) % VITRAIL.length] ?? V.rouge, { pos: [cx, h.y0 + 0.18, z + 0.004] });
  });
  // Rosace : 8 secteurs colorés et un cœur doré
  for (let k = 0; k < 8; k++) {
    const g = new THREE.CircleGeometry(ROSACE.r, 2, (k / 8) * Math.PI * 2, Math.PI / 4);
    mb.add(g, VITRAIL[k] ?? V.bleu, { pos: [ROSACE.x, ROSACE.y, z] });
  }
  mb.add(new THREE.CircleGeometry(ROSACE.r * 0.34, 8), V.jaune, { pos: [ROSACE.x, ROSACE.y, z + 0.004] });
}

/** Taches de lumière colorée au sol (sous chaque baie et sous la rosace), additives. */
function buildSpots(mb: MeshBuilder): void {
  const y = FY + 0.006;
  // positions choisies pour rester visibles entre les bancs
  const spots: [number, number, number][] = [
    [-1.45, 0.3, 0],
    [1.45, 0.55, 3],
    [2.8, -0.55, 6],
  ];
  for (const [x, z, c0] of spots) {
    for (let k = 0; k < 3; k++) {
      mb.plane(0.17, 0.85, VITRAIL[(c0 + k) % VITRAIL.length] ?? V.jaune, {
        pos: [x + (k - 1) * 0.18, y, z],
        rot: [-HALF_PI, 0, 0.22],
      });
    }
  }
  // la rosace : couronne de 8 secteurs étirée, devant l'estrade
  for (let k = 0; k < 8; k++) {
    const g = new THREE.CircleGeometry(0.42, 2, (k / 8) * Math.PI * 2, Math.PI / 4);
    g.rotateX(-HALF_PI);
    mb.add(g, VITRAIL[k] ?? V.bleu, { pos: [-1.5, y + 0.001, 1.2], scale: [1, 1, 1.45] });
  }
}

/** Flamme (goutte de révolution) colorée par sommets : cœur clair en bas, pointe orangée. */
function flameGeometry(): THREE.BufferGeometry {
  const pts = [
    [0.0, 0.0],
    [0.024, 0.014],
    [0.03, 0.04],
    [0.02, 0.075],
    [0.0, 0.115],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(pts, 6);
  g.deleteAttribute('uv');
  const pos = g.getAttribute('position');
  const col = new Float32Array(pos.count * 3);
  const lo = new THREE.Color(V.flammeCoeur);
  const hi = new THREE.Color(V.flamme);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    tmp.copy(lo).lerp(hi, Math.min(1, pos.getY(i) / 0.08));
    col[i * 3] = tmp.r;
    col[i * 3 + 1] = tmp.g;
    col[i * 3 + 2] = tmp.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** Cloche (pivot à l'axe, bouche vers le bas) + battant, joug de bois. */
function bellGeometry(): THREE.BufferGeometry {
  const mb = new MeshBuilder();
  const s = BELL_SCALE;
  const hgt = 0.36 * s;
  mb.box(0.16, 0.1, 0.5, V.boisFonce, { pos: [0, -0.02, 0] });
  mb.lathe(bellProfile(s), V.bronze, { pos: [0, -0.08 - hgt, 0] }, 10);
  mb.disc(0.2 * s, V.bronzeFonce, { pos: [0, -0.078 - hgt, 0], rot: [Math.PI, 0, 0] }, 10);
  mb.cylinder(0.015, 0.015, hgt * 0.8, V.fer, { pos: [0, -0.08 - hgt * 0.45, 0] }, 4);
  mb.sphere(0.05, V.fer, { pos: [0, -0.08 - hgt * 0.85, 0] }, 6, 4);
  return mb.geometry();
}

/** Un vantail de porte (bois, pentures noires), pivot au gond, s'étend vers +z local (ou −z si `neg`). */
function doorLeaf(neg: boolean): THREE.BufferGeometry {
  const mb = new MeshBuilder();
  const s = neg ? -1 : 1;
  const w = C.door.w / 2 - 0.01;
  const h = C.door.h - C.door.w / 2; // partie droite du vantail (l'arc reste ouvert)
  mb.box(0.06, h, w, V.boisFonce, { pos: [0, h / 2, (s * w) / 2] });
  for (const y of [0.35, h - 0.3]) mb.box(0.075, 0.05, w * 0.8, V.fer, { pos: [0, y, s * w * 0.4] });
  mb.sphere(0.03, V.or, { pos: [0.05, h * 0.55, s * (w - 0.08)] }, 5, 3);
  return mb.geometry();
}

// ─────────────────────────────────── Assemblage ───────────────────────────────────

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

export function buildChurch(mats: VillageMats): ChurchBuild {
  const group = new THREE.Group();
  group.name = 'eglise';
  group.position.set(...CHURCH_SITE.pos);
  group.rotation.y = CHURCH_SITE.rotY;

  const shell = new MeshBuilder();
  buildShell(shell);
  group.add(named(shell.mesh(mats.shell), 'eglise_coque'));

  const interiorMat = roomToon('eglise');
  const inner = new MeshBuilder();
  buildInterior(inner);
  group.add(named(inner.mesh(interiorMat), 'eglise_interieur'));

  // Vitraux : couleur multipliée par le jour (un peu éteints la nuit)
  const glassMat = mats.own(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  glassMat.name = 'village:vitraux';
  const glass = new MeshBuilder();
  buildGlass(glass);
  group.add(named(glass.mesh(glassMat), 'eglise_vitraux'));

  // Taches de vitrail au sol : plans transparents, pulsation lente (8 s). Le mélange normal (et non additif)
  // garde la couleur du verre sur un dallage clair (l'additif blanchissait tout).
  const spotMat = mats.own(
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  spotMat.name = 'village:taches';
  const sp = new MeshBuilder();
  buildSpots(sp);
  const spots = named(sp.mesh(spotMat), 'eglise_taches');
  spots.renderOrder = 2;
  group.add(spots);

  // Lampes (globes) : 2 suspensions + la lanterne de la porte
  const lamps = new MeshBuilder();
  for (const x of LAMPS_X) lamps.sphere(0.1, '#FFFFFF', { pos: [x, WT - 0.7, LAMP_Z] }, 7, 4);
  lamps.sphere(0.095, '#FFFFFF', { pos: [C.x1 + 0.2, 2.3, DOOR.a1 + 0.3], scale: [1, 1.15, 1] }, 6, 4);
  group.add(named(lamps.mesh(mats.lamp), 'eglise_lampes'));

  // Aiguilles de l'horloge du clocher
  const clocks = new ClockHandsSet([CLOCK], mats.ink);
  clocks.mesh.name = 'eglise_aiguilles';
  group.add(clocks.mesh);

  // Flammes : 2 cierges de l'autel + lumignons allumés + le nouveau (1 draw call)
  const flamePos: [number, number, number][] = [];
  for (const ox of [-0.45, 0.45]) {
    const [cx, cz] = rpt(ALTAR.x, ALTAR.z, ALTAR.rot, ox, -0.05);
    flamePos.push([cx, FY + STEP.h + ALTAR.h + 0.475, cz]);
  }
  const cs = candleSpots();
  for (const i of CANDLE_LIT) {
    const p = cs[i] as [number, number, number];
    flamePos.push([p[0], p[1] + 0.075, p[2]]);
  }
  const np = cs[CANDLE_NEW] as [number, number, number];
  flamePos.push([np[0], np[1] + 0.075, np[2]]);
  const newIdx = flamePos.length - 1;
  const flames = new THREE.InstancedMesh(flameGeometry(), vertexBasic('village:flamme'), flamePos.length);
  flames.name = 'eglise_flammes';
  flames.frustumCulled = false;
  group.add(flames);
  let candle = 0;

  // Cloche (partie mobile)
  const bell = new THREE.Group();
  bell.name = 'eglise_cloche';
  bell.position.set(...BELL_PIVOT);
  bell.add(new THREE.Mesh(bellGeometry(), mats.shell));
  group.add(bell);
  let ringLeft = 0;
  let ringTotal = 0;
  let ringT = 0;

  // Porte à deux vantaux (gonds aux bords de l'ouverture, face extérieure) : s'ouvrent vers le parvis
  const leafA = new THREE.Group();
  leafA.name = 'eglise_porte_a';
  leafA.position.set(C.x1 + 0.03, FY, DOOR.a0);
  leafA.add(new THREE.Mesh(doorLeaf(false), mats.shell));
  const leafB = new THREE.Group();
  leafB.name = 'eglise_porte_b';
  leafB.position.set(C.x1 + 0.03, FY, DOOR.a1);
  leafB.add(new THREE.Mesh(doorLeaf(true), mats.shell));
  group.add(leafA, leafB);
  const setDoor = (open: number): void => {
    const a = Math.min(1, Math.max(0, open)) * 1.5;
    leafA.rotation.y = a; // tourne vers +x (dehors)
    leafB.rotation.y = -a;
  };
  setDoor(1);

  let t = 0;
  let night = 0;

  const parts: Record<string, THREE.Object3D> = {
    eglise_cloche: bell,
    eglise_horloge: clocks.mesh,
    eglise_flammes: flames,
    eglise_taches: spots,
    eglise_porte_a: leafA,
    eglise_porte_b: leafB,
  };

  return {
    group,
    parts,
    ringBell(seconds = 6): void {
      ringTotal = Math.max(0.5, seconds);
      ringLeft = ringTotal;
      ringT = 0;
    },
    setCandle(p: number): void {
      candle = Math.min(1, Math.max(0, p));
    },
    setDoor,
    update(dt: number, now: Date): void {
      t += dt;
      clocks.update(now);
      // Vitrail : pulsation lente de 8 s (éteint la nuit)
      spotMat.opacity = 0.32 * (0.65 + 0.35 * Math.sin((t * Math.PI * 2) / 8)) * (1 - night);
      // Flammes : vacillement (hauteur, largeur, inclinaison), sans allocation
      for (let i = 0; i < flamePos.length; i++) {
        const p = flamePos[i] as [number, number, number];
        const ph = i * 1.93;
        const k = i === newIdx ? candle : 1;
        const sy = (1 + 0.16 * Math.sin(t * 11 + ph) + 0.08 * Math.sin(t * 23.7 + ph * 2)) * k;
        const sx = (1 - 0.07 * Math.sin(t * 13.3 + ph)) * k;
        _e.set(0.09 * Math.sin(t * 5.1 + ph * 1.3), 0, 0.12 * Math.sin(t * 7.3 + ph));
        _q.setFromEuler(_e);
        _p.set(p[0], p[1], p[2]);
        _s.set(Math.max(1e-4, sx), Math.max(1e-4, sy), Math.max(1e-4, sx));
        _m.compose(_p, _q, _s);
        flames.setMatrixAt(i, _m);
      }
      flames.instanceMatrix.needsUpdate = true;
      // Cloche : balancement amorti autour de l'axe z (période 1,6 s)
      if (ringLeft > 0) {
        ringLeft = Math.max(0, ringLeft - dt);
        ringT += dt;
        const env = Math.min(1, ringT / 0.8) * Math.min(1, ringLeft / (ringTotal * 0.5));
        bell.rotation.z = 0.38 * env * Math.sin((ringT * Math.PI * 2) / 1.6);
      } else if (bell.rotation.z !== 0) {
        bell.rotation.z *= Math.max(0, 1 - dt * 4);
        if (Math.abs(bell.rotation.z) < 1e-3) bell.rotation.z = 0;
      }
    },
    applySky(sky: SkyState, focusRoom?: RoomId | null): void {
      night = sky.night;
      // pierre et enduits très clairs : lueur atténuée pour garder du contraste le soir
      roomGlow(interiorMat, sky.lamps, 0.7 * glowStrength('eglise', focusRoom));
      glassMat.color.setScalar(1 - 0.5 * sky.night);
    },
    dispose(): void {
      group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) m.geometry.dispose();
      });
    },
  };
}
