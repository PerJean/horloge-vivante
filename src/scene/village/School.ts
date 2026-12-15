import * as THREE from 'three';
import { MeshBuilder } from '../MeshBuilder';
import { roomToon, toonGradient, vertexToon } from '../materials';
import type { RoomId } from '../../core/activities/types';
import type { SkyState } from '../../core/sky';
import { mulberry32 } from '../../core/rng';
import { V } from './palette';
import {
  BOARD,
  CANTEEN_SEATS,
  GATE,
  HOPSCOTCH,
  PUPIL_ROT,
  PUPIL_SEATS,
  SCHOOL,
  SCHOOL_SITE,
  SLIDE,
  YARD,
  YARD_TREE,
} from './layout';
import { apple, blob, clockFace, drawBlackboard, frames, panel, panes, rectOutline, shingledSlope, slab, type Hole } from './geo';
import { type Building, ClockHandsSet, type ClockSpec, type VillageMats, glowStrength, named, place, roomGlow } from './common';

/**
 * L'ÉCOLE (repère local : façade ouverte vers +z, sol à y 0 ; le groupe est posé en SCHOOL_SITE).
 *
 *   x −5 ───────── classe ───────── 0,6 ──── cantine ──── 5
 *        tableau (mur gauche)        cloison        comptoir (mur droit)
 *   z 2 → 7,9 : la cour (marelle, toboggan, arbre, ballon), portail dans le pan coupé avant droit.
 *
 * Maillages : coque | classe | cantine | cour (+ feuillage facetté) | tableau | vitres | lampes | aiguilles
 * (instanciées) | 2 vantaux | ballon | vapeur ≈ 13 draw calls.
 */
export interface SchoolBuild extends Building {
  /** Ouvre (1) ou ferme (0) le portail de la cour. */
  setGate(open: number): void;
  /** Texture du tableau (null sous Node) : on peut la redessiner puis `needsUpdate = true`. */
  readonly boardTexture: THREE.Texture | null;
}

const S = SCHOOL;
const XI0 = S.x0 + S.wall; // face intérieure du mur gauche
const XI1 = S.x1 - S.wall; // face intérieure du mur droit
const ZI0 = S.zBack + S.wall; // face intérieure du mur du fond
const ZF = S.zFront;
const FY = S.floorY;
const CY = S.ceilY;
const PX0 = S.partX - 0.06; // cloison : face côté classe
const PX1 = S.partX + 0.06; // cloison : face côté cantine
const HALF_PI = Math.PI / 2;

/** Fenêtres du mur du fond (classe : 2, cantine : 2) et du mur droit (cantine). */
const CLASSE_WIN: Hole[] = [
  { kind: 'rect', a0: -3.75, a1: -2.85, y0: 1.2, y1: 2.15 },
  { kind: 'rect', a0: -1.25, a1: -0.35, y0: 1.2, y1: 2.15 },
];
const CANTINE_WIN: Hole[] = [
  { kind: 'rect', a0: 1.25, a1: 1.95, y0: 1.45, y1: 2.15 },
  { kind: 'rect', a0: 3.55, a1: 4.25, y0: 1.45, y1: 2.15 },
];
const RIGHT_WIN: Hole[] = [{ kind: 'rect', a0: 0.2, a1: 1.05, y0: 1.2, y1: 2.1 }];
/** Suspensions de la cantine, de part et d'autre de l'horloge. */
const CANTINE_LAMPS_X = [1.75, 3.75] as const;
const PART_DOOR: Extract<Hole, { kind: 'arch' }> = { kind: 'arch', a0: -0.15, a1: 0.75, y0: FY, y1: 2.05 };

/** Horloges : classe, cantine, clocheton (faces vers +z). */
const CLOCKS: ClockSpec[] = [
  { x: -2.05, y: 2.45, z: ZI0 + 0.01, r: 0.24 },
  { x: 2.75, y: 2.48, z: ZI0 + 0.01, r: 0.22 },
  { x: 0.6, y: 4.5, z: 0.3, r: 0.27 },
];

/** Ajoute une géométrie posée sur un mur : (lx, ly, lz) dans le plan du mur tourné de rotY (normale = Ry·+z). */
function onWall(
  mb: MeshBuilder,
  o: readonly [number, number, number],
  rotY: number,
  g: THREE.BufferGeometry,
  color: THREE.ColorRepresentation,
  lx: number,
  ly: number,
  lz = 0,
  rz = 0,
): void {
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  mb.add(g, color, { pos: [o[0] + lx * c + lz * s, o[1] + ly, o[2] - lx * s + lz * c], rot: [0, rotY, rz] });
}

/** Croisillons d'une fenêtre rectangulaire (plan XY ou ZY, à la cote n). */
function crossbars(mb: MeshBuilder, plane: 'XY' | 'ZY', h: Hole, n: number, color: THREE.ColorRepresentation): void {
  if (h.kind !== 'rect') return;
  const ca = (h.a0 + h.a1) / 2;
  const cy = (h.y0 + h.y1) / 2;
  const wa = h.a1 - h.a0;
  const hy = h.y1 - h.y0;
  if (plane === 'XY') {
    mb.box(0.04, hy, 0.03, color, { pos: [ca, cy, n] });
    mb.box(wa, 0.04, 0.03, color, { pos: [ca, cy, n] });
  } else {
    mb.box(0.03, hy, 0.04, color, { pos: [n, cy, ca] });
    mb.box(0.03, 0.04, wa, color, { pos: [n, cy, ca] });
  }
}

/** Boîte orientée de `r` autour de y, posée en (x, y, z) + décalage local (ox, oz). */
function rbox(mb: MeshBuilder, x: number, z: number, r: number, ox: number, y: number, oz: number, w: number, h: number, d: number, color: THREE.ColorRepresentation): void {
  const [px, pz] = place(x, z, r, ox, oz);
  mb.box(w, h, d, color, { pos: [px, y, pz], rot: [0, r, 0] });
}

/** Segment de muret (boîte entre deux points du sol) avec chaperon. */
function wallSeg(mb: MeshBuilder, ax: number, az: number, bx: number, bz: number, h: number, t: number): void {
  const dx = bx - ax;
  const dz = bz - az;
  const L = Math.hypot(dx, dz);
  const r = Math.atan2(-dz, dx);
  const cx = (ax + bx) / 2;
  const cz = (az + bz) / 2;
  mb.box(L, h, t, V.muret, { pos: [cx, h / 2, cz], rot: [0, r, 0] });
  mb.box(L + 0.04, 0.06, t + 0.06, V.ecoleChainage, { pos: [cx, h + 0.03, cz], rot: [0, r, 0] });
}

/** Profil de cloche (rayon, hauteur), du sommet à la lèvre évasée. */
export function bellProfile(s: number): [number, number][] {
  return [
    [0.001, 0.36 * s],
    [0.08 * s, 0.355 * s],
    [0.12 * s, 0.32 * s],
    [0.14 * s, 0.22 * s],
    [0.16 * s, 0.1 * s],
    [0.21 * s, 0.015 * s],
    [0.22 * s, 0],
  ];
}

// ─────────────────────────────────── Coque ───────────────────────────────────

function buildShell(mb: MeshBuilder): void {
  // Dalle de sol : tranche crème visible à l'avant (petite marche)
  mb.box(S.x1 - S.x0, FY, ZF - S.zBack, V.tranche, { pos: [0, FY / 2, (ZF + S.zBack) / 2] });
  // Soubassement extérieur (dos et côtés)
  mb.box(S.x1 - S.x0 + 0.06, 0.36, 0.04, V.soubassement, { pos: [0, 0.18, S.zBack - 0.02] });
  for (const x of [S.x0 - 0.02, S.x1 + 0.02]) mb.box(0.04, 0.36, ZF - S.zBack, V.soubassement, { pos: [x, 0.18, (ZF + S.zBack) / 2] });

  // Murs extérieurs (couleur sable), percés
  panel(mb, 'XY', rectOutline(S.x0, S.x1, FY, CY), S.zBack, S.wall, V.ecoleMur, [...CLASSE_WIN, ...CANTINE_WIN]);
  panel(mb, 'ZY', rectOutline(S.zBack, ZF, FY, CY), XI0, S.wall, V.ecoleMur);
  panel(mb, 'ZY', rectOutline(S.zBack, ZF, FY, CY), S.x1, S.wall, V.ecoleMur, RIGHT_WIN);
  // Cloison classe | cantine (âme crème, papiers peints posés par chaque pièce)
  panel(mb, 'ZY', rectOutline(ZI0, ZF, FY, CY), PX1, PX1 - PX0, V.tranche, [PART_DOOR], 4);
  // Tranches avant des murs (style maison de poupée)
  for (const x of [S.x0 + S.wall / 2, S.x1 - S.wall / 2]) mb.box(S.wall + 0.02, CY, 0.03, V.tranche, { pos: [x, CY / 2, ZF + 0.015] });
  mb.box(0.14, CY - FY, 0.03, V.tranche, { pos: [S.partX, (CY + FY) / 2, ZF + 0.012] });
  // Chaînages d'angle (pierres crème en alternance) sur les côtés
  for (let i = 0; i < 4; i++) {
    const long = i % 2 === 0;
    const L = long ? 0.5 : 0.32;
    const y = 0.6 + i * 0.6;
    for (const x of [S.x0 - 0.012, S.x1 + 0.012]) {
      mb.box(0.03, 0.42, L, V.ecoleChainage, { pos: [x, y, ZF - L / 2] });
      mb.box(0.03, 0.42, L, V.ecoleChainage, { pos: [x, y, S.zBack + L / 2] });
    }
  }
  // Fenêtre du mur droit : encadrement extérieur, croisillons, appui
  frames(mb, 'ZY', RIGHT_WIN, S.x1, 1, V.tranche);
  for (const h of RIGHT_WIN) crossbars(mb, 'ZY', h, S.x1 - S.wall / 2, V.tranche);

  // Plafond (dalle) + liseré ardoise sous la tranche avant
  mb.box(S.x1 - S.x0, S.roofBaseY - CY, ZF - S.zBack, V.tranche, { pos: [0, (CY + S.roofBaseY) / 2, (ZF + S.zBack) / 2] });
  mb.box(S.x1 - S.x0, 0.045, 0.04, V.ardoise, { pos: [0, CY + 0.03, ZF + 0.01] });

  // Pignons (côtés) sous le toit
  const gable: [number, number][] = [
    [ZF, S.roofBaseY - 0.02],
    [ZF, 3.2],
    [S.ridgeZ, S.ridgeY - 0.08],
    [S.zBack, 3.2],
    [S.zBack, S.roofBaseY - 0.02],
  ];
  panel(mb, 'ZY', gable, XI0, S.wall, V.ecoleMur);
  panel(mb, 'ZY', gable, S.x1, S.wall, V.ecoleMur);

  // Toit d'ardoises bleutées à deux pans (faîtage selon x)
  const eaveF = ZF + 0.3;
  const eaveB = S.zBack - 0.3;
  const eaveY = 3.1;
  const slate = [V.ardoise, V.ardoise3, V.ardoise2];
  const len = S.x1 - S.x0 + 0.7;
  shingledSlope(mb, 0, len, eaveF, eaveY, S.ridgeZ, S.ridgeY, 5, slate);
  shingledSlope(mb, 0, len, eaveB, eaveY, S.ridgeZ, S.ridgeY, 5, slate);
  mb.box(len + 0.06, 0.12, 0.22, V.ardoise2, { pos: [0, S.ridgeY + 0.08, S.ridgeZ] });
  // Rives blanches sur les pignons
  for (const x of [S.x0 - 0.33, S.x1 + 0.33]) {
    slab(mb, x, 0.07, eaveF, eaveY, S.ridgeZ, S.ridgeY, 0.13, V.tranche, 0.04);
    slab(mb, x, 0.07, eaveB, eaveY, S.ridgeZ, S.ridgeY, 0.13, V.tranche, 0.04);
  }

  // Clocheton sur le faîtage, avec horloge (face caméra) et petite cloche
  const kx = 0.6;
  const kz = S.ridgeZ;
  mb.box(0.8, 1.0, 0.8, V.ecoleMur, { pos: [kx, 4.45, kz] });
  mb.box(0.92, 0.08, 0.92, V.tranche, { pos: [kx, 4.99, kz] });
  const clk = CLOCKS[2] as ClockSpec;
  clockFace(mb, clk.x, clk.y, clk.z, clk.r, V.ardoise2, V.encre);
  mb.cylinder(0.03, 0.03, 0.03, V.encre, { pos: [clk.x, clk.y, clk.z + 0.12], rot: [HALF_PI, 0, 0] }, 8);
  for (const [dx, dz] of [[-0.34, -0.34], [0.34, -0.34], [-0.34, 0.34], [0.34, 0.34]] as const) {
    mb.box(0.1, 0.5, 0.1, V.ecoleChainage, { pos: [kx + dx, 5.28, kz + dz] });
  }
  mb.lathe(bellProfile(0.75), V.bronze, { pos: [kx, 5.12, kz] }, 10);
  mb.disc(0.15, V.bronzeFonce, { pos: [kx, 5.125, kz], rot: [Math.PI, 0, 0] }, 10);
  mb.box(0.94, 0.07, 0.94, V.tranche, { pos: [kx, 5.55, kz] });
  mb.cone(0.7, 0.62, V.ardoise, { pos: [kx, 5.9, kz], rot: [0, Math.PI / 4, 0] }, 4);
  mb.sphere(0.07, V.or, { pos: [kx, 6.26, kz] }, 6, 4);

  // Pictogramme « pomme + crayon » sur le pignon droit
  const gx = S.x1 + 0.05;
  mb.sphere(0.2, V.rougeVif, { pos: [gx + 0.08, 3.5, 0.45], scale: [0.6, 0.95, 1] }, 8, 6);
  mb.box(0.03, 0.12, 0.03, V.boisFonce, { pos: [gx + 0.1, 3.73, 0.45] });
  mb.sphere(0.07, V.tige, { pos: [gx + 0.1, 3.74, 0.53], scale: [0.5, 0.5, 1.4] }, 6, 4);
  const tilt = 0.75; // crayon incliné dans le plan du pignon
  const ax = [0, Math.cos(tilt), -Math.sin(tilt)] as const;
  const pc = [gx + 0.07, 3.6, -0.55] as const;
  const at = (t: number): [number, number, number] => [pc[0], pc[1] + ax[1] * t, pc[2] + ax[2] * t];
  mb.cylinder(0.075, 0.075, 0.5, V.moutarde, { pos: at(0), rot: [-tilt, 0, 0] }, 6);
  mb.cylinder(0.075, 0.075, 0.08, V.rose, { pos: at(-0.29), rot: [-tilt, 0, 0] }, 6);
  mb.cone(0.075, 0.18, V.boisClair, { pos: at(0.34), rot: [-tilt, 0, 0] }, 6);
  mb.cone(0.03, 0.07, V.encre, { pos: at(0.405), rot: [-tilt, 0, 0] }, 6);
}

// ─────────────────────────────────── Classe ───────────────────────────────────

function pupilDesk(mb: MeshBuilder, seat: readonly [number, number, number], chairColor: string, rng: () => number): void {
  const r = PUPIL_ROT;
  const [x, , z] = seat;
  const top = FY + S.deskH;
  const seatTop = FY + S.seatH;
  // Chaise (assise, dossier, pieds) : rouge ou bleue
  rbox(mb, x, z, r, 0, seatTop - 0.025, -0.02, 0.42, 0.05, 0.4, chairColor);
  rbox(mb, x, z, r, 0, seatTop + 0.23, -0.22, 0.42, 0.32, 0.05, chairColor);
  for (const ox of [-0.18, 0.18]) rbox(mb, x, z, r, ox, (FY + seatTop - 0.05) / 2, -0.02, 0.03, seatTop - 0.05 - FY, 0.3, chairColor);
  // Pupitre (plateau moutarde, pieds-panneaux en bois)
  const dz = 0.56;
  rbox(mb, x, z, r, 0, top - 0.025, dz, 0.72, 0.05, 0.46, V.moutarde);
  for (const ox of [-0.31, 0.31]) rbox(mb, x, z, r, ox, (FY + top - 0.05) / 2, dz, 0.035, top - 0.05 - FY, 0.34, V.boisClair);
  // Cahier ouvert et crayon
  rbox(mb, x, z, r, -0.06, top + 0.006, dz - 0.03, 0.3, 0.012, 0.22, V.blanc);
  rbox(mb, x, z, r, 0.2 + rng() * 0.04, top + 0.015, dz, 0.025, 0.025, 0.2, [V.rouge, V.sarcelle, V.violet][Math.floor(rng() * 3)] ?? V.rouge);
}

function buildClasse(mb: MeshBuilder): void {
  // Parquet (lames selon x) au-dessus de la dalle, bord avant laissé crème
  const zA = ZI0;
  const zB = ZF - 0.05;
  const n = Math.round((zB - zA) / 0.3);
  const step = (zB - zA) / n;
  for (let i = 0; i < n; i++) {
    mb.plane(PX0 - XI0, step, i % 2 ? V.parquet2 : V.parquet1, {
      pos: [(XI0 + PX0) / 2, FY + 0.001, zA + step * (i + 0.5)],
      rot: [-HALF_PI, 0, 0],
    });
  }
  // Papiers peints (fond, mur gauche, cloison) et lambris
  panel(mb, 'XY', rectOutline(XI0, PX0, FY, CY), ZI0, 0.01, V.classeMur, CLASSE_WIN);
  panel(mb, 'ZY', rectOutline(ZI0, ZF - 0.02, FY, CY), XI0 + 0.01, 0.01, V.classeMur);
  panel(mb, 'ZY', rectOutline(ZI0, ZF - 0.02, FY, CY), PX0, 0.01, V.classeMur, [PART_DOOR], 4);
  const lh = 0.82;
  mb.box(PX0 - XI0, lh, 0.02, V.classeLambris, { pos: [(XI0 + PX0) / 2, FY + lh / 2, ZI0 + 0.02] });
  mb.box(PX0 - XI0, 0.05, 0.04, V.tranche, { pos: [(XI0 + PX0) / 2, FY + lh, ZI0 + 0.03] });
  mb.box(0.02, lh, ZF - 0.03 - ZI0, V.classeLambris, { pos: [XI0 + 0.02, FY + lh / 2, (ZI0 + ZF - 0.03) / 2] });
  mb.box(0.04, 0.05, ZF - 0.03 - ZI0, V.tranche, { pos: [XI0 + 0.03, FY + lh, (ZI0 + ZF - 0.03) / 2] });
  // lambris de la cloison (de part et d'autre de la porte)
  for (const [z0, z1] of [[ZI0, PART_DOOR.a0], [PART_DOOR.a1, ZF - 0.03]] as const) {
    mb.box(0.02, lh, z1 - z0, V.classeLambris, { pos: [PX0 - 0.02, FY + lh / 2, (z0 + z1) / 2] });
  }
  // rainures verticales du lambris (fond)
  for (let x = XI0 + 0.3; x < PX0 - 0.1; x += 0.3) mb.plane(0.015, lh - 0.06, V.ecoleMur2, { pos: [x, FY + lh / 2, ZI0 + 0.031] });

  // Fenêtres : encadrements intérieurs, croisillons, pot de fleurs sur l'appui
  frames(mb, 'XY', CLASSE_WIN, ZI0 + 0.01, 1, V.tranche);
  for (const h of CLASSE_WIN) crossbars(mb, 'XY', h, S.zBack + S.wall / 2, V.tranche);
  mb.cylinder(0.07, 0.055, 0.12, V.orange, { pos: [-3.5, 1.26, ZI0 + 0.1] }, 8);
  blob(mb, 0.1, V.feuillage, { pos: [-3.5, 1.38, ZI0 + 0.1] }, 0);
  mb.sphere(0.035, V.fleurRouge, { pos: [-3.46, 1.47, ZI0 + 0.14] }, 6, 4);

  // Tableau noir (mur gauche) : cadre, rebord, craies, éponge (le tableau lui-même est un maillage texturé)
  const bx = XI0 + 0.02;
  const fz0 = BOARD.z - BOARD.w / 2;
  const fz1 = BOARD.z + BOARD.w / 2;
  mb.box(0.05, 0.07, BOARD.w + 0.14, V.bois, { pos: [bx + 0.02, BOARD.y + BOARD.h / 2 + 0.035, BOARD.z] });
  mb.box(0.05, 0.07, BOARD.w + 0.14, V.bois, { pos: [bx + 0.02, BOARD.y - BOARD.h / 2 - 0.035, BOARD.z] });
  for (const z of [fz0 - 0.035, fz1 + 0.035]) mb.box(0.05, BOARD.h, 0.07, V.bois, { pos: [bx + 0.02, BOARD.y, z] });
  mb.box(0.14, 0.035, BOARD.w, V.bois, { pos: [bx + 0.07, BOARD.y - BOARD.h / 2 - 0.08, BOARD.z] });
  mb.box(0.03, 0.03, 0.1, V.blanc, { pos: [bx + 0.08, BOARD.y - BOARD.h / 2 - 0.045, BOARD.z + 0.3] });
  mb.box(0.03, 0.03, 0.08, V.jaune, { pos: [bx + 0.08, BOARD.y - BOARD.h / 2 - 0.045, BOARD.z + 0.48] });
  mb.box(0.06, 0.05, 0.14, V.bleu, { pos: [bx + 0.08, BOARD.y - BOARD.h / 2 - 0.035, BOARD.z - 0.55] });

  // Bureau de la maîtresse (coin arrière gauche) : globe, pomme, livres
  const tx = -4.2;
  const tz = -1.55;
  const tTop = FY + 0.74;
  mb.box(1.0, 0.05, 0.56, V.bois, { pos: [tx, tTop - 0.025, tz] });
  mb.box(0.96, 0.55, 0.04, V.boisFonce, { pos: [tx, tTop - 0.33, tz + 0.24] });
  for (const dx of [-0.47, 0.47]) mb.box(0.05, tTop - 0.05 - FY, 0.5, V.boisFonce, { pos: [tx + dx, (FY + tTop - 0.05) / 2, tz] });
  mb.box(0.1, 0.03, 0.1, V.bronzeFonce, { pos: [tx - 0.28, tTop + 0.015, tz - 0.05] });
  mb.box(0.02, 0.12, 0.02, V.bronzeFonce, { pos: [tx - 0.28, tTop + 0.09, tz - 0.05] });
  mb.sphere(0.13, V.bleu, { pos: [tx - 0.28, tTop + 0.27, tz - 0.05] }, 8, 6);
  mb.add(new THREE.OctahedronGeometry(0.07, 0), V.vert, { pos: [tx - 0.22, tTop + 0.3, tz + 0.02], scale: [1, 0.8, 0.9] });
  apple(mb, tx + 0.32, tTop, tz + 0.08, 0.07);
  mb.box(0.3, 0.05, 0.22, V.rouge, { pos: [tx + 0.05, tTop + 0.025, tz - 0.05] });
  mb.box(0.28, 0.05, 0.2, V.sarcelle, { pos: [tx + 0.06, tTop + 0.075, tz - 0.06], rot: [0, 0.15, 0] });

  // Pupitres et chaises (rouges / bleues)
  const rng = mulberry32(42);
  let i = 0;
  for (const seat of Object.values(PUPIL_SEATS)) {
    pupilDesk(mb, seat, i % 2 === 0 ? V.rouge : V.bleu, rng);
    i++;
  }

  // Horloge murale (à l'heure réelle : aiguilles instanciées)
  const ck = CLOCKS[0] as ClockSpec;
  clockFace(mb, ck.x, ck.y, ck.z, ck.r, V.rouge, V.encre);
  mb.cylinder(0.025, 0.025, 0.03, V.encre, { pos: [ck.x, ck.y, ck.z + 0.12], rot: [HALF_PI, 0, 0] }, 8);

  // Dessins d'enfants punaisés (mur du fond) : soleil, maison, lapin
  const wall: [number, number, number] = [0, 0, ZI0 + 0.012];
  const drawings: [number, number][] = [
    [-2.48, 1.5],
    [-1.62, 1.62],
    [-4.42, 1.52],
  ];
  drawings.forEach(([dx, dy], k) => {
    onWall(mb, wall, 0, new THREE.PlaneGeometry(0.36, 0.3), V.blanc, dx, dy, 0, (k - 1) * 0.06);
    onWall(mb, wall, 0, new THREE.PlaneGeometry(0.08, 0.035), [V.jaune, V.rose, V.bleu][k] ?? V.jaune, dx, dy + 0.15, 0.004);
    const z = 0.006;
    if (k === 0) {
      onWall(mb, wall, 0, new THREE.CircleGeometry(0.06, 10), V.jaune, dx - 0.06, dy + 0.04, z);
      for (let a = 0; a < 8; a++) {
        const t = (a / 8) * Math.PI * 2;
        onWall(mb, wall, 0, new THREE.PlaneGeometry(0.012, 0.04), V.moutarde, dx - 0.06 + Math.sin(t) * 0.09, dy + 0.04 + Math.cos(t) * 0.09, z, -t);
      }
      onWall(mb, wall, 0, new THREE.PlaneGeometry(0.34, 0.06), V.vert, dx, dy - 0.11, z);
    } else if (k === 1) {
      onWall(mb, wall, 0, new THREE.PlaneGeometry(0.16, 0.12), V.rose, dx, dy - 0.05, z);
      const roof = new THREE.Shape([new THREE.Vector2(-0.11, 0), new THREE.Vector2(0.11, 0), new THREE.Vector2(0, 0.09)]);
      onWall(mb, wall, 0, new THREE.ShapeGeometry(roof), V.rouge, dx, dy + 0.01, z);
      onWall(mb, wall, 0, new THREE.PlaneGeometry(0.04, 0.07), V.bois, dx + 0.03, dy - 0.075, z + 0.002);
      onWall(mb, wall, 0, new THREE.CircleGeometry(0.03, 8), V.jaune, dx + 0.12, dy + 0.1, z);
    } else {
      // le lapin dessiné : tête grise, oreilles, sourire
      onWall(mb, wall, 0, new THREE.CircleGeometry(0.07, 12), '#A8A4AE', dx, dy - 0.04, z);
      onWall(mb, wall, 0, new THREE.PlaneGeometry(0.035, 0.12), '#A8A4AE', dx - 0.035, dy + 0.07, z, 0.15);
      onWall(mb, wall, 0, new THREE.PlaneGeometry(0.035, 0.12), '#A8A4AE', dx + 0.035, dy + 0.07, z, -0.15);
      onWall(mb, wall, 0, new THREE.CircleGeometry(0.012, 6), V.encre, dx - 0.025, dy - 0.03, z + 0.002);
      onWall(mb, wall, 0, new THREE.CircleGeometry(0.012, 6), V.encre, dx + 0.025, dy - 0.03, z + 0.002);
      onWall(mb, wall, 0, new THREE.CircleGeometry(0.015, 6), V.rose, dx, dy - 0.06, z + 0.002);
      onWall(mb, wall, 0, new THREE.PlaneGeometry(0.3, 0.05), V.vert, dx, dy - 0.12, z);
    }
  });

  // Guirlande de fanions sous le plafond
  mb.box(PX0 - XI0 - 0.1, 0.012, 0.012, V.encre, { pos: [(XI0 + PX0) / 2, 2.66, ZI0 + 0.04] });
  const flagCols = [V.rouge, V.moutarde, V.sarcelle, V.bleu, V.rose, V.violet, V.vert];
  const tri = (): THREE.ShapeGeometry =>
    new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.11, 0), new THREE.Vector2(0, -0.19), new THREE.Vector2(0.11, 0)]));
  let f = 0;
  for (let x = XI0 + 0.25; x < PX0 - 0.1; x += 0.36) {
    if (Math.abs(x - ck.x) < 0.33) continue;
    onWall(mb, [0, 0, ZI0 + 0.045], 0, tri(), flagCols[f % flagCols.length] ?? V.rouge, x, 2.66 - Math.abs(Math.sin(x * 2.1)) * 0.02);
    f++;
  }

  // Bibliothèque basse contre le fond, près de la cloison
  const bx0 = -0.22;
  const bx1 = PX0 - 0.04;
  const bcx = (bx0 + bx1) / 2;
  const bw = bx1 - bx0;
  const bd = 0.3;
  const bz = ZI0 + bd / 2;
  const bh = 1.25;
  mb.box(bw, bh, 0.02, V.boisFonce, { pos: [bcx, FY + bh / 2, ZI0 + 0.01] });
  for (const x of [bx0 + 0.02, bx1 - 0.02]) mb.box(0.04, bh, bd, V.bois, { pos: [x, FY + bh / 2, bz] });
  for (const y of [FY + 0.04, FY + 0.43, FY + 0.83, FY + bh]) mb.box(bw, 0.04, bd, V.bois, { pos: [bcx, y, bz] });
  const bookCols = [V.rouge, V.bleu, V.moutarde, V.sarcelle, V.violet, V.rose, V.vert, V.orange];
  for (const y of [FY + 0.45, FY + 0.85]) {
    let x = bx0 + 0.05;
    while (x < bx1 - 0.1) {
      const w = 0.07 + rng() * 0.05;
      const h = 0.22 + rng() * 0.1;
      const lean = x > bx1 - 0.2 ? -0.25 : 0;
      mb.box(w, h, 0.22, bookCols[Math.floor(rng() * bookCols.length)] ?? V.rouge, {
        pos: [x + w / 2, y + h / 2, bz + 0.02],
        rot: [0, 0, lean],
      });
      x += w + 0.008;
    }
  }
  // Petite plante et cubes sur la bibliothèque
  mb.cylinder(0.08, 0.06, 0.12, V.rouge, { pos: [bcx - 0.12, FY + bh + 0.08, bz] }, 8);
  blob(mb, 0.12, V.feuillage2, { pos: [bcx - 0.12, FY + bh + 0.22, bz] }, 0);
  mb.box(0.1, 0.1, 0.1, V.jaune, { pos: [bcx + 0.14, FY + bh + 0.07, bz] });
  mb.box(0.08, 0.08, 0.08, V.bleu, { pos: [bcx + 0.15, FY + bh + 0.16, bz], rot: [0, 0.4, 0] });

  // Coin lecture : tapis ovale et plante en pot (avant gauche)
  mb.disc(0.55, V.rose, { pos: [-3.85, FY + 0.004, 1.45], scale: [1.3, 1, 0.8] }, 12);
  mb.disc(0.42, V.blanc, { pos: [-3.85, FY + 0.006, 1.45], scale: [1.3, 1, 0.8] }, 12);
  mb.cylinder(0.16, 0.12, 0.3, V.sarcelle, { pos: [-4.55, FY + 0.15, 1.55] }, 8);
  blob(mb, 0.25, V.feuillage, { pos: [-4.55, FY + 0.5, 1.55], scale: [1, 1.2, 1] }, 0);
  blob(mb, 0.17, V.feuillage2, { pos: [-4.45, FY + 0.72, 1.62] }, 0);

  // Suspensions (abat-jour ; les globes sont dans le maillage des lampes)
  for (const x of [-3.3, -0.95]) {
    mb.box(0.015, 0.3, 0.015, V.encre, { pos: [x, CY - 0.15, -0.35] });
    mb.cone(0.2, 0.16, V.moutarde, { pos: [x, CY - 0.36, -0.35] }, 10);
  }
}

// ─────────────────────────────────── Cantine ───────────────────────────────────

function buildCantine(mb: MeshBuilder): void {
  // Lino en damier
  const x0 = PX1;
  const x1 = XI1;
  const zA = ZI0;
  const zB = ZF - 0.05;
  mb.plane(x1 - x0, zB - zA, V.linoCantine1, { pos: [(x0 + x1) / 2, FY + 0.001, (zA + zB) / 2], rot: [-HALF_PI, 0, 0] });
  const c = 0.5;
  for (let ix = 0; x0 + ix * c < x1; ix++) {
    for (let iz = 0; zA + iz * c < zB; iz++) {
      if ((ix + iz) % 2) continue;
      const ax = x0 + ix * c;
      const bx = Math.min(x1, ax + c);
      const az = zA + iz * c;
      const bz = Math.min(zB, az + c);
      mb.plane(bx - ax, bz - az, V.linoCantine2, { pos: [(ax + bx) / 2, FY + 0.002, (az + bz) / 2], rot: [-HALF_PI, 0, 0] });
    }
  }
  // Papiers peints
  panel(mb, 'XY', rectOutline(PX1, XI1, FY, CY), ZI0, 0.01, V.cantineMur, CANTINE_WIN);
  panel(mb, 'ZY', rectOutline(ZI0, ZF - 0.02, FY, CY), XI1, 0.01, V.cantineMur, RIGHT_WIN);
  panel(mb, 'ZY', rectOutline(ZI0, ZF - 0.02, FY, CY), PX1 + 0.01, 0.01, V.cantineMur, [PART_DOOR], 4);
  // Bande de carrelage (fond et mur droit) : base blanche + carreaux orangés en damier
  const th = 0.78;
  const sq = 0.26;
  mb.box(XI1 - PX1, th, 0.015, V.cantineCarreau1, { pos: [(PX1 + XI1) / 2, FY + th / 2, ZI0 + 0.018] });
  mb.box(0.015, th, ZF - 0.03 - ZI0, V.cantineCarreau1, { pos: [XI1 - 0.018, FY + th / 2, (ZI0 + ZF - 0.03) / 2] });
  for (let row = 0; row < 3; row++) {
    const y = FY + sq / 2 + row * sq;
    for (let k = 0; PX1 + k * sq < XI1 - 0.05; k++) {
      if ((k + row) % 2) continue;
      mb.plane(sq - 0.02, sq - 0.02, V.cantineCarreau2, { pos: [PX1 + k * sq + sq / 2, y, ZI0 + 0.027] });
    }
    for (let k = 0; ZI0 + k * sq < ZF - 0.1; k++) {
      if ((k + row) % 2) continue;
      mb.plane(sq - 0.02, sq - 0.02, V.cantineCarreau2, { pos: [XI1 - 0.027, y, ZI0 + k * sq + sq / 2], rot: [0, -HALF_PI, 0] });
    }
  }
  mb.box(XI1 - PX1, 0.04, 0.04, V.tranche, { pos: [(PX1 + XI1) / 2, FY + th, ZI0 + 0.03] });
  mb.box(0.04, 0.04, ZF - 0.03 - ZI0, V.tranche, { pos: [XI1 - 0.03, FY + th, (ZI0 + ZF - 0.03) / 2] });
  // Fenêtres
  frames(mb, 'XY', CANTINE_WIN, ZI0 + 0.01, 1, V.tranche);
  for (const h of CANTINE_WIN) crossbars(mb, 'XY', h, S.zBack + S.wall / 2, V.tranche);
  frames(mb, 'ZY', RIGHT_WIN, XI1 - 0.01, -1, V.tranche);

  // Longue table (plateau blanc à chant sarcelle) et banc derrière : les élèves font face à la caméra
  const tx0 = 1.0;
  const tx1 = 4.42;
  const tcx = (tx0 + tx1) / 2;
  const tl = tx1 - tx0;
  const tz = -0.62;
  const tTop = FY + 0.68;
  mb.box(tl, 0.05, 0.64, V.blanc, { pos: [tcx, tTop - 0.025, tz] });
  mb.box(tl + 0.02, 0.05, 0.66, V.sarcelle, { pos: [tcx, tTop - 0.07, tz] });
  for (const x of [tx0 + 0.12, tx1 - 0.12]) {
    for (const z of [tz - 0.24, tz + 0.24]) mb.box(0.06, tTop - 0.09 - FY, 0.06, V.sarcelle, { pos: [x, (FY + tTop - 0.09) / 2, z] });
  }
  const seatTop = FY + S.seatH;
  const bz = -1.36;
  mb.box(tl, 0.06, 0.36, V.bois, { pos: [tcx, seatTop - 0.03, bz] });
  for (const x of [tx0 + 0.15, tcx, tx1 - 0.15]) mb.box(0.06, seatTop - 0.06 - FY, 0.3, V.boisFonce, { pos: [x, (FY + seatTop - 0.06) / 2, bz] });

  // Plateaux : purée, carottes, petits pois, verre d'eau, yaourt
  const rng = mulberry32(7);
  for (const p of Object.values(CANTEEN_SEATS)) {
    const x = p[0];
    const y = tTop;
    const z = -0.76;
    mb.box(0.46, 0.025, 0.3, V.plateau, { pos: [x, y + 0.0125, z] });
    mb.add(new THREE.CircleGeometry(0.115, 9), V.blanc, { pos: [x - 0.06, y + 0.03, z], rot: [-HALF_PI, 0, 0] });
    mb.dome(0.055, V.puree, { pos: [x - 0.1, y + 0.043, z - 0.01], scale: [1, 0.7, 1] }, 6, 2);
    mb.cylinder(0.026, 0.026, 0.014, V.orange, { pos: [x - 0.02, y + 0.05, z + 0.045] }, 5);
    for (let k = 0; k < 3; k++) {
      mb.add(new THREE.OctahedronGeometry(0.016, 0), V.petitsPois, { pos: [x - 0.02 + rng() * 0.05, y + 0.052, z - 0.05 + rng() * 0.03] });
    }
    mb.cylinder(0.035, 0.03, 0.1, '#CDEBF5', { pos: [x + 0.15, y + 0.075, z - 0.06] }, 6);
    mb.cylinder(0.032, 0.028, 0.06, V.rose, { pos: [x + 0.15, y + 0.055, z + 0.07] }, 5);
    mb.box(0.015, 0.008, 0.16, '#C9CCD6', { pos: [x + 0.065, y + 0.03, z], rot: [0, 0.2, 0] });
  }

  // Comptoir contre le mur droit, marmite rouge (la vapeur est animée à part)
  const kx = XI1 - 0.21;
  const kz0 = ZI0;
  const kz1 = -0.95;
  const kcz = (kz0 + kz1) / 2;
  const kh = 0.95;
  mb.box(0.4, kh, kz1 - kz0, V.blanc, { pos: [kx, FY + kh / 2, kcz] });
  mb.box(0.46, 0.05, kz1 - kz0 + 0.04, V.boisClair, { pos: [kx - 0.02, FY + kh + 0.025, kcz] });
  for (const z of [kz0 + 0.28, kz1 - 0.28]) {
    mb.plane(0.4, 0.62, V.sarcelle, { pos: [kx - 0.205, FY + 0.45, z], rot: [0, -HALF_PI, 0] });
    mb.box(0.03, 0.12, 0.03, V.or, { pos: [kx - 0.22, FY + 0.6, z + (z < kcz ? 0.14 : -0.14)] });
  }
  const mTop = FY + kh + 0.05;
  mb.cylinder(0.19, 0.17, 0.26, V.rouge, { pos: [kx - 0.02, mTop + 0.13, -1.55] }, 12);
  mb.cylinder(0.2, 0.2, 0.03, V.rougeVif, { pos: [kx - 0.02, mTop + 0.27, -1.55] }, 12);
  mb.sphere(0.035, V.encre, { pos: [kx - 0.02, mTop + 0.3, -1.55] }, 6, 4);
  for (const dz of [-0.22, 0.22]) mb.box(0.05, 0.03, 0.06, V.encre, { pos: [kx - 0.02, mTop + 0.2, -1.55 + dz] });
  // corbeille de fruits
  mb.dome(0.13, V.boisClair, { pos: [kx - 0.02, mTop + 0.08, -1.1], rot: [Math.PI, 0, 0], scale: [1, 0.6, 1] }, 10, 3);
  mb.sphere(0.055, V.rougeVif, { pos: [kx - 0.06, mTop + 0.08, -1.12] }, 6, 4);
  mb.sphere(0.05, V.jaune, { pos: [kx + 0.03, mTop + 0.09, -1.07], scale: [1, 1.25, 1] }, 6, 4);

  // Horloge murale
  const ck = CLOCKS[1] as ClockSpec;
  clockFace(mb, ck.x, ck.y, ck.z, ck.r, V.sarcelle, V.encre);
  mb.cylinder(0.025, 0.025, 0.03, V.encre, { pos: [ck.x, ck.y, ck.z + 0.12], rot: [HALF_PI, 0, 0] }, 8);

  // Affiche des fruits sur la cloison (face +x)
  const wall: [number, number, number] = [PX1 + 0.02, 0, -1.25];
  const R = HALF_PI;
  onWall(mb, wall, R, new THREE.PlaneGeometry(0.62, 0.78), V.orange, 0, 1.62);
  onWall(mb, wall, R, new THREE.PlaneGeometry(0.54, 0.7), V.blanc, 0, 1.62, 0.004);
  onWall(mb, wall, R, new THREE.CircleGeometry(0.09, 12), V.rougeVif, -0.12, 1.8, 0.008);
  onWall(mb, wall, R, new THREE.PlaneGeometry(0.06, 0.03), V.tige, -0.09, 1.91, 0.008, 0.5);
  onWall(mb, wall, R, new THREE.CircleGeometry(0.08, 12), V.vert, 0.12, 1.42, 0.008);
  onWall(mb, wall, R, new THREE.CircleGeometry(0.055, 12), V.vert, 0.12, 1.52, 0.008);
  const carrot = new THREE.Shape([new THREE.Vector2(-0.05, 0), new THREE.Vector2(0.05, 0), new THREE.Vector2(0, -0.22)]);
  onWall(mb, wall, R, new THREE.ShapeGeometry(carrot), V.orange, 0.12, 1.86, 0.008);
  onWall(mb, wall, R, new THREE.PlaneGeometry(0.03, 0.07), V.tige, 0.12, 1.89, 0.008);
  onWall(mb, wall, R, new THREE.CircleGeometry(0.07, 12), V.jaune, -0.12, 1.4, 0.008);

  // Suspension au-dessus de la table
  for (const x of CANTINE_LAMPS_X) {
    mb.box(0.015, 0.3, 0.015, V.encre, { pos: [x, CY - 0.15, tz] });
    mb.cone(0.22, 0.16, V.sarcelle, { pos: [x, CY - 0.36, tz] }, 10);
  }
}

// ─────────────────────────────────── Cour ───────────────────────────────────

function buildCour(mb: MeshBuilder, flat: MeshBuilder): void {
  // Sol de la cour (forme extrudée, épaisseur 0,02)
  const pts: [number, number][] = [
    [YARD.x0, YARD.zFrontWall],
    [S.x1, YARD.zFrontWall],
    [YARD.x1, YARD.zFrontWall + 0.2],
    [YARD.chamferB[0], YARD.chamferB[1]],
    [YARD.chamferA[0], YARD.chamferA[1]],
    [YARD.x0, YARD.z1],
  ];
  const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: false });
  g.rotateX(-HALF_PI);
  mb.add(g, V.cour);
  // taches (sol tassé)
  for (const [x, z, r] of [[-2.8, 6.6, 0.7], [0.9, 6.9, 0.5], [-6.1, 3.3, 0.45], [3.6, 2.6, 0.4]] as const) {
    mb.disc(r, V.cour2, { pos: [x, 0.022, z], scale: [1.4, 1, 1] }, 12);
  }

  // Muret avec chaperon, de part et d'autre du portail
  const h = 0.42;
  const t = 0.2;
  const dir = [Math.SQRT1_2, -Math.SQRT1_2] as const;
  const half = GATE.width / 2 + 0.16;
  const gL: [number, number] = [GATE.center[0] - dir[0] * half, GATE.center[2] - dir[1] * half];
  const gR: [number, number] = [GATE.center[0] + dir[0] * half, GATE.center[2] + dir[1] * half];
  wallSeg(mb, S.x0, YARD.zFrontWall + 0.1, YARD.x0, YARD.zFrontWall + 0.1, h, t);
  wallSeg(mb, YARD.x0, YARD.zFrontWall + 0.1, YARD.x0, YARD.z1, h, t);
  wallSeg(mb, YARD.x0, YARD.z1, YARD.chamferA[0], YARD.chamferA[1], h, t);
  wallSeg(mb, YARD.chamferA[0], YARD.chamferA[1], gL[0], gL[1], h, t);
  wallSeg(mb, gR[0], gR[1], YARD.chamferB[0], YARD.chamferB[1], h, t);
  wallSeg(mb, YARD.chamferB[0], YARD.chamferB[1], YARD.x1, YARD.zFrontWall + 0.25, h, t);
  // Piliers du portail (avec boule)
  for (const [x, z] of [gL, gR]) {
    mb.box(0.3, 0.95, 0.3, V.muret, { pos: [x, 0.475, z], rot: [0, Math.PI / 4, 0] });
    mb.box(0.36, 0.06, 0.36, V.ecoleChainage, { pos: [x, 0.98, z], rot: [0, Math.PI / 4, 0] });
    mb.sphere(0.1, V.ecoleChainage, { pos: [x, 1.1, z] }, 6, 4);
  }

  // Marelle peinte : 1-2-3, 4|5, 6, 7|8, ciel
  const { x0, z, cell } = HOPSCOTCH;
  const cells: [number, number, string][] = [
    [0, 0, V.rouge],
    [1, 0, V.moutarde],
    [2, 0, V.sarcelle],
    [3, -0.5, V.bleu],
    [3, 0.5, V.violet],
    [4, 0, V.rose],
    [5, -0.5, V.vert],
    [5, 0.5, V.orange],
  ];
  for (const [i, dz, col] of cells) {
    const cx = x0 + i * cell;
    const cz = z + dz * cell;
    mb.plane(cell - 0.02, cell - 0.02, V.blanc, { pos: [cx, 0.024, cz], rot: [-HALF_PI, 0, 0] });
    mb.plane(cell - 0.1, cell - 0.1, col, { pos: [cx, 0.028, cz], rot: [-HALF_PI, 0, 0] });
  }
  const ciel = new THREE.CircleGeometry(cell * 0.95, 12, -HALF_PI, Math.PI);
  ciel.rotateX(-HALF_PI);
  mb.add(ciel, V.blanc, { pos: [x0 + 5.5 * cell, 0.024, z] });
  const ciel2 = new THREE.CircleGeometry(cell * 0.8, 12, -HALF_PI, Math.PI);
  ciel2.rotateX(-HALF_PI);
  mb.add(ciel2, V.bleu, { pos: [x0 + 5.5 * cell + 0.03, 0.027, z] });

  // Toboggan : plateforme jaune, poteaux rouges, échelle (côté −x), glissière (vers +x)
  const [px, py, pz] = SLIDE.top;
  const [qx, qy] = SLIDE.bottom;
  mb.box(0.6, 0.06, 0.62, V.jaune, { pos: [px, py - 0.03, pz] });
  for (const dx of [-0.27, 0.27]) {
    for (const dz of [-0.27, 0.27]) mb.box(0.07, py + 0.42, 0.07, V.toboggan, { pos: [px + dx, (py + 0.42) / 2, pz + dz] });
  }
  for (const dz of [-0.27, 0.27]) mb.box(0.6, 0.05, 0.05, V.jaune, { pos: [px, py + 0.4, pz + dz] });
  mb.cone(0.42, 0.3, V.rouge, { pos: [px, py + 0.6, pz], rot: [0, Math.PI / 4, 0] }, 4);
  // échelle
  const lx0 = px - 0.3;
  const lx1 = px - 0.85;
  const lang = Math.atan2(py, lx0 - lx1);
  const lL = Math.hypot(py, lx1 - lx0);
  for (const dz of [-0.2, 0.2]) {
    mb.box(lL, 0.05, 0.05, V.toboggan, { pos: [(lx0 + lx1) / 2, py / 2, pz + dz], rot: [0, 0, lang] });
  }
  for (let k = 1; k <= 4; k++) {
    const tt = k / 5;
    mb.box(0.04, 0.04, 0.4, V.jaune, { pos: [lx1 + (lx0 - lx1) * tt, py * tt, pz] });
  }
  // glissière
  const sx0 = px + 0.3;
  const sAng = Math.atan2(py - qy, sx0 - qx);
  const sL = Math.hypot(py - qy, sx0 - qx);
  const smx = (sx0 + qx) / 2;
  const smy = (py + qy) / 2 - 0.02;
  mb.box(sL, 0.04, 0.44, V.toboggan, { pos: [smx, smy, pz], rot: [0, 0, sAng] });
  for (const dz of [-0.23, 0.23]) mb.box(sL, 0.11, 0.04, V.jaune, { pos: [smx, smy + 0.05, pz + dz], rot: [0, 0, sAng] });
  mb.box(0.32, 0.04, 0.44, V.toboggan, { pos: [qx + 0.14, qy - 0.02, pz] });
  mb.box(0.06, qy, 0.06, V.toboggan, { pos: [qx + 0.2, qy / 2, pz] });

  // Arbre et banc
  const [ax, , az] = YARD_TREE;
  mb.cylinder(0.12, 0.17, 1.7, V.tronc, { pos: [ax, 0.85, az] }, 7);
  mb.cylinder(0.05, 0.07, 0.6, V.tronc, { pos: [ax + 0.25, 1.35, az + 0.05], rot: [0, 0, -0.7] }, 5);
  blob(flat, 1.0, V.feuillage, { pos: [ax, 2.25, az], scale: [1.1, 0.9, 1] });
  blob(flat, 0.75, V.feuillage2, { pos: [ax - 0.65, 1.95, az - 0.2] });
  blob(flat, 0.7, V.feuillage3, { pos: [ax + 0.6, 1.9, az + 0.35] });
  for (const [dx, dy, dz] of [[0.5, 2.4, 0.75], [-0.4, 2.0, 0.6], [0.95, 1.8, -0.1]] as const) {
    mb.add(new THREE.OctahedronGeometry(0.09, 0), V.rougeVif, { pos: [ax + dx, dy, az + dz] });
  }
  const bx = YARD.x0 + 0.45;
  const bz = az + 1.0;
  mb.box(0.34, 0.06, 1.2, V.bois, { pos: [bx, 0.42, bz] });
  mb.box(0.05, 0.26, 1.2, V.bois, { pos: [bx - 0.16, 0.65, bz] });
  for (const dz of [-0.5, 0.5]) mb.box(0.3, 0.4, 0.06, V.boisFonce, { pos: [bx, 0.2, bz + dz] });

  // Bacs à fleurs le long du mur gauche de la cour, buissons autour du bâtiment
  for (const zz of [5.45, 6.25]) {
    mb.box(0.5, 0.3, 0.4, V.bois, { pos: [YARD.x0 + 0.4, 0.15, zz] });
    for (let k = 0; k < 3; k++) {
      mb.add(new THREE.OctahedronGeometry(0.065, 0), [V.fleurRose, V.fleurJaune, V.fleurBlanche][k] ?? V.fleurRose, { pos: [YARD.x0 + 0.27 + k * 0.13, 0.42, zz + (k % 2) * 0.08 - 0.04] });
    }
    blob(flat, 0.18, V.feuillage2, { pos: [YARD.x0 + 0.4, 0.33, zz] }, 0);
  }
  for (const [x, z, r] of [[S.x0 - 0.55, -1.0, 0.5], [S.x1 + 0.55, -1.6, 0.5], [S.x1 + 0.5, 1.4, 0.42]] as const) {
    blob(flat, r, V.feuillage3, { pos: [x, r * 0.6, z], scale: [1, 0.8, 1] }, 0);
  }
}

/** Un vantail du portail (grille sarcelle), pivot au gond, s'étend vers +x local (ou −x si `mirror`). */
function gateLeaf(mirror: boolean): THREE.BufferGeometry {
  const mb = new MeshBuilder();
  const s = mirror ? -1 : 1;
  const w = GATE.width / 2 - 0.02;
  const h = 0.85;
  mb.box(0.05, h, 0.05, V.grille, { pos: [s * 0.03, 0.05 + h / 2, 0] });
  mb.box(0.05, h - 0.1, 0.05, V.grille, { pos: [s * (w - 0.03), 0.05 + (h - 0.1) / 2, 0] });
  for (const y of [0.15, h - 0.08]) mb.box(w, 0.045, 0.04, V.grille, { pos: [s * (w / 2), y, 0] });
  for (let k = 1; k <= 4; k++) {
    const x = s * (k * w) / 5;
    mb.box(0.025, h - 0.12, 0.025, V.grille, { pos: [x, 0.05 + (h - 0.12) / 2, 0] });
    mb.cone(0.035, 0.08, V.or, { pos: [x, h + 0.02, 0] }, 4);
  }
  // petit cœur doré au milieu
  mb.add(new THREE.OctahedronGeometry(0.055, 0), V.or, { pos: [s * (w / 2), 0.5, 0], scale: [1, 1, 0.5] });
  return mb.geometry();
}

// ─────────────────────────────────── Assemblage ───────────────────────────────────

export function buildSchool(mats: VillageMats): SchoolBuild {
  const group = new THREE.Group();
  group.name = 'ecole';
  group.position.set(...SCHOOL_SITE.pos);
  group.rotation.y = SCHOOL_SITE.rotY;

  const shell = new MeshBuilder();
  buildShell(shell);
  group.add(named(shell.mesh(mats.shell), 'ecole_coque'));

  const classeMat = roomToon('ecole_classe');
  const cantineMat = roomToon('ecole_cantine');
  const classe = new MeshBuilder();
  buildClasse(classe);
  group.add(named(classe.mesh(classeMat), 'ecole_classe'));
  const cantine = new MeshBuilder();
  buildCantine(cantine);
  group.add(named(cantine.mesh(cantineMat), 'ecole_cantine'));

  const cour = new MeshBuilder();
  buildCour(cour, cour);
  group.add(named(cour.mesh(vertexToon('village:cour')), 'ecole_cour'));

  // Vitres (couleur du ciel) et globes des lampes
  const pv = new MeshBuilder();
  panes(pv, 'XY', [...CLASSE_WIN, ...CANTINE_WIN], S.zBack + S.wall / 2, '#FFFFFF');
  panes(pv, 'ZY', RIGHT_WIN, S.x1 - S.wall / 2, '#FFFFFF');
  group.add(named(pv.mesh(mats.pane), 'ecole_vitres'));
  const lamps = new MeshBuilder();
  for (const x of [-3.3, -0.95]) lamps.sphere(0.09, '#FFFFFF', { pos: [x, CY - 0.45, -0.35] }, 7, 4);
  for (const x of CANTINE_LAMPS_X) lamps.sphere(0.09, '#FFFFFF', { pos: [x, CY - 0.45, -0.62] }, 7, 4);
  group.add(named(lamps.mesh(mats.lamp), 'ecole_lampes'));

  // Tableau noir : CanvasTexture 512×256 créée une seule fois
  const boardTexture = mats.textures(512, 256, drawBlackboard);
  const boardMat = mats.own(
    boardTexture
      ? new THREE.MeshToonMaterial({ map: boardTexture, gradientMap: toonGradient() })
      : new THREE.MeshToonMaterial({ color: V.tableau, gradientMap: toonGradient() }),
  );
  boardMat.name = 'village:tableau';
  const boardGeo = new THREE.PlaneGeometry(BOARD.w, BOARD.h);
  const board = new THREE.Mesh(boardGeo, boardMat);
  board.name = 'ecole_tableau';
  board.position.set(XI0 + 0.025, BOARD.y, BOARD.z);
  board.rotation.y = HALF_PI;
  group.add(board);

  // Aiguilles des 3 horloges (1 draw call)
  const clocks = new ClockHandsSet(CLOCKS, mats.ink);
  clocks.mesh.name = 'ecole_aiguilles';
  group.add(clocks.mesh);

  // Portail : cadre orienté selon le pan coupé (x local = le long de l'ouverture, +z = vers l'extérieur)
  const gateFrame = new THREE.Group();
  gateFrame.name = 'ecole_portail';
  gateFrame.position.set(GATE.center[0], 0, GATE.center[2]);
  gateFrame.rotation.y = Math.PI / 4;
  const leafL = new THREE.Group();
  leafL.name = 'ecole_portail_g';
  leafL.position.x = -GATE.width / 2;
  leafL.add(new THREE.Mesh(gateLeaf(false), mats.shell));
  const leafR = new THREE.Group();
  leafR.name = 'ecole_portail_d';
  leafR.position.x = GATE.width / 2;
  leafR.add(new THREE.Mesh(gateLeaf(true), mats.shell));
  gateFrame.add(leafL, leafR);
  group.add(gateFrame);
  const setGate = (open: number): void => {
    const a = Math.min(1, Math.max(0, open)) * 1.45;
    leafL.rotation.y = a; // vers l'intérieur de la cour
    leafR.rotation.y = -a;
  };
  setGate(0.85);

  // Ballon (partie mobile, posé dans la cour)
  const bm = new MeshBuilder();
  bm.sphere(0.16, V.rougeVif, {}, 9, 6);
  bm.torus(0.156, 0.028, V.blanc, { rot: [HALF_PI, 0, 0] }, Math.PI * 2, 3, 12);
  bm.torus(0.156, 0.028, V.jaune, {}, Math.PI * 2, 3, 12);
  const ball = named(bm.mesh(mats.shell), 'ecole_ballon');
  ball.position.set(-0.55, 0.18, 5.95);
  ball.rotation.set(0.3, 0.5, 0.2);
  group.add(ball);

  // Vapeur de la marmite : 3 bouffées réutilisées (1 draw call)
  const steamMat = mats.own(new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.55, depthWrite: false }));
  steamMat.name = 'village:vapeur';
  const steam = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.07, 0), steamMat, 3);
  steam.name = 'ecole_vapeur';
  steam.frustumCulled = false;
  steam.renderOrder = 2;
  group.add(steam);
  const steamBase = new THREE.Vector3(XI1 - 0.23, FY + 0.95 + 0.05 + 0.32, -1.55);
  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _p = new THREE.Vector3();
  const _s = new THREE.Vector3();

  const parts: Record<string, THREE.Object3D> = {
    ecole_horloge: clocks.mesh,
    ecole_portail: gateFrame,
    ecole_portail_g: leafL,
    ecole_portail_d: leafR,
    ecole_ballon: ball,
    ecole_tableau: board,
  };

  return {
    group,
    parts,
    boardTexture,
    setGate,
    update(_dt: number, now: Date): void {
      clocks.update(now);
      // bouffées : montée de 0,4 u en 2,4 s, grossissent puis disparaissent
      const t = now.getTime() / 1000;
      for (let i = 0; i < 3; i++) {
        const k = ((t / 2.4 + i / 3) % 1 + 1) % 1;
        _p.set(steamBase.x + Math.sin((t + i) * 1.7) * 0.04, steamBase.y + k * 0.42, steamBase.z + Math.cos((t + i) * 1.3) * 0.03);
        const sc = Math.sin(k * Math.PI) * (0.7 + k * 0.6);
        _s.set(sc, sc, sc);
        _m.compose(_p, _q, _s);
        steam.setMatrixAt(i, _m);
      }
      steam.instanceMatrix.needsUpdate = true;
    },
    applySky(sky: SkyState, focusRoom?: RoomId | null): void {
      roomGlow(classeMat, sky.lamps, glowStrength('ecole_classe', focusRoom));
      roomGlow(cantineMat, sky.lamps, glowStrength('ecole_cantine', focusRoom));
    },
    dispose(): void {
      group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) m.geometry.dispose();
      });
    },
  };
}
