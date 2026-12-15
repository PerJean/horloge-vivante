import * as THREE from 'three';
import { CLIPS } from '../../anim/clips';
import {
  DENTS_T,
  GRIPS,
  brushTeeth2min,
  dents_crache,
  dents_dentifrice,
  dents_prend,
  dents_range,
  dents_rince,
  dents_sablier,
  dents_sourire,
  type Grip,
} from '../../anim/clips/dents';
import type { ClipDef } from '../../anim/types';
import { MeshBuilder } from '../MeshBuilder';
import { basic, roomToon, vertexToon } from '../materials';
import { idle, idleFor, onPosture, type ProgramItem, type Stage, type StageRuntime, type StageTable } from './types';

/**
 * CUISINE et SALLE DE BAIN : dents, petit-déjeuner, déjeuner, goûter, dîner.
 *
 * Les objets de la maison sont pris et reposés pour de vrai (classe `Carry`) : au moment voulu du clip,
 * l'objet passe de sa place à la patte (ou d'une patte à l'autre) en partant de sa position actuelle et
 * glisse en quelques dixièmes de seconde vers la prise prévue — jamais de saut. Le décor vit avec le
 * lapin (sablier qui coule, mousse qui grossit, assiette qui se vide) et tout est remis exactement en
 * place dans exit(). Aucune allocation par image : vecteurs de travail créés une fois ici.
 */

// ───────────────────────────── Outils (état du module, réutilisé) ─────────────────────────────

/**
 * Debug (serveur de développement seulement) : `&stageFrom=<nom de clip>` fait commencer le programme
 * par ce clip, pour figer n'importe quelle étape avec `&clipTime=S` (le brossage à 60 s, le crachat…).
 */
const STAGE_FROM: string | null =
  import.meta.env?.DEV && typeof location !== 'undefined' ? new URLSearchParams(location.search).get('stageFrom') : null;

function devFrom(program: ProgramItem[]): ProgramItem[] {
  if (!STAGE_FROM) return program;
  const i = program.findIndex((p) => p.clip.name === STAGE_FROM);
  return i > 0 ? [...program.slice(i), ...program.slice(0, i)] : program;
}

const tmp = new THREE.Vector3();
const mWorld = new THREE.Matrix4();
const mInv = new THREE.Matrix4();
const mLocal = new THREE.Matrix4();
const sDummy = new THREE.Vector3();

const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (x: number): number => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};
/** Arrivée avec un petit dépassement. */
const outBack = (x: number): number => {
  const t = clamp01(x) - 1;
  const k = 1.6;
  return 1 + (k + 1) * t * t * t + k * t * t;
};

/** Instant du clip `c` s'il est en cours, sinon −1. */
function clipTime(rt: StageRuntime, c: ClipDef): number {
  return rt.animator.currentClip === c ? rt.animator.clipTime : -1;
}

/** Repères à déclencher quand la lecture d'un clip passe un instant (prendre, poser, cracher…). */
interface Cue {
  clip: ClipDef;
  at: number;
  run(rt: StageRuntime): void;
}

/** Suivi de la lecture : déclenche les repères franchis depuis l'image précédente. */
class CueTrack {
  private clip: ClipDef | null = null;
  private last = -1;
  /** Vrai à l'image où un nouveau clip commence. */
  started = false;
  constructor(private readonly cues: readonly Cue[]) {}
  reset(): void {
    this.clip = null;
    this.last = -1;
    this.started = false;
  }
  update(rt: StageRuntime): void {
    const cur = rt.animator.currentClip;
    const t = rt.animator.clipTime;
    this.started = cur !== this.clip;
    const from = this.started || t < this.last ? -1 : this.last;
    for (let i = 0; i < this.cues.length; i++) {
      const c = this.cues[i] as Cue;
      if (c.clip === cur && from < c.at && t >= c.at) c.run(rt);
    }
    this.clip = cur;
    this.last = t;
  }
}

type Where = 'home' | 'handL' | 'handR';

/**
 * Un objet de la maison qui passe de sa place aux pattes et revient. La transition part TOUJOURS de la
 * position actuelle de l'objet (aucun saut) et dure `dur` secondes du clip en cours (donc aussi juste
 * dans une capture figée).
 */
class Carry {
  where: Where = 'home';
  private active = false;
  private clip: ClipDef | null = null;
  private t0 = 0;
  private dur = 0.3;
  private keep = false;
  private readonly p0 = new THREE.Vector3();
  private readonly q0 = new THREE.Quaternion();
  private readonly p1 = new THREE.Vector3();
  private readonly q1 = new THREE.Quaternion();
  constructor(readonly name: string) {}

  /**
   * Va vers une patte (prise `grip`) ou retourne à sa place ; la transition commence à l'instant `t0` du clip
   * en cours (celui du repère : juste aussi dans une capture figée). `keep` : reste visible à sa place (vaisselle).
   */
  to(rt: StageRuntime, where: Where, grip: Grip | null, dur: number, t0: number, keep = false): void {
    const o = rt.props.get(this.name);
    if (!o) return;
    o.updateWorldMatrix(true, false);
    mWorld.copy(o.matrixWorld);
    if (where === 'home') rt.props.returnHome(this.name);
    else rt.props.attach(this.name, rt.rig.sockets[where], grip ?? undefined);
    this.p1.copy(o.position);
    this.q1.copy(o.quaternion);
    const parent = o.parent;
    if (parent) {
      parent.updateWorldMatrix(true, false);
      mInv.copy(parent.matrixWorld).invert();
      mLocal.multiplyMatrices(mInv, mWorld);
      mLocal.decompose(this.p0, this.q0, sDummy);
      o.position.copy(this.p0);
      o.quaternion.copy(this.q0);
    }
    o.visible = true;
    this.where = where;
    this.keep = keep;
    this.clip = rt.animator.currentClip;
    this.t0 = Math.min(t0, rt.animator.clipTime);
    this.dur = dur;
    this.active = true;
    if (dur <= 0) this.update(rt);
  }

  /** Place directement (début d'activité, état attendu au début d'un clip). */
  snap(rt: StageRuntime, where: Where, grip: Grip | null, keep = false): void {
    if (where === 'home') rt.props.returnHome(this.name);
    else rt.props.attach(this.name, rt.rig.sockets[where], grip ?? undefined);
    const o = rt.props.get(this.name);
    if (o && where === 'home' && keep) o.visible = true;
    this.where = where;
    this.keep = keep;
    this.active = false;
  }

  update(rt: StageRuntime): void {
    if (!this.active) return;
    const o = rt.props.get(this.name);
    if (!o) return;
    const a = rt.animator;
    const k = a.currentClip === this.clip && a.clipTime >= this.t0 ? clamp01((a.clipTime - this.t0) / Math.max(1e-3, this.dur)) : 1;
    const e = smooth(k);
    o.position.lerpVectors(this.p0, this.p1, e);
    o.quaternion.slerpQuaternions(this.q0, this.q1, e);
    if (k >= 1) {
      this.active = false;
      if (this.where === 'home' && !this.keep) o.visible = rt.props.homeOf(this.name)?.visible ?? true;
    }
  }

  /** Remet l'objet à sa place, sans transition (sortie de l'activité). */
  reset(rt: StageRuntime): void {
    rt.props.returnHome(this.name);
    this.where = 'home';
    this.active = false;
    this.keep = false;
  }
}

// ───────────────────────────── Petits accessoires de mise en scène ─────────────────────────────
// Mousse autour de la bouche, noisette de dentifrice, moustache de chocolat : fabriqués une seule fois,
// accrochés au lapin (ou à la brosse) le temps de l'activité.

let foamMesh: THREE.Mesh | null = null;

/** Mousse : toon un peu lumineux et bleuté, pour qu'elle reste bien blanche sous la lumière chaude du soir. */
const foamMaterial = (): THREE.MeshToonMaterial => vertexToon('mousse', { emissive: '#C8DCEA', emissiveIntensity: 0.55 });
let noseFoamMesh: THREE.Mesh | null = null;
let pasteMesh: THREE.Mesh | null = null;

/**
 * Barbe de mousse autour de la bouche (repère de la prise « bouche », +z hors du visage) : un arc de bulles
 * sous la lèvre, des coins qui débordent sur les joues, une goutte qui pend au menton. Elle grossit pendant
 * les 2 minutes (échelle 0,3 → 1,6) : à la fin, une vraie barbe de Père Noël, bien lisible de loin.
 */
function foam(): THREE.Mesh {
  if (foamMesh) return foamMesh;
  const mb = new MeshBuilder();
  const W = '#FFFFFF';
  const B = '#E3F4FF';
  const blob = (x: number, y: number, z: number, r: number, c: string) => mb.sphere(r, c, { pos: [x, y, z], scale: [1, 0.9, 0.75] }, 8, 6);
  // arc sous la lèvre (de coin à coin)
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI * (1.08 + (0.84 * i) / 8);
    const x = Math.cos(a) * 0.085;
    blob(x, Math.sin(a) * 0.055 - 0.005, 0.012 - Math.abs(x) * 0.35, 0.03 + 0.012 * Math.sin((i / 8) * Math.PI), i % 2 ? B : W);
  }
  blob(0, -0.035, 0.026, 0.04, W);
  // lèvre du haut, coins qui débordent sur les joues
  blob(-0.045, 0.028, 0.006, 0.024, W);
  blob(0.05, 0.026, 0.006, 0.022, B);
  blob(-0.112, 0.006, -0.035, 0.03, W);
  blob(0.112, 0.004, -0.035, 0.028, W);
  blob(-0.135, 0.03, -0.06, 0.02, B);
  // goutte qui pend au menton
  blob(0.012, -0.1, 0.0, 0.03, W);
  blob(0.004, -0.132, -0.008, 0.02, B);
  foamMesh = mb.mesh(foamMaterial(), 'mousse_bouche');
  foamMesh.visible = false;
  return foamMesh;
}

/** Une boulette de mousse sur le bout du nez (elle arrive au milieu du brossage : petit gag). */
function noseFoam(): THREE.Mesh {
  if (noseFoamMesh) return noseFoamMesh;
  const mb = new MeshBuilder();
  mb.sphere(0.042, '#FFFFFF', { pos: [0.004, 0.016, 0.034], scale: [1, 0.85, 0.8] }, 8, 6);
  mb.sphere(0.024, '#E3F4FF', { pos: [-0.03, 0.04, 0.024] }, 6, 4);
  mb.sphere(0.016, '#FFFFFF', { pos: [0.028, 0.045, 0.02] }, 6, 4);
  noseFoamMesh = mb.mesh(foamMaterial(), 'mousse_nez');
  noseFoamMesh.visible = false;
  return noseFoamMesh;
}

let glintMesh: THREE.Mesh | null = null;

/** Éclat « ting ! » sur les dents propres : étoile à quatre branches, non éclairée (elle brille). */
function glint(): THREE.Mesh {
  if (glintMesh) return glintMesh;
  const mb = new MeshBuilder();
  mb.box(0.026, 0.16, 0.008, '#FFFFFF', { rot: [0, 0, 0] });
  mb.box(0.16, 0.026, 0.008, '#FFFFFF', {});
  mb.box(0.02, 0.09, 0.008, '#FFFFFF', { rot: [0, 0, Math.PI / 4] });
  mb.box(0.09, 0.02, 0.008, '#FFFFFF', { rot: [0, 0, Math.PI / 4] });
  glintMesh = mb.mesh(basic('#FFF6C4'), 'eclat_dents');
  glintMesh.position.set(0.085, 0.025, 0.05);
  glintMesh.renderOrder = 3;
  glintMesh.visible = false;
  return glintMesh;
}

/** Noisette de dentifrice blanche rayée de bleu, posée sur les poils (repère de la brosse). */
function paste(): THREE.Mesh {
  if (pasteMesh) return pasteMesh;
  const mb = new MeshBuilder();
  mb.capsule(0.014, 0.04, '#FFFFFF', { pos: [0, 0.16, 0.072] }, 3, 8);
  mb.capsule(0.006, 0.04, '#7FD0C8', { pos: [0.006, 0.16, 0.082] }, 2, 6);
  pasteMesh = mb.mesh(vertexToon('objets'), 'dentifrice_noisette');
  pasteMesh.visible = false;
  return pasteMesh;
}

/** Accroche `o` à `parent` (ou le retire si parent est null). */
function hang(o: THREE.Object3D, parent: THREE.Object3D | null): void {
  if (parent) {
    if (o.parent !== parent) parent.add(o);
  } else {
    o.removeFromParent();
  }
  o.visible = false;
}

function setScale(o: THREE.Object3D, s: number): void {
  o.visible = s > 0.02;
  o.scale.setScalar(Math.max(0.02, s));
}

// ───────────────────────────── DENTS ─────────────────────────────

const T = DENTS_T;
const brush = new Carry('brosse_a_dents');
const tube = new Carry('dentifrice');
const cup = new Carry('verre_dents');

/** Où est la brosse au DÉBUT de chaque clip du cycle (remise d'aplomb si un repère a été manqué). */
const BRUSH_AT = new Map<ClipDef, { where: Where; grip: Grip | null }>([
  [dents_prend, { where: 'home', grip: null }],
  [dents_dentifrice, { where: 'handR', grip: GRIPS.brosseD }],
  [dents_sablier, { where: 'handL', grip: GRIPS.brosseG }],
  [brushTeeth2min, { where: 'handR', grip: GRIPS.brosseD }],
  [dents_crache, { where: 'handR', grip: GRIPS.brosseD }],
  [dents_rince, { where: 'handR', grip: GRIPS.brosseD }],
  [dents_range, { where: 'handL', grip: GRIPS.brosseG }],
  [dents_sourire, { where: 'home', grip: null }],
]);

/** Sablier : nombre de retournements (parité = quel cône est en haut) et sable tombé ∈ [0, 1]. */
const sab = { flips: 0, level: 0, flipping: false, from: 0 };
const fxClock = { foam: 0, bubbles: 0 };
/** Croissance de la barbe de mousse sur les 2 minutes, instant où la mousse saute sur le nez (s). */
const FOAM_MAX = 1.3;
const NOSE_FOAM_AT = DENTS_T.nezMousse;

/** Écrit l'état du sablier : angle, et quantité de sable dans chaque cône (volume ∝ échelle³). */
function writeHourglass(rt: StageRuntime, angle: number, flowing = false): void {
  const g = rt.parts.sablier;
  const top = rt.parts.sableHaut;
  const bot = rt.parts.sableBas;
  if (g) g.rotation.z = angle;
  // Après un nombre pair de retournements, « sableHaut » est en haut.
  const up = sab.flips % 2 === 0 ? top : bot;
  const down = sab.flips % 2 === 0 ? bot : top;
  if (up) up.scale.setScalar(Math.max(0.05, Math.cbrt(1 - sab.level)));
  if (down) down.scale.setScalar(Math.max(0.05, Math.cbrt(sab.level)));
  // Filet de sable qui tombe du col vers le bas (repère du sablier : le bas est −y ou +y selon la parité).
  const st = glass.stream;
  if (st) {
    st.visible = flowing && sab.level < 0.995;
    st.position.y = sab.flips % 2 === 0 ? -0.06 : 0.06;
  }
}

/**
 * Le verre du sablier de la maison est opaque (fusionné avec le cadre dans house/rooms/sdb.ts) : on ne
 * verrait pas le sable couler. Pendant les dents, on cache ce cadre et on accroche au même pivot une copie
 * dont le verre est transparent, plus le filet de sable ; exit() remet l'original.
 */
const glass = {
  frame: null as THREE.Object3D | null,
  copy: null as THREE.Group | null,
  stream: null as THREE.Mesh | null,
};

function clearHourglass(): THREE.Group {
  if (glass.copy) return glass.copy;
  const g = new THREE.Group();
  g.name = 'sablier_clair';
  const f = new MeshBuilder();
  for (const sy of [-0.15, 0.15]) f.cylinder(0.09, 0.09, 0.025, '#B9825A', { pos: [0, sy, 0] }, 12);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    f.cylinder(0.01, 0.01, 0.3, '#8C5A3C', { pos: [Math.cos(a) * 0.075, 0, Math.sin(a) * 0.075] }, 4);
  }
  g.add(f.mesh(roomToon('sdb'), 'sablier_clair_cadre'));
  const v = new MeshBuilder();
  v.lathe([[0.065, -0.14], [0.06, -0.08], [0.012, 0.0], [0.06, 0.08], [0.065, 0.14]], '#EAF7FB', {}, 14);
  const glassMesh = v.mesh(new THREE.MeshToonMaterial({ vertexColors: true, transparent: true, opacity: 0.2, depthWrite: false }), 'sablier_clair_verre');
  glassMesh.renderOrder = 2;
  g.add(glassMesh);
  const st = new MeshBuilder().cylinder(0.006, 0.006, 0.12, '#F2C14E', {}, 5).mesh(roomToon('sdb'), 'sablier_filet');
  st.visible = false;
  g.add(st);
  glass.copy = g;
  glass.stream = st;
  return g;
}

function showClearHourglass(rt: StageRuntime, on: boolean): void {
  const pivot = rt.parts.sablier;
  if (!pivot) return;
  if (on) {
    glass.frame = pivot.getObjectByName('sablier_cadre') ?? null;
    if (!glass.frame) return;
    glass.frame.visible = false;
    pivot.add(clearHourglass());
  } else {
    if (glass.frame) glass.frame.visible = true;
    glass.copy?.removeFromParent();
    if (glass.stream) glass.stream.visible = false;
    glass.frame = null;
  }
}

function mouthPos(rt: StageRuntime, out: THREE.Vector3): THREE.Vector3 {
  return rt.rig.sockets.mouth.getWorldPosition(out);
}

const DENTS_CUES: Cue[] = [
  { clip: dents_prend, at: T.prendBrosse, run: (rt) => brush.where === 'home' && brush.to(rt, 'handR', GRIPS.brosseD, 0.35, T.prendBrosse) },
  { clip: dents_dentifrice, at: T.passeG, run: (rt) => brush.to(rt, 'handL', GRIPS.brosseG, 0.25, T.passeG) },
  { clip: dents_dentifrice, at: T.prendTube, run: (rt) => tube.to(rt, 'handR', GRIPS.tubeD, 0.3, T.prendTube) },
  {
    clip: dents_dentifrice,
    at: T.pate,
    run: (rt) => {
      const b = rt.props.get('brosse_a_dents');
      if (!b) return;
      b.updateWorldMatrix(true, false);
      tmp.set(0, 0.16, 0.08).applyMatrix4(b.matrixWorld);
      rt.fx.emit('mousse', tmp, { count: 1, scale: 0.35 });
    },
  },
  { clip: dents_dentifrice, at: T.poseTube, run: (rt) => tube.where !== 'home' && tube.to(rt, 'home', null, 0.3, T.poseTube) },
  {
    clip: dents_sablier,
    at: T.sablier,
    run: () => {
      sab.flipping = true;
      sab.from = sab.flips * Math.PI;
    },
  },
  { clip: dents_sablier, at: T.passeD, run: (rt) => brush.to(rt, 'handR', GRIPS.brosseD, 0.25, T.passeD) },
  {
    clip: dents_crache,
    at: T.crache,
    run: (rt) => {
      mouthPos(rt, tmp);
      rt.fx.emit('mousse', tmp, { count: 4, scale: 0.9 });
      tmp.y -= 0.12;
      rt.fx.emit('mousse', tmp, { count: 2, scale: 0.7 });
    },
  },
  { clip: dents_rince, at: T.rincePasseG, run: (rt) => brush.to(rt, 'handL', GRIPS.brosseG, 0.25, T.rincePasseG) },
  { clip: dents_rince, at: T.prendGobelet, run: (rt) => cup.to(rt, 'handR', GRIPS.gobeletD, 0.3, T.prendGobelet) },
  {
    clip: dents_rince,
    at: T.rinceCrache,
    run: (rt) => {
      mouthPos(rt, tmp);
      rt.fx.emit('bulles', tmp, { count: 3, scale: 0.5 });
      rt.fx.emit('mousse', tmp, { count: 2, scale: 0.5 });
    },
  },
  { clip: dents_rince, at: T.poseGobelet, run: (rt) => cup.where !== 'home' && cup.to(rt, 'home', null, 0.3, T.poseGobelet) },
  { clip: dents_range, at: T.rangePasseD, run: (rt) => brush.to(rt, 'handR', GRIPS.brosseD, 0.25, T.rangePasseD) },
  { clip: dents_range, at: T.poseBrosse, run: (rt) => brush.where !== 'home' && brush.to(rt, 'home', null, 0.3, T.poseBrosse) },
  {
    clip: dents_sourire,
    at: T.etincelle1,
    run: (rt) => {
      mouthPos(rt, tmp);
      tmp.y += 0.05;
      rt.fx.emit('etincelle', tmp, { count: 6, scale: 0.9 });
    },
  },
  {
    clip: dents_sourire,
    at: T.etincelle2,
    run: (rt) => {
      rt.rig.joints.head.getWorldPosition(tmp);
      tmp.y += 0.45;
      rt.fx.emit('etincelle', tmp, { count: 7, scale: 1 });
    },
  },
];
const dentsCues = new CueTrack(DENTS_CUES);

const dents: Stage = {
  program: devFrom([
    { clip: dents_prend },
    { clip: dents_dentifrice },
    { clip: dents_sablier },
    { clip: brushTeeth2min, secs: brushTeeth2min.duration },
    { clip: dents_crache },
    { clip: dents_rince },
    { clip: dents_range },
    { clip: dents_sourire },
    idle('stool', 5),
  ]),
  enter(rt) {
    dentsCues.reset();
    brush.reset(rt);
    tube.reset(rt);
    cup.reset(rt);
    sab.flips = 0;
    // Le sable est en bas (le sablier a déjà servi) : il faudra le retourner.
    sab.level = 1;
    sab.flipping = false;
    fxClock.foam = 0;
    fxClock.bubbles = 0;
    hang(foam(), rt.rig.sockets.mouth);
    hang(noseFoam(), rt.rig.face.nose);
    hang(glint(), rt.rig.sockets.mouth);
    hang(paste(), rt.props.get('brosse_a_dents'));
    showClearHourglass(rt, true);
    writeHourglass(rt, 0);
  },
  update(rt) {
    const a = rt.animator;
    dentsCues.update(rt);
    // Début d'un clip : la brosse doit être là où le clip l'attend.
    if (dentsCues.started) {
      const want = a.currentClip ? BRUSH_AT.get(a.currentClip) : undefined;
      if (want && brush.where !== want.where) brush.snap(rt, want.where, want.grip);
      // Le brossage commence toujours sablier fraîchement retourné.
      if (a.currentClip === brushTeeth2min && !sab.flipping) sab.level = 0;
      if (a.currentClip === dents_prend || a.currentClip === dents_sourire) {
        if (tube.where !== 'home') tube.reset(rt);
        if (cup.where !== 'home') cup.reset(rt);
      }
    }
    brush.update(rt);
    tube.update(rt);
    cup.update(rt);

    // Sablier : il tourne d'un demi-tour (petit rebond) ; à mi-course le cône du haut est plein.
    const st = clipTime(rt, dents_sablier);
    let angle = sab.flips * Math.PI;
    if (sab.flipping) {
      const k = st >= 0 ? (st - T.sablier) / T.sablierDur : 1;
      if (k >= 0.5 && sab.from === sab.flips * Math.PI) {
        sab.flips++;
        sab.level = 0;
      }
      angle = sab.from + Math.PI * outBack(k);
      if (k >= 1) {
        sab.flipping = false;
        angle = sab.flips * Math.PI;
        if (sab.flips >= 2) sab.flips -= 2;
      }
    }
    // Le sable coule pendant les 2 minutes du brossage.
    const bt = clipTime(rt, brushTeeth2min);
    if (bt >= 0 && !sab.flipping) sab.level = Math.max(sab.level, bt / brushTeeth2min.duration);
    writeHourglass(rt, angle, bt >= 0 && !sab.flipping);

    // Mousse : elle grossit pendant le brossage, part quand il crache.
    const f = foam();
    const ct = clipTime(rt, dents_crache);
    const nf = noseFoam();
    if (bt >= 0) {
      const p = bt / brushTeeth2min.duration;
      setScale(f, (0.3 + FOAM_MAX * Math.pow(p, 0.7)) * (1 + 0.05 * Math.sin(bt * 9)));
      // La boulette sur le nez arrive d'un coup (petit rebond) au milieu du brossage.
      setScale(nf, bt < NOSE_FOAM_AT ? 0 : outBack((bt - NOSE_FOAM_AT) / 0.35));
      fxClock.foam -= rt.dt;
      if (fxClock.foam <= 0) {
        fxClock.foam = 1.6 - 1.0 * p;
        rt.fx.emit('mousse', mouthPos(rt, tmp), { count: 1, scale: 0.5 + 0.6 * p });
      }
    } else if (ct >= 0) {
      const k = ct < T.crache ? 1 : 1 - smooth((ct - T.crache) / 0.3);
      setScale(f, (0.3 + FOAM_MAX) * k);
      setScale(nf, k);
    } else {
      setScale(f, 0);
      setScale(nf, 0);
    }
    // Noisette de dentifrice : sur les poils dès qu'il a pressé, fond dans la mousse au début du brossage.
    const dt = clipTime(rt, dents_dentifrice);
    const pst = dt >= 0 ? smooth((dt - T.pate) / 0.3) : clipTime(rt, dents_sablier) >= 0 ? 1 : bt >= 0 ? 1 - smooth(bt / 2.5) : 0;
    setScale(paste(), pst);
    // Dents qui brillent : l'éclat surgit, tourne et s'éteint, deux fois pendant le grand sourire.
    const smt = clipTime(rt, dents_sourire);
    const g = glint();
    const k1 = smt < 0 ? 0 : Math.sin(Math.PI * clamp01((smt - T.etincelle1) / 0.8));
    const k2 = smt < 0 ? 0 : Math.sin(Math.PI * clamp01((smt - T.etincelle2 - 0.45) / 0.8));
    setScale(g, Math.max(k1, k2) * 0.95);
    g.rotation.z = smt * 2.2;
    // Gargouillis : petites bulles.
    const rtm = clipTime(rt, dents_rince);
    if (rtm >= T.gargouilleFrom && rtm < T.gargouilleTo) {
      fxClock.bubbles -= rt.dt;
      if (fxClock.bubbles <= 0) {
        fxClock.bubbles = 0.35;
        mouthPos(rt, tmp);
        tmp.y += 0.04;
        rt.fx.emit('bulles', tmp, { count: 1, scale: 0.35 });
      }
    }
  },
  exit(rt) {
    brush.reset(rt);
    tube.reset(rt);
    cup.reset(rt);
    hang(foam(), null);
    hang(noseFoam(), null);
    hang(glint(), null);
    hang(paste(), null);
    sab.flips = 0;
    sab.level = 0;
    sab.flipping = false;
    writeHourglass(rt, 0);
    showClearHourglass(rt, false);
    dentsCues.reset();
  },
};

// ───────────────────────────── REPAS ─────────────────────────────

/** Repas : cuillère, bol ; la vapeur monte du bol. */
const meal = (table: string[], steam: string | null): Stage => ({
  program: [{ clip: CLIPS.eatSpoon, secs: 24 }, idle('sit', 5)],
  table,
  fx: steam ? [{ kind: 'vapeur', every: 1.6, at: { prop: steam }, count: 2, scale: 0.7 }] : [],
});

/**
 * Le dimanche, Papa et Maman déjeunent avec lui, assis sur leurs chaises de part et d'autre de la table
 * (chaises de la cuisine : (−1,2 ; −0,45) et (0,8 ; −0,45), assise 0,48, tournées vers la table).
 */
const SEAT_PARENT = 0.48;
const PARENT_SIT: ProgramItem[] = [
  { clip: idleFor('sit'), secs: 9 },
  { clip: onPosture(CLIPS.laugh, 'sit') },
  { clip: idleFor('sit'), secs: 6 },
  { clip: onPosture(CLIPS.look_around, 'sit') },
];
const dejeunerSemaine = meal(['bol', 'verre_lait'], 'bol');
const dejeunerFamille: Stage = {
  ...dejeunerSemaine,
  extras: [
    { who: 'maman', pos: [-1.2, SEAT_PARENT, -0.45], rotY: 1.2, outfit: 'dimanche', program: PARENT_SIT },
    { who: 'papa', pos: [0.8, SEAT_PARENT, -0.45], rotY: -1.2, outfit: 'dimanche', program: PARENT_SIT.slice(2).concat(PARENT_SIT.slice(0, 2)) },
  ],
};

/** Cuisine et salle de bain : repas, goûter, dents. */
export const STAGES_CUISINE: StageTable = {
  petit_dej: meal(['bol', 'tartine', 'verre_lait'], 'bol'),
  gouter: meal(['pain_chocolat', 'compote'], null),
  dejeuner: ({ target }) => (target.dow === 0 ? dejeunerFamille : dejeunerSemaine),
  diner: meal(['soupe', 'verre_lait'], 'soupe'),
  dents,
};
