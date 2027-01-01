import * as THREE from 'three';
import {
  BAIN_T, CLIPS_BAIN, bain_barbe, bain_canard, bain_eclabousse, bain_eponge, bain_propre, bain_rince, bain_seche, bain_souffle, bain_tete,
} from '../../anim/clips/bain';
import type { ClipDef } from '../../anim/types';
import { ANCHOR_DEFS } from '../../core/nav/layout';
import { MeshBuilder } from '../MeshBuilder';
import { LowBuilder } from '../house/build';
import { BAIGNOIRE, SDB_Y } from '../house/rooms/sdb';
import { basic, toon, vertexBasic, vertexToon } from '../materials';
import { PC } from '../props/models';
import type { ProgramItem, Stage, StageRuntime, StageTable } from './types';

/**
 * LE BAIN : la baignoire pleine de mousse, le chapeau et la barbe de mousse, les bulles, les éclaboussures,
 * le canard, l'éponge, la douchette et la serviette.
 *
 * Les gestes sont dans anim/clips/bain.ts ; ici, tout se déduit du clip en cours et de son instant (BAIN_T),
 * de la progression du créneau et du temps passé sur place : une capture figée montre le bon état. Un toucher
 * suspend le jeu le temps du rire. Coordonnées : repère de root (fesses du lapin à l'origine, +z vers nous).
 * Aucune allocation par image : tout est créé une fois, `enter` raccroche, `exit` rend le décor.
 */

// ───────────────────────────── Outils ─────────────────────────────

/** Debug (serveur de développement seulement) : `&stageFrom=<clip>` fait commencer le programme par ce clip. */
const STAGE_FROM: string | null =
  import.meta.env?.DEV && typeof location !== 'undefined' ? new URLSearchParams(location.search).get('stageFrom') : null;
function devFrom(program: ProgramItem[]): ProgramItem[] {
  const i = STAGE_FROM ? program.findIndex((p) => p.clip.name.startsWith(STAGE_FROM)) : -1;
  const hors = STAGE_FROM && i < 0 ? CLIPS_BAIN[STAGE_FROM] : undefined;
  if (hors) return [{ clip: hors }, ...program];
  return i > 0 ? [...program.slice(i), ...program.slice(0, i)] : program;
}

const T = BAIN_T;
const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (x: number): number => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, u: number): number => a + (b - a) * u;
/** 1 entre a et b, avec des bords adoucis de `f` secondes. */
const plateau = (t: number, a: number, b: number, f = 0.25): number => smooth((t - a) / f) * (1 - smooth((t - b) / f));
/** Arrivée avec un petit dépassement. */
const outBack = (x: number): number => {
  const t = clamp01(x) - 1;
  return 1 + 2.6 * t * t * t + 1.6 * t * t;
};
/** Pseudo-hasard fixe ∈ [0, 1) : mêmes flocons, mêmes gouttes à chaque chargement. */
const hash = (n: number): number => {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
};

const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();
const tmp3 = new THREE.Vector3();
const qTmp = new THREE.Quaternion();
const eTmp = new THREE.Euler();
const mTmp = new THREE.Matrix4();
const mInv = new THREE.Matrix4();
const sTmp = new THREE.Vector3();
const AXE_Y = new THREE.Vector3(0, 1, 0);

/** Root du lapin dans la baignoire (ancre), et la baignoire dans le repère de root. */
const ROOT = ANCHOR_DEFS['sdb.bain'].pos;
const BX = BAIGNOIRE.x - ROOT[0];
const BZ = BAIGNOIRE.z - ROOT[2];
const SOL = SDB_Y - ROOT[1];
/** Surface de l'eau et dessus du bord. */
const EAU = SOL + BAIGNOIRE.eau;
const BORD = SOL + BAIGNOIRE.bord + BAIGNOIRE.bourrelet;

/** Place sans allocation une instance (échelles et position, pas de rotation). */
function pose3(a: Float32Array, i: number, x: number, y: number, z: number, sx: number, sy: number, sz: number): void {
  const o = i * 16;
  a[o] = sx;
  a[o + 5] = sy;
  a[o + 10] = sz;
  a[o + 12] = x;
  a[o + 13] = y;
  a[o + 14] = z;
  a[o + 15] = 1;
}

function instances(geo: THREE.BufferGeometry, mat: THREE.Material, n: number, name: string): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geo, mat, n);
  m.name = name;
  m.frustumCulled = false;
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  (m.instanceMatrix.array as Float32Array).fill(0);
  return m;
}

// ───────────────────────────── Horloge du clip ─────────────────────────────

/**
 * Instant courant du geste. Quand on touche le lapin, il rit puis le clip reprend où il en était : pendant le
 * rire, `clip` et `t` ne bougent pas (l'éponge reste dans la patte), sauf ce qui va tout seul (`coule`) :
 * le canard en l'air retombe, les bulles continuent de monter. `rire` va de 0 à 1 pendant ce rire.
 */
const clk = { clip: null as ClipDef | null, t: 0, prev: -1, touche: false, rire: 0 };

function coule(c: ClipDef, t: number): boolean {
  if (c === bain_canard) return (t > T.canard.pousse && t < T.canard.revient) || (t > T.canard.lache && t < T.canard.plouf + 0.9);
  if (c === bain_souffle) return t > T.souffle.fin && t < T.souffle.pop - 0.4;
  return false;
}

function tick(rt: StageRuntime): void {
  const c = rt.animator.currentClip;
  clk.prev = clk.t;
  if (clk.clip && c && c.name.startsWith('laugh')) {
    clk.touche = true;
    clk.rire = Math.min(1, clk.rire + rt.dt / 0.2);
    if (coule(clk.clip, clk.t)) clk.t += rt.dt;
    return;
  }
  clk.rire = Math.max(0, clk.rire - rt.dt / 0.3);
  if (clk.touche) {
    clk.touche = false;
    if (c && c === clk.clip) {
      if (Math.abs(rt.animator.clipTime - clk.t) > 0.05) rt.animator.play(c, { time: clk.t, fade: 0.3 });
      return;
    }
  }
  if (c !== clk.clip || rt.animator.clipTime < clk.t) clk.prev = -1e-6;
  clk.clip = c;
  clk.t = rt.animator.clipTime;
}
/** Le clip `c` vient de passer l'instant `t`. */
const passe = (c: ClipDef, t: number): boolean => clk.clip === c && clk.prev < t && clk.t >= t;
const dans = (c: ClipDef): number => (clk.clip === c ? clk.t : -1);

// ───────────────────────────── Mousse ─────────────────────────────

/** Un flocon de mousse : centre, rayon, et le niveau (0…1) à partir duquel il apparaît. */
interface Flocon {
  x: number;
  y: number;
  z: number;
  r: number;
  seuil: number;
}

const OMBRE_MOUSSE = new THREE.Color('#B9D3F0');
let geoFlocon: THREE.BufferGeometry | null = null;
/** Boule blanche, bleutée en dessous : des dizaines côte à côte font une mousse de dessin animé. */
function floconGeometry(): THREE.BufferGeometry {
  if (geoFlocon) return geoFlocon;
  const g = new THREE.IcosahedronGeometry(1, 1);
  g.deleteAttribute('uv');
  const p = g.getAttribute('position');
  const col = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    c.set('#FFFFFF').lerp(OMBRE_MOUSSE, smooth((0.25 - p.getY(i)) / 1.1));
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geoFlocon = g;
  return g;
}

/** Un tas de mousse : les flocons et leur contour (coques inversées : un trait autour du nuage). 2 draw calls. */
class Mousse {
  readonly group = new THREE.Group();
  private readonly blanc: THREE.InstancedMesh;
  private readonly trait: THREE.InstancedMesh;
  /** Secousse : onde qui part de (x, z), il y a `age` s, de force `f`. */
  readonly onde = { x: 0, z: 0, age: 9, f: 0 };

  constructor(name: string, private readonly flocons: readonly Flocon[], private readonly epais = 0.013) {
    this.group.name = name;
    this.blanc = instances(floconGeometry(), vertexToon('mousse', { emissive: new THREE.Color('#3A5478') }), flocons.length, `${name}_blanc`);
    this.trait = instances(floconGeometry(), basic('#8EA6CC', { side: THREE.BackSide }), flocons.length, `${name}_trait`);
    this.group.add(this.trait, this.blanc);
    this.group.visible = false;
  }

  /** Niveau 0…1 (les flocons poussent l'un après l'autre) ; `t` les fait respirer. */
  maj(niveau: number, t: number): void {
    this.group.visible = niveau > 0.01;
    if (!this.group.visible) return;
    const a = this.blanc.instanceMatrix.array as Float32Array;
    const b = this.trait.instanceMatrix.array as Float32Array;
    const o = this.onde;
    const houle = o.age < 1.6 ? o.f * Math.exp(-2.6 * o.age) : 0;
    for (let i = 0; i < this.flocons.length; i++) {
      const f = this.flocons[i] as Flocon;
      const k = outBack((niveau * 1.25 - f.seuil) / 0.25);
      if (k <= 0.02) {
        pose3(a, i, f.x, f.y, f.z, 0, 0, 0);
        pose3(b, i, f.x, f.y, f.z, 0, 0, 0);
        continue;
      }
      const s = f.r * k * (1 + 0.045 * Math.sin(t * 1.9 + i * 2.4));
      let y = f.y + 0.006 * Math.sin(t * 1.3 + i * 1.7);
      if (houle > 0.001) y += houle * Math.sin(o.age * 13 - Math.hypot(f.x - o.x, f.z - o.z) * 9);
      pose3(a, i, f.x, y, f.z, s, s * 0.9, s);
      const e = s + this.epais * Math.min(1, k);
      pose3(b, i, f.x, y, f.z, e, s * 0.9 + this.epais * Math.min(1, k), e);
    }
    this.blanc.instanceMatrix.needsUpdate = true;
    this.trait.instanceMatrix.needsUpdate = true;
  }
}

/** Le tapis de mousse sur l'eau : bas devant le ventre et autour du canard, en monticules aux deux bouts. */
function tapisFlocons(): Flocon[] {
  const out: Flocon[] = [];
  const hx = BAIGNOIRE.px - BAIGNOIRE.bourrelet - 0.03;
  const hz = BAIGNOIRE.pz - BAIGNOIRE.bourrelet - 0.03;
  let n = 0;
  for (let i = 0; i < 12; i++) {
    for (let j = 0; j < 6; j++) {
      n++;
      const x = -0.68 + i * 0.1236 + (hash(n) - 0.5) * 0.05 + (j % 2) * 0.03;
      const z = -0.3 + j * 0.122 + (hash(n + 50) - 0.5) * 0.04;
      const r = 0.062 + 0.026 * hash(n + 100);
      if (Math.abs(x / (hx - r * 0.55)) ** 3.4 + Math.abs(z / (hz - r * 0.55)) ** 3.4 > 1) continue;
      // Pas dans le ventre du lapin, ni sous le canard.
      if ((x / 0.31) ** 2 + (z / 0.28) ** 2 < 1) continue;
      const devant = z > 0.2 && Math.abs(x) < 0.3;
      const canard = Math.hypot(x - 0.45, z - 0.17) < 0.16;
      out.push({ x: BX + x, y: EAU + (devant || canard ? -0.02 : 0.005 + 0.02 * hash(n + 150)), z: BZ + z, r: devant || canard ? r * 0.85 : r, seuil: hash(n + 200) * 0.6 });
    }
  }
  // Monticules : à gauche de l'image, derrière le canard, et un peu de chaque côté du dos.
  const tas: [number, number, number, number, number][] = [
    [-0.56, 0.06, -0.08, 0.1, 0.45], [-0.45, 0.07, -0.18, 0.1, 0.5], [-0.62, 0.05, -0.2, 0.09, 0.5], [-0.5, 0.14, -0.12, 0.09, 0.62],
    [-0.58, 0.15, -0.18, 0.07, 0.7], [-0.52, 0.21, -0.15, 0.06, 0.8], [-0.66, 0.05, 0.06, 0.07, 0.55], [-0.4, 0.04, 0.02, 0.07, 0.5],
    [0.5, 0.06, -0.2, 0.09, 0.45], [0.38, 0.06, -0.24, 0.09, 0.5], [0.6, 0.05, -0.1, 0.07, 0.55], [0.44, 0.13, -0.22, 0.07, 0.68], [0.66, 0.04, 0.04, 0.06, 0.5],
  ];
  for (const [x, y, z, r, seuil] of tas) out.push({ x: BX + x, y: EAU + y, z: BZ + z, r, seuil });
  // Elle déborde : deux coulures par-dessus le bord de devant.
  const bz = BAIGNOIRE.pz;
  const coulures: [number, number, number, number, number][] = [
    [0.0, 0.01, 0.0, 0.056, 0.6], [0.085, 0.0, 0.0, 0.05, 0.65], [0.03, -0.05, 0.04, 0.05, 0.72], [0.1, -0.055, 0.03, 0.036, 0.78],
    [0.035, -0.115, 0.044, 0.036, 0.85], [0.045, -0.16, 0.038, 0.024, 0.93],
    [-0.37, 0.0, 0.0, 0.045, 0.68], [-0.37, -0.045, 0.035, 0.036, 0.8], [-0.365, -0.09, 0.036, 0.024, 0.92],
  ];
  for (const [x, y, z, r, seuil] of coulures) out.push({ x: BX + x, y: BORD + y, z: BZ + bz + z, r, seuil });
  return out;
}

const F = (x: number, y: number, z: number, r: number, seuil: number): Flocon => ({ x, y, z, r, seuil });
/** Chapeau (repère de la tête) : il part des tempes, recouvre la mèche et finit en pointe de crème glacée. */
const CHAPEAU: Flocon[] = [
  F(0.02, 0.29, 0.16, 0.095, 0), F(-0.1, 0.285, 0.14, 0.085, 0.08), F(0.13, 0.27, 0.14, 0.085, 0.14), F(-0.2, 0.22, 0.12, 0.08, 0.2), F(0.22, 0.21, 0.12, 0.08, 0.26),
  F(-0.285, 0.14, 0.1, 0.066, 0.34), F(0.295, 0.13, 0.1, 0.066, 0.38), F(-0.25, 0.21, -0.02, 0.085, 0.3), F(0.25, 0.21, -0.02, 0.085, 0.32), F(0, 0.33, -0.06, 0.1, 0.24),
  F(-0.05, 0.37, 0.09, 0.09, 0.46), F(0.06, 0.37, 0.08, 0.09, 0.5), F(0.0, 0.38, 0.0, 0.09, 0.52), F(0.0, 0.46, 0.05, 0.075, 0.66), F(0.02, 0.53, 0.045, 0.055, 0.8), F(0.045, 0.58, 0.04, 0.034, 0.92),
];
/** Barbe (repère de la tête) : sous la bouche, d'une joue à l'autre, en pointe. */
const BARBE: Flocon[] = [
  F(0, -0.215, 0.31, 0.066, 0), F(-0.085, -0.195, 0.3, 0.06, 0.1), F(0.085, -0.195, 0.3, 0.06, 0.14), F(-0.155, -0.15, 0.275, 0.052, 0.3), F(0.155, -0.15, 0.275, 0.052, 0.34),
  F(-0.21, -0.1, 0.245, 0.04, 0.5), F(0.21, -0.1, 0.245, 0.04, 0.54), F(-0.05, -0.27, 0.315, 0.055, 0.44), F(0.05, -0.27, 0.315, 0.055, 0.48), F(0.005, -0.325, 0.32, 0.048, 0.66), F(0.015, -0.375, 0.325, 0.03, 0.86),
];
/** Savon sur le ventre (repère des hanches), la joue (tête) et le bras gauche. */
const SAVON_VENTRE: Flocon[] = [
  F(-0.09, 0.1, 0.255, 0.04, 0.05), F(-0.03, 0.135, 0.25, 0.036, 0.25), F(-0.14, 0.055, 0.25, 0.034, 0.4), F(0.04, 0.085, 0.268, 0.034, 0.5), F(-0.05, 0.065, 0.275, 0.03, 0.6), F(0.085, 0.13, 0.235, 0.026, 0.75), F(-0.16, 0.12, 0.215, 0.026, 0.8),
];
const SAVON_JOUE: Flocon[] = [F(-0.27, -0.075, 0.21, 0.044, 0), F(-0.3, -0.03, 0.17, 0.034, 0.35), F(-0.235, -0.125, 0.215, 0.032, 0.5)];
const SAVON_BRAS: Flocon[] = [F(0.01, -0.02, 0.05, 0.036, 0.1), F(-0.02, -0.06, 0.05, 0.03, 0.4), F(0.02, 0.03, 0.045, 0.028, 0.6)];
/** Poignée de mousse entre les pattes (repère de root, posée au milieu des deux pattes). */
const POIGNEE: Flocon[] = [
  F(0, 0.035, 0.015, 0.07, 0.25), F(-0.065, 0.02, 0.01, 0.055, 0.1), F(0.065, 0.02, 0.01, 0.055, 0.15), F(0, 0.1, 0.0, 0.05, 0.55), F(-0.04, 0.075, 0.03, 0.045, 0.45), F(0.045, 0.075, 0.03, 0.045, 0.4), F(0.01, 0.145, 0.005, 0.03, 0.8),
];

// ───────────────────────────── Bulles de savon ─────────────────────────────

/** Bulle irisée, à plat face à nous : voile léger, bord coloré, deux reflets. */
function bulleGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const seg = 24;
  const c = new THREE.Color();
  const sommet = (r: number, a: number, alpha: number, z = 0): void => {
    pos.push(Math.cos(a) * r, Math.sin(a) * r, z);
    c.setHSL((0.55 + 0.32 * (0.5 + 0.5 * Math.sin(a * 2 + 0.6))) % 1, 0.85, 0.72);
    col.push(c.r, c.g, c.b, alpha);
  };
  const anneaux: [number, number, number, number][] = [[0, 0.82, 0.14, 0.2], [0.82, 0.93, 0.45, 0.85], [0.93, 1, 0.9, 0.55]];
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2;
    const a1 = ((i + 1) / seg) * Math.PI * 2;
    for (const [r0, r1, k0, k1] of anneaux) {
      sommet(r0, a0, k0);
      sommet(r1, a0, k1);
      sommet(r1, a1, k1);
      if (r0 > 0) {
        sommet(r0, a0, k0);
        sommet(r1, a1, k1);
        sommet(r0, a1, k0);
      }
    }
  }
  const reflet = (cx: number, cy: number, rx: number, ry: number, rot: number): void => {
    for (let i = 0; i < 10; i++) {
      for (const [k, q] of [[i, 0], [i, 1], [i + 1, 1]] as const) {
        const a = (k / 10) * Math.PI * 2;
        const x = Math.cos(a) * rx * q;
        const y = Math.sin(a) * ry * q;
        pos.push(cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot), 0.01);
        col.push(1, 1, 1, 0.95);
      }
    }
  };
  reflet(-0.42, 0.42, 0.24, 0.11, 0.78);
  reflet(0.5, -0.46, 0.07, 0.07, 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  return g;
}

/** Vapeur : un halo blanc très doux, à plat face à nous, qui s'efface vers le bord. */
function vapeurGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const seg = 18;
  const anneaux: [number, number, number, number][] = [[0, 0.45, 0.3, 0.2], [0.45, 1, 0.2, 0]];
  const s = (r: number, a: number, alpha: number): void => {
    pos.push(Math.cos(a) * r, Math.sin(a) * r, 0);
    col.push(1, 1, 1, alpha);
  };
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2;
    const a1 = ((i + 1) / seg) * Math.PI * 2;
    for (const [r0, r1, k0, k1] of anneaux) {
      s(r0, a0, k0);
      s(r1, a0, k1);
      s(r1, a1, k1);
      s(r0, a0, k0);
      s(r1, a1, k1);
      s(r0, a1, k0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  return g;
}

const N_VAPEUR = 9;
const N_LIBRES = 11;
const N_SOUFFLE = 11;
/** La grosse bulle qu'il touche du bout de la patte. */
const GROSSE = 4;
const POP: readonly [number, number, number] = [0.6, 0.84, 0.2];

// ───────────────────────────── Gouttes ─────────────────────────────

/** Éclaboussures : clip, instant, point d'impact, force. Deux gerbes au plus en même temps. */
interface Gerbe {
  clip: ClipDef;
  t: number;
  x: number;
  y: number;
  z: number;
  f: number;
}
const GERBES: Gerbe[] = [
  ...T.eclabousse.tapes.map((t, i) => ({ clip: bain_eclabousse, t, x: i % 2 === 0 ? -0.36 : 0.36, y: EAU + 0.05, z: 0.24, f: 0.85 })),
  { clip: bain_eclabousse, t: T.eclabousse.deux, x: -0.36, y: EAU + 0.05, z: 0.24, f: 1.35 },
  { clip: bain_eclabousse, t: T.eclabousse.deux + 0.001, x: 0.36, y: EAU + 0.05, z: 0.24, f: 1.35 },
  { clip: bain_canard, t: T.canard.pousse, x: 0.44, y: EAU + 0.05, z: 0.2, f: 0.45 },
  { clip: bain_canard, t: T.canard.lache, x: 0.45, y: EAU + 0.05, z: 0.19, f: 1.0 },
  { clip: bain_canard, t: T.canard.plouf, x: 0.47, y: EAU + 0.05, z: 0.18, f: 1.35 },
  { clip: bain_souffle, t: T.souffle.pop, x: POP[0], y: POP[1], z: POP[2], f: 0.3 },
  { clip: bain_rince, t: T.rince.secoue + 0.25, x: 0.3, y: 1.05, z: 0.1, f: 0.8 },
  { clip: bain_rince, t: T.rince.secoue + 0.5, x: -0.3, y: 1.05, z: 0.1, f: 0.8 },
  { clip: bain_rince, t: T.rince.secoue + 0.85, x: 0.3, y: 1.0, z: 0.1, f: 0.6 },
];
const PAR_GERBE = 12;
const VIE_GERBE = 0.95;
const N_PLUIE = 26;
const N_COULE = 10;
const N_FLEXIBLE = 22;

// ───────────────────────────── Accessoires (construits une fois) ─────────────────────────────

interface Accessoires {
  tapis: Mousse;
  chapeau: Mousse;
  barbe: Mousse;
  ventre: Mousse;
  joue: Mousse;
  bras: Mousse;
  poignee: Mousse;
  bulles: THREE.InstancedMesh;
  vapeur: THREE.InstancedMesh;
  gouttes: THREE.InstancedMesh;
  pluie: THREE.InstancedMesh;
  flexible: THREE.InstancedMesh;
  capuche: THREE.Group;
  cape: THREE.Group;
}
let acc: Accessoires | null = null;

/**
 * Serviette en capuche : un dôme de tissu incliné vers l'arrière, avec les deux rayures blanches et l'ourlet de
 * la serviette du crochet. Les plis s'ouvrent vers le bord (repère de la tête).
 */
function makeCapuche(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'serviette_capuche';
  const R = [0.425, 0.375, 0.43] as const;
  const BAS = Math.PI * 0.54;
  const N = 40;
  /** Point du tissu : angle `th` depuis le sommet, tour `i`, à `e` au-dessus du tissu. */
  const point = (th: number, i: number, e: number): THREE.Vector3 => {
    const a = (i / N) * Math.PI * 2;
    const k = 1 + e + 0.03 * (th / BAS) ** 3 * Math.sin(a * 10);
    return new THREE.Vector3(R[0] * k * Math.sin(th) * Math.cos(a), R[1] * k * Math.cos(th), R[2] * k * Math.sin(th) * Math.sin(a));
  };
  const nappe = (de: number, a: number, rangs: number, e: number): THREE.BufferGeometry => {
    const pos: number[] = [];
    const idx: number[] = [];
    for (let j = 0; j <= rangs; j++) for (let i = 0; i < N; i++) pos.push(...point(lerp(de, a, j / rangs), i, e).toArray());
    for (let j = 0; j < rangs; j++) {
      for (let i = 0; i < N; i++) {
        const i1 = (i + 1) % N;
        idx.push(j * N + i, j * N + i1, (j + 1) * N + i, j * N + i1, (j + 1) * N + i1, (j + 1) * N + i);
      }
    }
    const n = new THREE.BufferGeometry();
    n.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    n.setIndex(idx);
    n.computeVertexNormals();
    return n;
  };
  const m = new MeshBuilder();
  m.add(nappe(0.001, BAS, 8, 0), PC.rose);
  m.add(nappe(BAS * 0.7, BAS * 0.75, 1, 0.012), '#FFFFFF');
  m.add(nappe(BAS * 0.8, BAS * 0.87, 1, 0.012), '#FFFFFF');
  const bord = Array.from({ length: N }, (_, i) => point(BAS, i, 0));
  m.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bord, true), N * 2, 0.02, 5, true), '#FFFFFF');
  g.add(m.mesh(vertexToon('serviette-bain', { side: THREE.DoubleSide }), 'capuche'));
  return g;
}

/** La même serviette autour des épaules, ouverte devant (repère de la poitrine). */
function makeCape(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'serviette_cape';
  const m = new MeshBuilder();
  const ouvert = 0.42;
  const pts: [number, number][] = [[0.37, -0.25], [0.375, -0.2], [0.37, -0.1], [0.345, 0], [0.29, 0.085], [0.2, 0.14]];
  const v = pts.map(([x, y]) => new THREE.Vector2(x, y));
  m.add(new THREE.LatheGeometry(v, 24, ouvert, Math.PI * 2 - 2 * ouvert), PC.rose, { scale: [1, 1, 0.88] });
  const bande = [[0.383, -0.225], [0.385, -0.19]].map(([x, y]) => new THREE.Vector2(x, y));
  m.add(new THREE.LatheGeometry(bande, 24, ouvert, Math.PI * 2 - 2 * ouvert), '#FFFFFF', { scale: [1, 1, 0.88] });
  g.add(m.mesh(vertexToon('serviette-bain', { side: THREE.DoubleSide }), 'cape'));
  return g;
}

function accessoires(): Accessoires {
  if (acc) return acc;
  const goutte = new THREE.IcosahedronGeometry(1, 1);
  goutte.deleteAttribute('uv');
  const eau = basic('#86D2F2');
  acc = {
    tapis: new Mousse('mousse_tapis', tapisFlocons()),
    chapeau: new Mousse('mousse_chapeau', CHAPEAU),
    barbe: new Mousse('mousse_barbe', BARBE, 0.011),
    ventre: new Mousse('mousse_ventre', SAVON_VENTRE, 0.008),
    joue: new Mousse('mousse_joue', SAVON_JOUE, 0.008),
    bras: new Mousse('mousse_bras', SAVON_BRAS, 0.008),
    poignee: new Mousse('mousse_poignee', POIGNEE, 0.011),
    bulles: instances(bulleGeometry(), vertexBasic('bulle-savon', { transparent: true, depthWrite: false }), N_LIBRES + N_SOUFFLE, 'bulles_bain'),
    vapeur: instances(vapeurGeometry(), vertexBasic('vapeur-bain', { transparent: true, depthWrite: false }), N_VAPEUR, 'vapeur_bain'),
    gouttes: instances(goutte, eau, 2 * PAR_GERBE, 'gouttes_bain'),
    pluie: instances(goutte, eau, N_PLUIE + N_COULE, 'pluie_bain'),
    flexible: instances(goutte, toon('#C9D5DE', 'flexible-bain'), N_FLEXIBLE, 'flexible_bain'),
    capuche: makeCapuche(),
    cape: makeCape(),
  };
  acc.vapeur.renderOrder = 3;
  acc.bulles.renderOrder = 4;
  return acc;
}

// ───────────────────────────── État de la scène ─────────────────────────────

/** Fin du créneau : −1 tant qu'on joue, puis secondes depuis le début du rinçage final. */
const fin = { t: -1, chapeau: 1, barbe: 1, savon: 1 };
/** On se sèche dans la fin du créneau : 5 % d'un créneau d'une demi-heure = 1 min 30. */
const SECHE_FROM = 0.95;
/** Horloge rallumée tout à la fin du créneau : c'est déjà fait, il est tout propre. */
const SECHE_FAIT = 0.985;
const DEBUT_SECHE = T.rince.duree;
const DEBUT_PROPRE = T.rince.duree + T.seche.duree;

/** Places dans le repère de root, relevées à l'arrivée. */
const reposEponge = new THREE.Vector3();
const reposDouche = new THREE.Vector3();
const robinet = new THREE.Vector3();
const crochet = new THREE.Vector3();
const canard0 = new THREE.Vector3();
let canardRotZ = 0;

/** Position d'une patte dans le repère de root (matrices de l'image précédente). */
function patte(rt: StageRuntime, s: THREE.Object3D, out: THREE.Vector3): THREE.Vector3 {
  return out.setFromMatrixPosition(s.matrixWorld).applyMatrix4(mInv);
}

/**
 * Objet entre sa place (`k` = 0) et la patte (`k` = 1), orienté `q` et décalé de `off` dans le repère de root.
 * Dans la patte, il lui est accroché : il la suit exactement.
 */
function tient(rt: StageRuntime, o: THREE.Object3D, s: THREE.Object3D, k: number, place: THREE.Vector3, q0: THREE.Quaternion, q: THREE.Quaternion, off: THREE.Vector3): void {
  const root = rt.rig.root;
  if (k >= 1) {
    if (o.parent !== s) s.add(o);
    mTmp.multiplyMatrices(mInv, s.matrixWorld).decompose(tmp2, qTmp, sTmp);
    qTmp.invert();
    o.position.copy(off).applyQuaternion(qTmp);
    o.quaternion.multiplyQuaternions(qTmp, q);
    return;
  }
  if (o.parent !== root) root.add(o);
  if (k <= 0) {
    o.position.copy(place);
    o.quaternion.copy(q0);
    return;
  }
  patte(rt, s, tmp2).add(off);
  o.position.lerpVectors(place, tmp2, k);
  o.quaternion.slerpQuaternions(q0, q, k);
}

// ── Niveaux de mousse, d'après le clip et son instant
function niveauChapeau(c: ClipDef | null, t: number): number {
  if (c === bain_tete) {
    // Il monte par à-coups, à chaque frottement.
    const u = clamp01((t - T.tete.frotte - 0.2) / (T.tete.fini - T.tete.frotte - 0.4));
    return clamp01(u + 0.03 * Math.sin(u * 40) * (1 - u));
  }
  if (c === bain_rince) return 1 - smooth((t - T.rince.mousse) / 2.2);
  return c === bain_souffle || c === bain_barbe || c === bain_canard || c === bain_eclabousse ? 1 : 0;
}
function niveauBarbe(c: ClipDef | null, t: number): number {
  if (c === bain_barbe) return smooth((t - T.barbe.pose) / (T.barbe.posee - T.barbe.pose));
  if (c === bain_rince) return 1 - smooth((t - T.rince.barbe) / 1.1);
  return c === bain_canard || c === bain_eclabousse ? 1 : 0;
}
function niveauSavon(c: ClipDef | null, t: number, debut: number, duree: number): number {
  if (c === bain_eponge) return smooth((t - debut) / duree);
  if (c === bain_rince) return 1 - smooth((t - 3.6) / 1.8);
  return c === bain_seche || c === bain_propre ? 0 : 1;
}

// ───────────────────────────── Mise à jour ─────────────────────────────

const qEponge0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.25, 0));
const qEponge = new THREE.Quaternion();
const off = new THREE.Vector3();
/** Prises de l'éponge au fil du clip : instant, décalage depuis la patte, rotation (repère de root). */
const PRISES: readonly (readonly [number, readonly [number, number, number], readonly [number, number, number]])[] = [
  [T.eponge.prend, [0, -0.05, 0.02], [0, 0.25, 0]],
  [1.3, [-0.01, 0.085, 0.03], [0.25, 0.2, 0.15]],
  [1.6, [-0.01, 0.085, 0.03], [0.25, 0.2, 0.15]],
  [T.eponge.ventre, [0.02, 0.0, -0.045], [1.45, 0, 0.1]],
  [4.6, [0.02, 0.0, -0.045], [1.45, 0, 0.1]],
  [T.eponge.joue, [0.045, 0.015, -0.045], [1.1, 0.7, 0.2]],
  [T.eponge.joue + 1.4, [0.045, 0.015, -0.045], [1.1, 0.7, 0.2]],
  [T.eponge.bras, [0.055, -0.01, 0.0], [0.3, 0.3, 0.9]],
  [T.eponge.bras + 2, [0.055, -0.01, 0.0], [0.3, 0.3, 0.9]],
  [T.eponge.rend, [0, -0.05, 0.02], [0, 0.25, 0]],
];

function majEponge(rt: StageRuntime): void {
  const o = rt.props.get('eponge');
  if (!o) return;
  const t = dans(bain_eponge);
  const k = t < 0 ? 0 : smooth((t - T.eponge.prend) / 0.3) * (1 - smooth((t - T.eponge.rend) / 0.3));
  let i = 0;
  while (i < PRISES.length - 2 && t >= (PRISES[i + 1] as (typeof PRISES)[number])[0]) i++;
  const a = PRISES[i] as (typeof PRISES)[number];
  const b = PRISES[i + 1] as (typeof PRISES)[number];
  const u = smooth((t - a[0]) / (b[0] - a[0]));
  off.set(lerp(a[1][0], b[1][0], u), lerp(a[1][1], b[1][1], u), lerp(a[1][2], b[1][2], u));
  qEponge.setFromEuler(eTmp.set(lerp(a[2][0], b[2][0], u), lerp(a[2][1], b[2][1], u), lerp(a[2][2], b[2][2], u)));
  tient(rt, o, rt.rig.sockets.handR, k, reposEponge, qEponge0, qEponge, off);
}

/** Couchée sur le bord, puis levée à côté de la tête, le jet vers le chapeau de mousse. */
const qDouche0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5, 0, -Math.PI / 2 - 0.12));
const qJet = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.15, -1.25, -0.12));
const qDouche = new THREE.Quaternion();
const jet = new THREE.Vector3();

function majDouche(rt: StageRuntime, a: Accessoires): void {
  const o = rt.props.get('douchette');
  if (!o) return;
  const t = dans(bain_rince);
  const k = t < 0 ? 0 : smooth((t - T.rince.prend) / 0.35) * (1 - smooth((t - T.rince.rend) / 0.35));
  const leve = t < 0 ? 0 : smooth((t - 1.0) / 0.6) * (1 - smooth((t - T.rince.coupe) / 0.7));
  qDouche.slerpQuaternions(qDouche0, qJet, leve);
  tient(rt, o, rt.rig.sockets.handL, k, reposDouche, qDouche0, qDouche, off.set(0, 0, 0));

  // Flexible : du robinet au bas du manche, il pend un peu.
  if (k >= 1) patte(rt, rt.rig.sockets.handL, tmp);
  else tmp.copy(o.position);
  tmp2.set(0, -0.085, 0).applyQuaternion(k >= 1 ? qDouche : o.quaternion).add(tmp);
  const m = a.flexible.instanceMatrix.array as Float32Array;
  tmp3.set(0, -0.17, 0).applyQuaternion(k >= 1 ? qDouche : o.quaternion).add(tmp2);
  for (let i = 0; i < N_FLEXIBLE; i++) {
    const u = i / (N_FLEXIBLE - 1);
    const v = 1 - u;
    const b0 = v * v * v;
    const b1 = 3 * v * v * u;
    const b2 = 3 * v * u * u;
    const b3 = u * u * u;
    pose3(m, i,
      b0 * robinet.x + b1 * (robinet.x + 0.03) + b2 * tmp3.x + b3 * tmp2.x,
      b0 * robinet.y + b1 * (robinet.y - 0.06) + b2 * Math.max(EAU, tmp3.y) + b3 * tmp2.y,
      b0 * robinet.z + b1 * (robinet.z + 0.16) + b2 * tmp3.z + b3 * tmp2.z,
      0.0155, 0.0155, 0.0155);
  }
  a.flexible.instanceMatrix.needsUpdate = true;

  // Pluie : du pommeau au sommet de la tête, puis l'eau ruisselle de chaque côté.
  const debit = t < 0 ? 0 : plateau(t, T.rince.eau, T.rince.coupe - 0.3, 0.2) * (1 - clk.rire);
  a.pluie.visible = debit > 0.01;
  if (!a.pluie.visible) return;
  jet.set(0, 0.14, 0.05).applyQuaternion(qDouche).add(tmp);
  const p = a.pluie.instanceMatrix.array as Float32Array;
  for (let i = 0; i < N_PLUIE; i++) {
    const u = (t * 2.3 + i / N_PLUIE) % 1;
    const dx = (hash(i) - 0.5) * 0.44 - 0.03;
    const dz = (hash(i + 30) - 0.5) * 0.3 + 0.12;
    const ox = jet.x + (hash(i + 60) - 0.5) * 0.05;
    const oz = jet.z + (hash(i + 90) - 0.5) * 0.07;
    const haut = 1.18 - 0.5 * dx * dx;
    const arc = 0.13 + 0.05 * hash(i + 120);
    tmp2.set(lerp(ox, dx, u), lerp(jet.y, haut, u) + arc * 4 * u * (1 - u), lerp(oz, dz, u));
    tmp3.set(dx - ox, haut - jet.y + arc * 4 * (1 - 2 * u), dz - oz).normalize();
    qTmp.setFromUnitVectors(AXE_Y, tmp3);
    sTmp.set(0.011 * debit, 0.034 * debit, 0.011 * debit);
    mTmp.compose(tmp2, qTmp, sTmp).toArray(p, i * 16);
  }
  for (let i = 0; i < N_COULE; i++) {
    const u = (t * 1.35 + i / N_COULE) % 1;
    const s = i % 2 ? 1 : -1;
    const a0 = 0.35 + 0.75 * hash(i + 7);
    const x = s * (0.3 + 0.1 * u) * Math.min(1, 0.72 + 0.28 * a0);
    const k2 = debit * smooth((t - T.rince.eau - 0.4) / 0.4) * Math.min(1, u * 8);
    pose3(p, N_PLUIE + i, x, 1.08 - 0.12 * u - 0.72 * u * u, 0.16 + 0.1 * hash(i + 17), 0.014 * k2, 0.026 * k2, 0.014 * k2);
  }
  a.pluie.instanceMatrix.needsUpdate = true;
}

/** Le canard : il dérive, il est poussé, plongé sous la mousse, il jaillit et retombe. */
function majCanard(rt: StageRuntime): void {
  const g = rt.parts.canard_flot;
  if (!g) return;
  const C = T.canard;
  const t = dans(bain_canard);
  let x = 0.012 * Math.sin(rt.t * 0.5);
  let y = 0;
  let z = 0.01 * Math.sin(rt.t * 0.37 + 1);
  let ry = 0.16 * Math.sin(rt.t * 0.43);
  let rz = 0;
  if (t >= 0) {
    if (t > C.pousse && t < C.revient + 0.4) {
      // Poussé : il file vers le bout de la baignoire, rebondit, revient.
      const u = clamp01((t - C.pousse) / (C.revient - C.pousse));
      const file = Math.sin(Math.PI * Math.sqrt(u)) * (1 - 0.25 * u);
      x += 0.13 * file;
      z -= 0.1 * file;
      ry -= 1.5 * Math.sin(Math.PI * u) * (1 - 0.3 * u);
      rz += 0.22 * Math.sin(u * 16) * (1 - u);
    }
    if (t > C.appuie && t <= C.lache) {
      // Il l'enfonce sous la mousse…
      y = -0.24 * smooth((t - C.appuie - 0.08) / 0.42) + (t > 4.1 ? 0.012 * Math.sin(t * 22) : 0);
      rz = -0.25 * smooth((t - C.appuie) / 0.4);
    } else if (t > C.lache && t < C.plouf) {
      // …et il jaillit, avec une cabriole.
      const u = (t - C.lache) / (C.plouf - C.lache);
      y = lerp(-0.24, 0, smooth(u * 3)) + 0.78 * 4 * u * (1 - u) * (0.85 + 0.15 * u);
      x += 0.05 * Math.sin(Math.PI * u);
      rz = -0.25 * (1 - u) + Math.PI * 2 * smooth((u - 0.12) / 0.76);
    } else if (t >= C.plouf) {
      const d = t - C.plouf;
      y = -0.1 * Math.exp(-3.2 * d) * Math.cos(d * 9);
      rz = 0.3 * Math.exp(-2 * d) * Math.sin(d * 8);
    }
  } else {
    const e = dans(bain_eclabousse);
    if (e >= 0) {
      // Les vagues le secouent.
      const fort = plateau(e, 0.55, 4.3, 0.4);
      y = 0.022 * fort * Math.sin(e * 11);
      rz = 0.22 * fort * Math.sin(e * 9);
    }
  }
  g.position.set(canard0.x + x, canard0.y + y, canard0.z + z);
  g.rotation.set(0, ry, canardRotZ + rz);
}

function majBulles(rt: StageRuntime, a: Accessoires): void {
  const p = a.bulles.instanceMatrix.array as Float32Array;
  const sec = fin.t >= 0 ? 1 - smooth((fin.t - 4) / 4) : 1;
  // Bulles libres : elles montent de la mousse, sur les côtés (jamais devant le visage).
  for (let i = 0; i < N_LIBRES; i++) {
    const P = 5 + 2.5 * hash(i + 300);
    const cycle = rt.t / P + hash(i + 310);
    const u = cycle % 1;
    const n = Math.floor(cycle) * 7 + i;
    const cote = i % 2 ? 1 : -1;
    const x = cote * (0.44 + 0.3 * hash(n + 320)) + 0.05 * Math.sin(rt.t * 1.3 + i * 2);
    const z = -0.2 + 0.42 * hash(n + 330);
    const r = (0.028 + 0.034 * hash(n + 340)) * outBack(u * 7) * (u > 0.97 ? 1 - (u - 0.97) / 0.03 : 1) * sec;
    pose3(p, i, x, EAU + 0.08 + 1.15 * u * (0.85 + 0.3 * hash(n + 350)), z, r, r, 1);
  }
  // Bulles soufflées : elles partent de ses pattes et s'envolent vers la droite de l'image.
  const t = dans(bain_souffle);
  for (let i = 0; i < N_SOUFFLE; i++) {
    const age = t - (T.souffle.souffle + 0.12 + 0.125 * i);
    const grosse = i === GROSSE;
    const vie = grosse ? T.souffle.pop - (T.souffle.souffle + 0.12 + 0.125 * i) : 2.4 + 1.8 * hash(i + 400);
    if (t < 0 || age <= 0 || age >= vie) {
      pose3(p, N_LIBRES + i, 0, 0, 0, 0, 0, 0);
      continue;
    }
    const e = 1 - Math.exp(-1.5 * age);
    const x = grosse ? lerp(0.14, POP[0], Math.min(1, e * 1.02)) : 0.14 + (0.3 + 0.75 * hash(i + 410)) * e;
    const y = grosse ? 0.6 + (POP[1] - 0.6) * smooth(age / vie) + 0.03 * Math.sin(age * 2.4) * (1 - age / vie) : 0.6 + (0.04 + 0.3 * hash(i + 420)) * age + 0.03 * Math.sin(age * 3 + i);
    const z = grosse ? lerp(0.42, POP[2], e) : 0.42 - 0.25 * hash(i + 430) * e;
    const r = (grosse ? 0.088 : 0.034 + 0.034 * hash(i + 440)) * outBack(age / 0.35) * (1 + 0.04 * Math.sin(age * 6 + i));
    pose3(p, N_LIBRES + i, x, y, z, r, r, 1);
  }
  a.bulles.instanceMatrix.needsUpdate = true;
}

/** Un peu de vapeur monte de l'eau, derrière lui et de chaque côté. */
function majVapeur(rt: StageRuntime, a: Accessoires): void {
  const p = a.vapeur.instanceMatrix.array as Float32Array;
  for (let i = 0; i < N_VAPEUR; i++) {
    const cycle = rt.t / (5.5 + 2 * hash(i + 600)) + i / N_VAPEUR;
    const u = cycle % 1;
    const n = Math.floor(cycle) * 11 + i;
    const x = (i % 3 - 1) * 0.42 + 0.16 * (hash(n + 610) - 0.5) + 0.05 * Math.sin(rt.t * 0.9 + i);
    const r = (0.13 + 0.15 * u) * smooth(u / 0.25) * (1 - smooth((u - 0.6) / 0.4));
    pose3(p, i, x, EAU + 0.15 + 0.95 * u, -0.27 - 0.01 * i, r, r * 1.25, 1);
  }
  a.vapeur.instanceMatrix.needsUpdate = true;
}

function majGouttes(a: Accessoires): void {
  const p = a.gouttes.instanceMatrix.array as Float32Array;
  let vues = 0;
  let case0 = -1;
  const o = a.tapis.onde;
  o.age = 9;
  for (let i = GERBES.length - 1; i >= 0 && vues < 2; i--) {
    const g = GERBES[i] as Gerbe;
    if (g.clip !== clk.clip) continue;
    const age = clk.t - g.t;
    if (age < 0) continue;
    if (age < o.age && g.y < 0.4) {
      o.age = age;
      o.x = g.x;
      o.z = g.z;
      o.f = 0.045 * g.f;
    }
    if (age > VIE_GERBE) continue;
    const c = i % 2 === case0 ? 1 - case0 : i % 2;
    case0 = c;
    vues++;
    for (let j = 0; j < PAR_GERBE; j++) {
      const n = i * 31 + j;
      const an = (j / PAR_GERBE) * Math.PI * 2 + hash(n) * 0.5;
      const v = (0.35 + 0.55 * hash(n + 500)) * g.f;
      const vy = (1.5 + 1.3 * hash(n + 510)) * Math.sqrt(g.f);
      const r = (0.016 + 0.017 * hash(n + 520)) * (0.7 + 0.3 * g.f) * smooth(age / 0.05) * (1 - smooth((age - VIE_GERBE + 0.3) / 0.3)) * (1 - clk.rire);
      pose3(p, c * PAR_GERBE + j, g.x + Math.cos(an) * v * age, g.y + vy * age - 3.1 * age * age, g.z + Math.sin(an) * v * 0.6 * age, r, r * (1 + 0.5 * Math.min(1, Math.abs(vy - 6.2 * age))), r);
    }
  }
  a.gouttes.visible = vues > 0;
  if (!a.gouttes.visible) return;
  if (vues === 1) for (let j = 0; j < PAR_GERBE; j++) pose3(p, (1 - case0) * PAR_GERBE + j, 0, 0, 0, 0, 0, 0);
  a.gouttes.instanceMatrix.needsUpdate = true;
}

/** Serviette : elle saute du crochet sur sa tête, le frotte, puis devient capuche et cape. */
function majServiette(rt: StageRuntime, a: Accessoires): void {
  const t = clk.clip === bain_propre ? T.seche.duree : dans(bain_seche);
  const o = rt.props.get('serviette');
  a.capuche.visible = t >= T.seche.tete;
  a.cape.visible = t >= T.seche.coucou - 0.35;
  if (o) {
    o.visible = t < T.seche.tete;
    if (t >= 0 && t < T.seche.tete) {
      if (o.parent !== rt.rig.root) rt.rig.root.add(o);
      const u = smooth((t - T.seche.vole) / (T.seche.tete - T.seche.vole));
      o.position.set(lerp(crochet.x, 0, u), lerp(crochet.y, 1.32, u) + 0.3 * 4 * u * (1 - u), lerp(crochet.z, 0.12, u));
      o.rotation.set(-0.5 * u, 0, -0.5 * Math.sin(Math.PI * u));
      o.scale.set(1 + 0.6 * u, 1 - 0.1 * u, 1);
    }
  }
  if (!a.capuche.visible) return;
  // Posée sur la tête, il frotte (on voit son visage) ; il la rabat et se cache ; elle glisse en arrière : coucou !
  const cache = smooth((t - T.seche.cache + 0.1) / 0.35);
  const ouvre = outBack((t - T.seche.coucou + 0.3) / 0.45);
  const frotte = plateau(t, T.seche.frotte, 3.5, 0.25);
  const pop = outBack((t - T.seche.tete) / 0.3);
  a.capuche.rotation.set(lerp(lerp(-0.42, 0.3, cache), -0.98, ouvre), 0.12 * frotte * Math.sin(t * 16.3 + 1), 0.14 * frotte * Math.sin(t * 16.3));
  a.capuche.position.set(0.02 * frotte * Math.sin(t * 16.3), 0.032, 0.01);
  a.capuche.scale.set(lerp(1.25, 1, pop), lerp(0.7, 1, pop), lerp(1.2, 1, pop));
  const c = outBack((t - T.seche.coucou + 0.35) / 0.5);
  a.cape.scale.set(c, c, c);
}

function majMousse(rt: StageRuntime, a: Accessoires): void {
  const c = clk.clip;
  const t = clk.t;
  const enFin = fin.t >= 0;
  const kc = enFin ? fin.chapeau : 1;
  const kb = enFin ? fin.barbe : 1;
  const ks = enFin ? fin.savon : 1;
  // Au début du créneau le bain mousse de plus en plus ; à la fin, la mousse s'en va avec le rinçage.
  let tapis = lerp(0.45, 1, smooth(rt.progress / 0.04));
  if (enFin) tapis = lerp(1, 0.12, smooth((fin.t - 2.5) / (DEBUT_SECHE - 2.5)));
  a.tapis.maj(tapis, rt.t);
  a.chapeau.maj(kc * niveauChapeau(c, t), rt.t);
  a.barbe.maj(kb * niveauBarbe(c, t), rt.t);
  a.ventre.maj(ks * niveauSavon(c, t, T.eponge.ventre + 0.2, 2.4), rt.t);
  a.joue.maj(ks * niveauSavon(c, t, T.eponge.joue + 0.2, 1.1) * (1 - clamp01(niveauBarbe(c, t) * 3) * (c === bain_rince ? 0 : 1)), rt.t);
  a.bras.maj(ks * niveauSavon(c, t, T.eponge.bras + 0.3, 1.6), rt.t);

  // Poignée de mousse entre les deux pattes : puisée, soufflée ou posée sur le menton.
  let p = 0;
  if (c === bain_souffle) p = smooth((t - T.souffle.puise) / 0.25) * (1 - smooth((t - T.souffle.souffle - 0.1) / (T.souffle.fin - T.souffle.souffle)));
  else if (c === bain_barbe) p = 0.75 * smooth((t - T.barbe.puise) / 0.25) * (1 - smooth((t - T.barbe.pose) / 0.5));
  p *= 1 - clk.rire;
  a.poignee.maj(p, rt.t * 3);
  if (p > 0.01) {
    patte(rt, rt.rig.sockets.handL, tmp);
    patte(rt, rt.rig.sockets.handR, tmp2);
    a.poignee.group.position.addVectors(tmp, tmp2).multiplyScalar(0.5);
  }
}

/** Des étoiles de chaque côté de sa tête (au-dessus, l'étiquette de l'activité les cacherait en portrait). */
function brille(rt: StageRuntime): void {
  for (let s = -1; s <= 1; s += 2) rt.fx.emit('etincelle', tmp.set(s * 0.52, 1.12, 0.18).applyMatrix4(rt.rig.root.matrixWorld));
}
/** Quand il découvre son chapeau, et quand il sort la tête de la serviette. */
function etincelles(rt: StageRuntime): void {
  if (passe(bain_tete, T.tete.tada) || passe(bain_seche, T.seche.coucou + 0.05)) brille(rt);
}

function majTout(rt: StageRuntime): void {
  const a = accessoires();
  mInv.copy(rt.rig.root.matrixWorld).invert();
  majMousse(rt, a);
  majEponge(rt);
  majDouche(rt, a);
  majCanard(rt);
  majBulles(rt, a);
  majVapeur(rt, a);
  majGouttes(a);
  majServiette(rt, a);
}

/** Lance le clip de fin qui correspond à `fin.t`. */
function clipDeFin(): ClipDef {
  return fin.t < DEBUT_SECHE ? bain_rince : fin.t < DEBUT_PROPRE ? bain_seche : bain_propre;
}
const debutDe = (c: ClipDef): number => (c === bain_rince ? 0 : c === bain_seche ? DEBUT_SECHE : DEBUT_PROPRE);

/** Il est déjà sec : serviette sur la tête, presque plus de mousse. */
function toutPropre(rt: StageRuntime): void {
  fin.chapeau = fin.barbe = fin.savon = 0;
  fin.t = DEBUT_PROPRE;
  rt.animator.play(bain_propre, { fade: 0 });
  clk.clip = bain_propre;
  clk.t = 0;
  clk.prev = -1e-6;
}

/** Fin du créneau : rinçage, serviette, tout propre (elle prend la main sur le programme). */
function updateFin(rt: StageRuntime): void {
  if (fin.t < 0) {
    // Horloge rallumée en fin de créneau : il a son chapeau de mousse à rincer, ou il est déjà tout propre.
    const arrive = rt.t < 1;
    if (arrive && rt.progress >= SECHE_FAIT) {
      toutPropre(rt);
      return;
    }
    fin.chapeau = arrive ? 1 : clamp01(niveauChapeau(clk.clip, clk.t));
    fin.barbe = arrive ? 0 : clamp01(niveauBarbe(clk.clip, clk.t));
    fin.savon = arrive ? 1 : clamp01(niveauSavon(clk.clip, clk.t, T.eponge.ventre, 2.4));
    fin.t = 0;
    if (!clk.touche) rt.animator.play(bain_rince, { fade: 0.4 });
    clk.clip = bain_rince;
    clk.t = 0;
    clk.prev = -1e-6;
    return;
  }
  if (clk.touche) return;
  let attendu = clipDeFin();
  if (clk.clip === attendu && clk.t > fin.t - debutDe(attendu) - 0.5) {
    fin.t = attendu === bain_propre ? DEBUT_PROPRE : Math.max(fin.t, debutDe(attendu) + clk.t);
    if (clipDeFin() === attendu && (attendu.loop || !rt.animator.finished)) return;
  }
  // Clip terminé, programme qui a repris la main ou retour du rire : le bon clip, au bon instant. Le programme
  // passe avant nous : à la toute fin d'un clip il a déjà lancé le sien, d'où la marge.
  if (!attendu.loop && fin.t > debutDe(attendu) + attendu.duration - 0.25) {
    fin.t = debutDe(attendu) + attendu.duration;
    attendu = clipDeFin();
  }
  const time = attendu.loop ? 0 : fin.t - debutDe(attendu);
  rt.animator.play(attendu, { fade: 0.35, time });
  clk.clip = attendu;
  clk.t = time;
  clk.prev = time - 1e-6;
}

// ───────────────────────────── La mise en scène ─────────────────────────────

const bain: Stage = {
  program: devFrom([
    { clip: bain_eponge },
    { clip: bain_tete },
    { clip: bain_souffle },
    { clip: bain_barbe },
    { clip: bain_canard },
    { clip: bain_eclabousse },
    { clip: bain_rince },
  ]),
  enter(rt) {
    const a = accessoires();
    const { rig, parts } = rt;
    rig.root.updateWorldMatrix(true, true);
    mInv.copy(rig.root.matrixWorld).invert();
    // Places du décor dans le repère de root.
    rt.props.homeWorldPos('eponge', reposEponge)?.applyMatrix4(mInv);
    rt.props.homeWorldPos('douchette', reposDouche)?.applyMatrix4(mInv);
    rt.props.homeWorldPos('serviette', crochet)?.applyMatrix4(mInv);
    if (parts.place_robinet) {
      parts.place_robinet.updateWorldMatrix(true, false);
      robinet.setFromMatrixPosition(parts.place_robinet.matrixWorld).applyMatrix4(mInv);
    }
    const g = parts.canard_flot;
    if (g) {
      canard0.copy(g.position);
      canardRotZ = g.rotation.z;
    }
    if (parts.mousse_bain) parts.mousse_bain.visible = false;
    if (parts.flexible) parts.flexible.visible = false;
    // Tout est raccroché au lapin d'aujourd'hui (le monde a pu être reconstruit).
    for (const n of ['eponge', 'douchette'] as const) rt.props.attach(n, rig.root);
    rig.root.add(a.tapis.group, a.poignee.group, a.vapeur, a.bulles, a.gouttes, a.pluie, a.flexible);
    rig.joints.head.add(a.chapeau.group, a.barbe.group, a.joue.group, a.capuche);
    rig.joints.hips.add(a.ventre.group);
    rig.joints.chest.add(a.cape);
    rig.joints.forearmL.add(a.bras.group);
    if (rig.shadow) rig.shadow.visible = false;
    a.tapis.onde.age = 9;
    clk.clip = rt.animator.currentClip;
    clk.t = 0;
    clk.prev = -1e-6;
    clk.touche = false;
    clk.rire = 0;
    fin.t = -1;
    if (rt.progress >= SECHE_FAIT) toutPropre(rt);
    majTout(rt);
  },
  update(rt) {
    tick(rt);
    if (rt.progress >= SECHE_FROM) updateFin(rt);
    else if (fin.t >= 0) {
      // L'horloge a été reculée : on retourne jouer dans la mousse.
      fin.t = -1;
      rt.animator.play(bain_eponge, { fade: 0.3 });
      clk.clip = bain_eponge;
      clk.t = 0;
      clk.prev = -1e-6;
    }
    majTout(rt);
    etincelles(rt);
  },
  exit(rt) {
    const { rig, parts } = rt;
    if (acc) {
      // La serviette file à son crochet dans un petit nuage.
      if (acc.capuche.visible) rt.fx.emit('pouf', rig.joints.head.getWorldPosition(tmp), { count: 3, scale: 0.7 });
      for (const m of [acc.tapis, acc.chapeau, acc.barbe, acc.ventre, acc.joue, acc.bras, acc.poignee]) m.group.removeFromParent();
      for (const o of [acc.vapeur, acc.bulles, acc.gouttes, acc.pluie, acc.flexible, acc.capuche, acc.cape]) o.removeFromParent();
    }
    for (const n of ['eponge', 'douchette', 'serviette'] as const) rt.props.returnHome(n);
    if (parts.canard_flot) {
      parts.canard_flot.position.copy(canard0);
      parts.canard_flot.rotation.set(0, 0, canardRotZ);
    }
    if (parts.mousse_bain) parts.mousse_bain.visible = true;
    if (parts.flexible) parts.flexible.visible = true;
    if (rig.shadow) rig.shadow.visible = true;
  },
};

/** Pour les tests. */
export const BAIN_SCENE = { clips: CLIPS_BAIN, SECHE_FROM, SECHE_FAIT, DEBUT_SECHE, DEBUT_PROPRE, GERBES } as const;

export const STAGES_BAIN: StageTable = { bain };
