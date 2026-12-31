import * as THREE from 'three';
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
import * as R from '../../anim/clips/cuisine';
import type { ClipDef } from '../../anim/types';
import { inflate } from '../../characters/geom';
import { OUTLINE_COLOR } from '../../characters/palette';
import { MeshBuilder } from '../MeshBuilder';
import { basic, outlineMaterial, roomToon, toon, vertexToon } from '../materials';
import { assiette, cuillere, fourchette } from '../props/models';
import { idle, type ProgramItem, type Stage, type StageRuntime, type StageTable } from './types';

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
  /** `place` : où le poser pendant l'activité, à la place de sa position rangée (même parent) ; `taille` : échelle pendant l'activité. */
  constructor(
    readonly name: string,
    public place: Grip | null = null,
    private readonly taille: readonly [number, number, number] | null = null,
  ) {}

  private goHand(rt: StageRuntime, where: 'handL' | 'handR', grip: Grip | null): void {
    rt.props.attach(this.name, rt.rig.sockets[where], grip ?? undefined);
    if (this.taille) rt.props.get(this.name)?.scale.fromArray(this.taille);
  }

  private goHome(rt: StageRuntime): void {
    rt.props.returnHome(this.name);
    const o = rt.props.get(this.name);
    if (!o) return;
    if (this.taille) o.scale.fromArray(this.taille);
    if (!this.place) return;
    o.position.fromArray(this.place.pos);
    o.rotation.set(this.place.rot[0], this.place.rot[1], this.place.rot[2]);
  }

  /**
   * Va vers une patte (prise `grip`) ou retourne à sa place ; la transition commence à l'instant `t0` du clip
   * en cours (celui du repère : juste aussi dans une capture figée). `keep` : reste visible à sa place (vaisselle).
   */
  to(rt: StageRuntime, where: Where, grip: Grip | null, dur: number, t0: number, keep = false): void {
    const o = rt.props.get(this.name);
    if (!o) return;
    o.updateWorldMatrix(true, false);
    mWorld.copy(o.matrixWorld);
    if (where === 'home') this.goHome(rt);
    else this.goHand(rt, where, grip);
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
    if (where === 'home') this.goHome(rt);
    else this.goHand(rt, where, grip);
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

const RT = R.REPAS_T;
const GR = R.GRIPS_REPAS;
const PL = R.PLACES;

/** À partir d'ici le repas est fini : vaisselle presque vide, il est repu (le créneau continue un peu). */
const FIN = 0.8;
/** Ce qu'il reste dans le bol, l'assiette, le verre (1 → presque rien à FIN). */
const reste = (progress: number): number => Math.max(0.05, 1 - 0.95 * clamp01(progress / FIN));

/**
 * Vaisselle à niveau variable : les modèles de la maison sont d'un seul tenant (contenu fusionné). Pendant
 * le repas, on masque le modèle (calque) et on accroche au même objet une copie creuse dont le contenu descend.
 */
interface Vaisselle {
  corps: THREE.Object3D;
  /** Surface du contenu, ou lait du verre (mis à l'échelle). */
  contenu: THREE.Object3D;
  /** Petits morceaux qui flottent (croûtons). */
  morceaux: THREE.Object3D | null;
  y0: number;
  y1: number;
  r0: number;
  r1: number;
}
type VaisselleId = 'bol' | 'soupe' | 'compote' | 'verre_lait';

function creuse(nom: string, profil: [number, number][], couleur: string, fond: string, bord: [number, number, number, string], niveau: [number, number, number, number], extra?: (mb: MeshBuilder) => void): Vaisselle {
  const mb = new MeshBuilder();
  mb.lathe(profil, couleur, {}, 22);
  mb.torus(bord[0], bord[1], bord[3], { pos: [0, bord[2], 0], rot: [Math.PI / 2, 0, 0] }, Math.PI * 2, 5, 24);
  extra?.(mb);
  const corps = new THREE.Group();
  corps.name = `${nom}_repas`;
  corps.add(mb.mesh(vertexToon('objets'), `${nom}_creux`));
  const contenu = new MeshBuilder().cylinder(1, 1, 0.008, fond, {}, 22).mesh(vertexToon('objets'), `${nom}_contenu`);
  corps.add(contenu);
  return { corps, contenu, morceaux: null, y0: niveau[0], y1: niveau[1], r0: niveau[2], r1: niveau[3] };
}

function faireVaisselle(id: VaisselleId): Vaisselle {
  switch (id) {
    case 'bol':
      return creuse(
        'bol',
        [[0, 0], [0.07, 0], [0.08, 0.01], [0.12, 0.06], [0.135, 0.12], [0.125, 0.125], [0.112, 0.07], [0.07, 0.025], [0, 0.02]],
        '#5FB3A9',
        '#7A4A2E',
        [0.13, 0.008, 0.122, '#FFFFFF'],
        [0.028, 0.104, 0.06, 0.12],
        (mb) => {
          for (let i = 0; i < 5; i++) {
            const a = (i / 5) * Math.PI * 2 + 0.3;
            mb.sphere(0.014, '#FFFFFF', { pos: [Math.cos(a) * 0.118, 0.07, Math.sin(a) * 0.118], scale: [0.5, 1, 1] }, 6, 4);
          }
        },
      );
    case 'soupe': {
      const v = creuse(
        'soupe',
        [[0, 0], [0.07, 0], [0.08, 0.01], [0.13, 0.06], [0.145, 0.11], [0.135, 0.115], [0.12, 0.065], [0.075, 0.025], [0, 0.02]],
        '#FFFFFF',
        '#F2953F',
        [0.14, 0.008, 0.11, '#E86A5A'],
        [0.028, 0.096, 0.06, 0.128],
      );
      const mb = new MeshBuilder();
      for (const [x, z] of [[0.03, 0.02], [-0.04, 0.03], [0.01, -0.05], [-0.05, -0.02]] as const) {
        mb.box(0.025, 0.018, 0.025, '#E3A857', { pos: [x, 0.008, z], rot: [0, x * 20, 0] });
      }
      v.morceaux = mb.mesh(vertexToon('objets'), 'croutons');
      v.corps.add(v.morceaux);
      return v;
    }
    case 'compote':
      return creuse(
        'compote',
        [[0, 0], [0.056, 0], [0.074, 0.105], [0.066, 0.108], [0.05, 0.015], [0, 0.012]],
        '#FFFFFF',
        '#F2CB63',
        [0.071, 0.006, 0.107, '#FFFFFF'],
        [0.03, 0.098, 0.035, 0.064],
        (mb) => {
          mb.cylinder(0.0715, 0.0645, 0.045, '#9ED07F', { pos: [0, 0.058, 0] }, 20);
          mb.sphere(0.022, '#E86A5A', { pos: [0, 0.058, 0.067], scale: [1, 1, 0.3] }, 8, 6);
        },
      );
    case 'verre_lait': {
      const corps = new THREE.Group();
      corps.name = 'verre_repas';
      const contenu = new MeshBuilder().cylinder(0.053, 0.045, 0.135, '#FFFFFF', { pos: [0, 0.0675, 0] }, 16).mesh(vertexToon('objets'), 'lait');
      contenu.position.y = 0.01;
      corps.add(contenu);
      const verre = new MeshBuilder()
        .cylinder(0.06, 0.05, 0.16, '#CFE8F2', { pos: [0, 0.08, 0] }, 16)
        .mesh(vertexToon('verre_repas', { transparent: true, opacity: 0.38, depthWrite: false }), 'verre');
      verre.renderOrder = 2;
      corps.add(verre);
      // Bords bleutés : le verre se détache du pull rayé.
      const bords = new MeshBuilder()
        .torus(0.058, 0.006, '#7FB6D2', { pos: [0, 0.158, 0], rot: [Math.PI / 2, 0, 0] }, Math.PI * 2, 5, 20)
        .torus(0.049, 0.006, '#7FB6D2', { pos: [0, 0.006, 0], rot: [Math.PI / 2, 0, 0] }, Math.PI * 2, 5, 20);
      corps.add(bords.mesh(vertexToon('objets'), 'verre_bords'));
      return { corps, contenu, morceaux: null, y0: 0, y1: 0, r0: 0, r1: 0 };
    }
  }
}

const vaisselles = new Map<VaisselleId, Vaisselle>();
function vaisselle(id: VaisselleId): Vaisselle {
  let v = vaisselles.get(id);
  if (!v) {
    v = faireVaisselle(id);
    vaisselles.set(id, v);
  }
  return v;
}

function niveau(v: Vaisselle, L: number): void {
  if (v.r1 === 0) {
    // verre : la hauteur de lait
    v.contenu.scale.y = Math.max(0.04, L);
    return;
  }
  // Racine : on voit encore le contenu à mi-repas (vu d'un peu haut, le bord du bol cache le fond).
  const k = Math.sqrt(L);
  const y = v.y0 + (v.y1 - v.y0) * k;
  const r = v.r0 + (v.r1 - v.r0) * k;
  v.contenu.position.y = y;
  v.contenu.scale.set(r, 1, r);
  if (v.morceaux) {
    v.morceaux.position.y = y;
    v.morceaux.visible = L > 0.3;
    v.morceaux.scale.setScalar(0.6 + 0.4 * L);
  }
}

/** Remplace l'objet de la maison par sa copie à niveau variable (ou le remet). */
function montreCreux(rt: StageRuntime, id: VaisselleId, on: boolean): void {
  const o = rt.props.get(id);
  if (!o) return;
  if (on) {
    o.layers.disableAll();
    o.add(vaisselle(id).corps);
  } else {
    o.layers.set(0);
    vaisselles.get(id)?.corps.removeFromParent();
  }
}

let moustacheMesh: THREE.Mesh | null = null;

/** Moustache de chocolat au-dessus de la bouche (repère de la prise « bouche ») : deux grosses virgules. */
function moustache(): THREE.Mesh {
  if (moustacheMesh) return moustacheMesh;
  const mb = new MeshBuilder();
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const k = i / 5;
      const x = s * (0.012 + 0.098 * k);
      const y = 0.036 - 0.008 * Math.sin(k * Math.PI) + 0.008 * k * k * k;
      mb.sphere(0.023 - 0.01 * k, '#6E3F25', { pos: [x, y, 0.016 - Math.abs(x) * 0.32], scale: [1.2, 0.85, 0.7] }, 8, 6);
    }
  }
  moustacheMesh = mb.mesh(vertexToon('objets'), 'moustache_chocolat');
  moustacheMesh.visible = false;
  return moustacheMesh;
}

let boucheeMesh: THREE.Mesh | null = null;

/** Ce qu'il y a sur la cuillère ou la fourchette, du plat à la bouche (couleur du plat). */
function bouchee(): THREE.Mesh {
  if (boucheeMesh) return boucheeMesh;
  const mb = new MeshBuilder();
  mb.sphere(0.036, '#FFFFFF', { pos: [0, 0, 0], scale: [1, 1.15, 0.7] }, 8, 6);
  mb.sphere(0.02, '#FFFFFF', { pos: [0.014, 0.018, 0.012] }, 6, 5);
  boucheeMesh = mb.mesh(toon('#F2A65A'), 'bouchee');
  boucheeMesh.visible = false;
  return boucheeMesh;
}

type CouvertId = 'cuillere' | 'fourchette';
type MainId = 'tartine' | 'pain_chocolat';
type Parent = 'maman' | 'papa';
const PARENTS_ID: readonly Parent[] = ['maman', 'papa'];

/** Ce qu'il y a sur la table pour un repas. */
interface Repas {
  plat: 'bol' | 'soupe' | 'assiette' | 'compote';
  /** Le chaud : vapeur au-dessus du plat (tant qu'il est plein). */
  fumant?: boolean;
  /** Couleur de la bouchée sur le couvert. */
  bouchee?: string;
  couvert?: CouvertId;
  /** Nourriture tenue à la main, à sa gauche. */
  main?: MainId;
  /** Verre à gauche (G) ou à droite (D). */
  verre?: 'G' | 'D';
  famille?: boolean;
  /** Nappe vichy du dimanche. */
  nappe?: boolean;
}

const couverts: Readonly<Record<CouvertId, Carry>> = {
  cuillere: new Carry('cuillere', PL.couvert, R.COUVERT_TAILLE),
  fourchette: new Carry('fourchette', PL.couvert, R.COUVERT_TAILLE),
};

const contours: Partial<Record<CouvertId, THREE.Mesh>> = {};

/** Contour sombre du couvert (comme celui des personnages), accroché à l'objet pendant le repas : lisible de loin. */
function contour(id: CouvertId): THREE.Mesh {
  let c = contours[id];
  if (!c) {
    const modele = (id === 'cuillere' ? cuillere() : fourchette()) as THREE.Mesh;
    c = new THREE.Mesh(inflate(modele.geometry, 0.006), outlineMaterial(OUTLINE_COLOR));
    c.name = 'contour_repas';
    contours[id] = c;
  }
  return c;
}
const mains: Readonly<Record<MainId, Carry>> = {
  tartine: new Carry('tartine', PL.main),
  pain_chocolat: new Carry('pain_chocolat', PL.main),
};
const verre = new Carry('verre_lait', PL.verreG);
/** Nombre de morceaux de la tartine et du pain au chocolat (m0… ; on croque du côté du dernier). */
const MORCEAUX: Readonly<Record<MainId, number>> = { tartine: 4, pain_chocolat: 3 };
const MORCEAU = ['m0', 'm1', 'm2', 'm3'] as const;

/** État du repas en cours (un seul à la fois). */
const table = {
  cfg: { plat: 'bol' } as Repas,
  /** Morceaux déjà croqués de la tartine (ou du pain) en cours. */
  croques: 0,
  /** Première image du repas : la progression du créneau n'est connue qu'à partir de là. */
  neuf: true,
  /** La nouvelle tartine surgit sur la table au début de ce clip. */
  surgit: null as ClipDef | null,
  /** Bol tenu à deux pattes : 0 = sur la table, 1 = entre les pattes. */
  bolW: 0,
  bolTilt: 0,
  vapeur: 0,
  fins: 0,
  lampe: null as THREE.Object3D | null,
  lampeY: 0,
};

/** Bouchées déjà prises au début d'un cycle : la tartine entière au début du repas, une croûte à la fin. */
function croquesAuDebut(main: MainId, p: number): number {
  const n = MORCEAUX[main];
  if (p >= FIN) return n - 1;
  return n === 4 ? (p < 0.4 ? 0 : p < 0.65 ? 1 : 2) : p < 0.55 ? 0 : 1;
}

function ecritMorceaux(rt: StageRuntime): void {
  const main = table.cfg.main;
  if (!main) return;
  const o = rt.props.get(main);
  if (!o) return;
  const n = MORCEAUX[main];
  for (let i = 0; i < o.children.length; i++) {
    const c = o.children[i] as THREE.Object3D;
    for (let k = 0; k < n; k++) if (c.name === MORCEAU[k]) c.visible = k < n - table.croques;
  }
}

const CROQUES: Readonly<Record<MainId, readonly ClipDef[]>> = {
  tartine: [R.repas_croque, R.repas_croque2, R.repas_croque3],
  pain_chocolat: [R.gouter_croque, R.gouter_croque2],
};
const TOUS_CROQUES: readonly ClipDef[] = [...CROQUES.tartine, ...CROQUES.pain_chocolat];
/** Clips où il tient le couvert / où le couvert est posé sur la table. */
const COUVERT_TENU = new Set<ClipDef>([
  R.repas_mange,
  R.repas_pique,
  R.repas_avion,
  R.repas_boit,
  R.repas_miam,
  R.repas_dodeline,
  R.diner_souffle,
  R.repas_ecoute_papa,
  R.repas_ecoute_maman,
  R.repas_rit,
  R.repas_raconte,
]);
const COUVERT_POSE = new Set<ClipDef>([R.repas_repu, R.gouter_joie, R.gouter_compote, R.pdj_miam, R.pdj_dodeline, ...TOUS_CROQUES]);
/** Clips où il mange : une fois le repas fini, il se repose, repu, à la place. */
const MANGE = new Set<ClipDef>([R.repas_mange, R.repas_pique, R.repas_avion, R.repas_boit, R.pdj_moustache, R.pdj_gorgee, R.pdj_lait, R.gouter_compote, R.diner_souffle, ...TOUS_CROQUES]);

/** Le clip à jouer à la place de celui du programme (bouchée suivante de la tartine, fin du repas), ou null. */
function remplace(rt: StageRuntime, clip: ClipDef): ClipDef | null {
  const cfg = table.cfg;
  const libre = !cfg.couvert || cfg.plat === 'compote';
  if (rt.progress >= FIN && MANGE.has(clip)) {
    table.fins++;
    return table.fins % 2 ? R.repas_repu : libre ? R.pdj_dodeline : R.repas_dodeline;
  }
  if (cfg.main && TOUS_CROQUES.includes(clip)) {
    const bon = CROQUES[cfg.main][table.croques] ?? R.pdj_miam;
    return bon === clip ? null : bon;
  }
  return null;
}

/** Ce que font Papa et Maman pendant chaque clip du lapin (sinon, ils mangent). */
type Role = 'mange' | 'raconte' | 'ecoute' | 'rit';
const FAMILLE = new Map<ClipDef, Readonly<Record<Parent, Role>>>([
  [R.repas_ecoute_papa, { maman: 'ecoute', papa: 'raconte' }],
  [R.repas_ecoute_maman, { maman: 'raconte', papa: 'ecoute' }],
  [R.repas_raconte, { maman: 'ecoute', papa: 'ecoute' }],
  [R.repas_rit, { maman: 'rit', papa: 'rit' }],
]);

/** Décalage (s) de Papa sur Maman quand ils mangent. */
const PAPA_DECALE = 3.6;

function famille(rt: StageRuntime, clip: ClipDef | null): void {
  const roles = clip ? FAMILLE.get(clip) : undefined;
  for (let i = 0; i < PARENTS_ID.length; i++) {
    const who = PARENTS_ID[i] as Parent;
    const e = rt.extra(who);
    if (!e) continue;
    const role: Role = roles ? roles[who] : rt.progress >= FIN ? 'ecoute' : 'mange';
    const c = R.PARENTS[who][role];
    // Papa mange à contretemps de Maman.
    if (e.animator.currentClip !== c || !c.loop) e.animator.play(c, { fade: 0.4, time: role === 'mange' && who === 'papa' ? PAPA_DECALE : 0 });
  }
}

/** Assiettes ou bols de soupe des parents, et leurs couverts (fabriqués une fois, accrochés pendant le repas). */
interface CouvertParent {
  soupe: Vaisselle;
  assiette: THREE.Object3D;
  repas: THREE.Object3D | null;
  cuillere: THREE.Object3D;
  fourchette: THREE.Object3D;
}
let couvertsParents: Record<Parent, CouvertParent> | null = null;
function couvertParent(who: Parent): CouvertParent {
  if (!couvertsParents) {
    const faire = (): CouvertParent => {
      const a = assiette();
      const c = { soupe: faireVaisselle('soupe'), assiette: a, repas: a.getObjectByName('repas') ?? null, cuillere: cuillere(), fourchette: fourchette() };
      for (const o of [c.cuillere, c.fourchette]) o.rotation.set(GR.couvert.rot[0], GR.couvert.rot[1], GR.couvert.rot[2]);
      return c;
    };
    couvertsParents = { maman: faire(), papa: faire() };
  }
  return couvertsParents[who];
}
/** Place de leur vaisselle (repère `place_table`), devant eux (Papa : à côté du petit vase). */
const VAISSELLE_PARENT: Readonly<Record<Parent, readonly [number, number, number]>> = {
  maman: [-0.58, 0, 0.55],
  papa: [0.53, 0, 0.4],
};

function dresseParents(rt: StageRuntime, on: boolean): void {
  if (!on && !couvertsParents) return;
  const place = rt.parts.place_table;
  for (const who of PARENTS_ID) {
    const c = couvertParent(who);
    c.soupe.corps.removeFromParent();
    c.assiette.removeFromParent();
    c.cuillere.removeFromParent();
    c.fourchette.removeFromParent();
    if (!on || !place) continue;
    const plat = table.cfg.plat === 'assiette' ? c.assiette : c.soupe.corps;
    plat.position.fromArray(VAISSELLE_PARENT[who]);
    place.add(plat);
    rt.extra(who)?.rig.sockets.handR.add(table.cfg.couvert === 'fourchette' ? c.fourchette : c.cuillere);
  }
}

// ── Repères : prises, morsures, souffles ──

const VAPEUR_OPTS = { count: 2, scale: 0.3 } as const;
const SOUFFLE_OPTS = { count: 1, scale: 0.5 } as const;

function auDessusDuPlat(rt: StageRuntime, dy: number): boolean {
  const o = rt.props.get(table.cfg.plat);
  if (!o) return false;
  o.getWorldPosition(tmp);
  tmp.y += dy;
  return true;
}
const souffle = (rt: StageRuntime): void => {
  if (!auDessusDuPlat(rt, 0.1)) return;
  tmp.z += 0.2;
  rt.fx.emit('vapeur', tmp, SOUFFLE_OPTS);
};

const REPAS_CUES: Cue[] = [
  ...(['tartine', 'pain_chocolat'] as const).flatMap((m) =>
    CROQUES[m].flatMap((clip): Cue[] => [
      { clip, at: RT.prendMain, run: (rt) => mains[m].to(rt, 'handL', m === 'tartine' ? GR.tartine : GR.painChocolat, 0.35, RT.prendMain) },
      {
        clip,
        at: RT.croque,
        run: (rt) => {
          table.croques = Math.min(MORCEAUX[m] - 1, table.croques + 1);
          ecritMorceaux(rt);
        },
      },
      { clip, at: RT.poseMain, run: (rt) => mains[m].where !== 'home' && mains[m].to(rt, 'home', null, 0.3, RT.poseMain, true) },
    ]),
  ),
  { clip: R.repas_boit, at: RT.verrePrend, run: (rt) => verre.to(rt, 'handL', GR.verreG, 0.3, RT.verrePrend) },
  { clip: R.repas_boit, at: RT.verrePose, run: (rt) => verre.where !== 'home' && verre.to(rt, 'home', null, 0.3, RT.verrePose, true) },
  { clip: R.pdj_lait, at: RT.verrePrend, run: (rt) => verre.to(rt, 'handR', GR.verreD, 0.3, RT.verrePrend) },
  { clip: R.pdj_lait, at: RT.verrePose, run: (rt) => verre.where !== 'home' && verre.to(rt, 'home', null, 0.3, RT.verrePose, true) },
  { clip: R.gouter_compote, at: RT.cuillerePrend, run: (rt) => couverts.cuillere.to(rt, 'handR', GR.couvert, 0.35, RT.cuillerePrend) },
  { clip: R.gouter_compote, at: RT.cuillerePose, run: (rt) => couverts.cuillere.where !== 'home' && couverts.cuillere.to(rt, 'home', null, 0.3, RT.cuillerePose, true) },
  ...RT.souffles.map((at): Cue => ({ clip: R.diner_souffle, at, run: souffle })),
  ...RT.soufflesBol.map((at): Cue => ({ clip: R.pdj_moustache, at, run: souffle })),
];
const repasCues = new CueTrack(REPAS_CUES);

// ── Le bol à deux pattes ──

const pawL = new THREE.Vector3();
const pawR = new THREE.Vector3();
const bolP = new THREE.Vector3();
/** Centre de la patte (repère de la prise) ; milieu des pattes dans le repère du bol (moitié arrière du bol). */
const PATTE_Z = -0.0385;
const BOL_TENU_Y = 0.05;
const BOL_TENU_Z = -0.075;
/** Distance minimale au lapin quand il porte le bol (z, repère `place_table`). */
const BOL_Z_MIN = -0.045;

/** Bol entre les deux pattes : il suit leur milieu et penche vers la bouche pendant qu'il boit. */
function porteBol(rt: StageRuntime): void {
  const o = rt.props.get('bol');
  if (!o || !o.parent) return;
  const tm = clipTime(rt, R.pdj_moustache);
  const tg = clipTime(rt, R.pdj_gorgee);
  if (tm >= 0 || tg >= 0) {
    const t = tm >= 0 ? tm : tg;
    const prend = tm >= 0 ? RT.bolPrend : RT.gorgeePrend;
    const from = tm >= 0 ? RT.bolBoitFrom : RT.gorgeeBoitFrom;
    const to = tm >= 0 ? RT.bolBoitTo : RT.gorgeeBoitTo;
    const pose = tm >= 0 ? RT.bolPose : RT.gorgeePose;
    table.bolW = smooth((t - prend) / 0.3) * (1 - smooth((t - pose) / 0.3));
    const boit = smooth((t - from) / 0.45) * (1 - smooth((t - to + 0.3) / 0.45));
    table.bolTilt = -boit * (0.3 + 0.2 * smooth((t - from - 0.6) / 1.2));
  } else {
    // Interrompu (il rit, il part…) : le bol revient doucement sur la table.
    table.bolW = Math.max(0, table.bolW - rt.dt * 3.5);
    table.bolTilt *= table.bolW;
  }
  const w = table.bolW;
  o.position.fromArray(PL.bol.pos);
  o.rotation.set(table.bolTilt, 0, 0);
  if (w <= 0) return;
  rt.rig.sockets.handL.localToWorld(pawL.set(0, 0, PATTE_Z));
  rt.rig.sockets.handR.localToWorld(pawR.set(0, 0, PATTE_Z));
  bolP.addVectors(pawL, pawR).multiplyScalar(0.5);
  const c = Math.cos(table.bolTilt);
  const s = Math.sin(table.bolTilt);
  bolP.y -= BOL_TENU_Y * c - BOL_TENU_Z * s;
  bolP.z -= BOL_TENU_Y * s + BOL_TENU_Z * c;
  o.parent.worldToLocal(bolP);
  // Jamais plus près du ventre : penché en avant, il passerait à travers le bol.
  bolP.z = Math.max(bolP.z, BOL_Z_MIN);
  o.position.lerp(bolP, w);
}

/** Une bouchée est sur le couvert entre le plat et la bouche. */
function boucheeVisible(rt: StageRuntime): boolean {
  const c = rt.animator.currentClip;
  const t = rt.animator.clipTime;
  if (c === R.diner_souffle) return t > 2.95 && t < 3.6;
  if (c === R.repas_avion) return t > RT.avion[0] && t < RT.avion[1];
  const t0 = c === R.repas_mange || c === R.repas_pique ? 0 : c === R.gouter_compote ? RT.compoteMange : -1;
  if (t0 < 0) return false;
  for (let i = 0; i < RT.bouchees.length; i++) {
    const b = RT.bouchees[i] as readonly [number, number];
    if (t > t0 + b[0] && t < t0 + b[1]) return true;
  }
  return false;
}

const LAMPE_MONTE = 0.24;

/** Un repas : la table mise, le programme, et tout ce qui se vide, se prend et se repose. */
function repas(cfg: Repas, program: ProgramItem[]): Stage {
  const couvert = cfg.couvert ? couverts[cfg.couvert] : null;
  const main = cfg.main ? mains[cfg.main] : null;
  /** Le couvert est tenu d'un bout à l'autre du repas (au goûter, il reste sur la table entre deux). */
  const tenu = cfg.plat !== 'compote';
  /** Clip qui ouvre le cycle : une nouvelle tartine surgit alors sur la table. */
  const premier = program[0]?.clip ?? null;
  return {
    program: devFrom(program),
    extras: cfg.famille
      ? [
          { who: 'maman', pos: [-1.2, SEAT_PARENT, -0.45], rotY: 1.2, outfit: cfg.nappe ? 'dimanche' : 'jour', program: [{ clip: R.PARENTS.maman.mange, secs: 1e6 }] },
          { who: 'papa', pos: [0.8, SEAT_PARENT, -0.45], rotY: -1.2, outfit: cfg.nappe ? 'dimanche' : 'jour', program: [{ clip: R.PARENTS.papa.mange, secs: 1e6 }] },
        ]
      : [],
    enter(rt) {
      table.cfg = cfg;
      table.bolW = 0;
      table.bolTilt = 0;
      table.vapeur = 0.4;
      table.fins = 0;
      table.surgit = null;
      table.neuf = true;
      repasCues.reset();
      // Le plat, rapproché du bord de la table.
      rt.props.returnHome(cfg.plat);
      const plat = rt.props.get(cfg.plat);
      if (plat) {
        plat.visible = true;
        plat.position.fromArray(PL[cfg.plat === 'soupe' ? 'bol' : cfg.plat].pos);
      }
      if (cfg.plat !== 'assiette') montreCreux(rt, cfg.plat, true);
      if (couvert) {
        couvert.snap(rt, tenu ? 'handR' : 'home', tenu ? GR.couvert : null, true);
        const b = bouchee();
        if (cfg.bouchee) b.material = toon(cfg.bouchee);
        b.position.set(0, cfg.couvert === 'fourchette' ? 0.2 : 0.172, cfg.couvert === 'fourchette' ? 0.008 : 0.022);
        hang(b, rt.props.get(couvert.name));
        rt.props.get(couvert.name)?.add(contour(cfg.couvert as CouvertId));
      }
      if (cfg.verre) {
        verre.place = cfg.verre === 'G' ? PL.verreG : PL.verreD;
        verre.snap(rt, 'home', null, true);
        montreCreux(rt, 'verre_lait', true);
      }
      if (main && cfg.main) {
        main.snap(rt, 'home', null, true);
        table.croques = 0;
        ecritMorceaux(rt);
      }
      if (cfg.plat === 'bol') hang(moustache(), rt.rig.sockets.mouth);
      if (cfg.famille) {
        dresseParents(rt, true);
        // Dès le début, Papa mange à contretemps de Maman.
        rt.extra('papa')?.animator.play(R.PARENTS.papa.mange, { fade: 0, time: PAPA_DECALE });
      }
      const nappe = rt.parts.nappe_dimanche;
      if (cfg.nappe && nappe) nappe.visible = true;
      // La suspension passe devant les oreilles : elle remonte un peu pendant le repas.
      table.lampe = rt.parts.suspension ?? null;
      if (table.lampe) table.lampeY = table.lampe.position.y;
    },
    update(rt) {
      const a = rt.animator;
      repasCues.update(rt);
      if (table.neuf) {
        // Rechargement au milieu du créneau : la tartine est déjà entamée.
        table.neuf = false;
        if (cfg.main) table.croques = croquesAuDebut(cfg.main, rt.progress);
        ecritMorceaux(rt);
      }
      if (repasCues.started && a.currentClip) {
        const autre = remplace(rt, a.currentClip);
        if (autre) a.play(autre, { fade: 0.35 });
        const c = a.currentClip;
        // Chaque chose à sa place au début du clip (même si le précédent a été interrompu).
        if (couvert) {
          if (COUVERT_TENU.has(c) && tenu && couvert.where !== 'handR') couvert.to(rt, 'handR', GR.couvert, 0.3, 0);
          else if (COUVERT_POSE.has(c) && couvert.where !== 'home') couvert.to(rt, 'home', null, 0.3, 0, true);
        }
        if (cfg.verre && verre.where !== 'home') verre.to(rt, 'home', null, 0.3, 0, true);
        if (main && cfg.main) {
          if (main.where !== 'home') main.to(rt, 'home', null, 0.3, 0, true);
          const n = croquesAuDebut(cfg.main, rt.progress);
          if (c === premier && table.croques > n) {
            table.croques = n;
            table.surgit = c;
          } else if (rt.progress >= FIN) {
            table.croques = n;
          }
          ecritMorceaux(rt);
        }
        if (cfg.famille) famille(rt, c);
      }
      couvert?.update(rt);
      if (cfg.verre) verre.update(rt);
      main?.update(rt);
      if (cfg.plat === 'bol') porteBol(rt);

      // Une nouvelle tartine surgit (petit rebond).
      if (main && table.surgit) {
        const t = clipTime(rt, table.surgit);
        rt.props.get(main.name)?.scale.setScalar(t < 0 ? 1 : Math.max(0.02, outBack(t / 0.4)));
        if (t < 0 || t > 0.4) table.surgit = null;
      }

      // Le contenu baisse au fil du créneau.
      const L = reste(rt.progress);
      if (cfg.plat === 'assiette') {
        const o = rt.props.get('assiette')?.children[1];
        o?.scale.setScalar(0.25 + 0.75 * L);
      } else niveau(vaisselle(cfg.plat), L);
      if (cfg.verre) niveau(vaisselle('verre_lait'), L);
      if (cfg.famille && couvertsParents) {
        for (let i = 0; i < PARENTS_ID.length; i++) {
          const c = couvertsParents[PARENTS_ID[i] as Parent];
          niveau(c.soupe, L);
          c.repas?.scale.setScalar(0.25 + 0.75 * L);
        }
      }
      if (couvert) bouchee().visible = boucheeVisible(rt);

      // Moustache de chocolat : cachée derrière le bol quand elle apparaît, essuyée du dos de la patte.
      if (cfg.plat === 'bol') {
        const tm = clipTime(rt, R.pdj_moustache);
        const tg = clipTime(rt, R.pdj_gorgee);
        const k =
          tm >= 0
            ? tm < RT.moustache
              ? 0
              : 1 - smooth((tm - RT.essuieFrom - 0.1) / (RT.essuieTo - RT.essuieFrom))
            : tg >= 3.2
              ? 0.72 * (1 - smooth((tg - RT.lecheFrom) / (RT.lecheTo - RT.lecheFrom)))
              : 0;
        setScale(moustache(), k);
      }

      // Vapeur au-dessus du plat chaud : de moins en moins.
      if (cfg.fumant && L > 0.35) {
        table.vapeur -= rt.dt;
        if (table.vapeur <= 0) {
          table.vapeur = 0.9 + 1.4 * (1 - L);
          if (table.bolW < 0.05 && auDessusDuPlat(rt, 0.12)) {
            tmp.x += 0.07 * Math.sin(rt.t * 5);
            tmp.z += 0.1;
            rt.fx.emit('vapeur', tmp, VAPEUR_OPTS);
          }
        }
      }

      if (table.lampe) table.lampe.position.y = table.lampeY + LAMPE_MONTE * smooth(rt.t / 0.8);
    },
    exit(rt) {
      couvert?.reset(rt);
      main?.reset(rt);
      if (main) {
        table.croques = 0;
        ecritMorceaux(rt);
      }
      if (cfg.verre) {
        verre.reset(rt);
        montreCreux(rt, 'verre_lait', false);
      }
      if (cfg.plat !== 'assiette') montreCreux(rt, cfg.plat, false);
      else rt.props.get('assiette')?.children[1]?.scale.setScalar(1);
      rt.props.returnHome(cfg.plat);
      hang(bouchee(), null);
      if (cfg.couvert) contours[cfg.couvert]?.removeFromParent();
      hang(moustache(), null);
      dresseParents(rt, false);
      const nappe = rt.parts.nappe_dimanche;
      if (nappe) nappe.visible = false;
      if (table.lampe) table.lampe.position.y = table.lampeY;
      table.lampe = null;
      table.surgit = null;
      repasCues.reset();
    },
  };
}

/** Assise des chaises des parents ((−1,2 ; −0,45) et (0,8 ; −0,45), tournées vers la table). */
const SEAT_PARENT = 0.48;

/** Petit-déjeuner : bol de chocolat à deux pattes, moustache, tartine, lait (environ 70 s par cycle). */
const petitDej = repas({ plat: 'bol', fumant: true, main: 'tartine', verre: 'D' }, [
  { clip: R.pdj_moustache },
  { clip: R.repas_croque },
  { clip: R.pdj_miam },
  { clip: R.repas_croque2 },
  { clip: R.pdj_lait },
  { clip: R.pdj_dodeline },
  { clip: R.repas_croque3 },
  { clip: R.pdj_gorgee },
  { clip: R.pdj_miam },
  { clip: R.pdj_lait },
  { clip: R.pdj_gorgee },
  { clip: R.pdj_dodeline },
]);

/** Goûter : « youpi ! », pain au chocolat, compote, ventre content (environ 60 s). */
const gouter = repas({ plat: 'compote', bouchee: '#F2CB63', couvert: 'cuillere', main: 'pain_chocolat' }, [
  { clip: R.gouter_joie },
  { clip: R.gouter_croque },
  { clip: R.pdj_miam },
  { clip: R.gouter_croque2 },
  { clip: R.pdj_dodeline },
  { clip: R.gouter_compote },
  { clip: R.pdj_miam },
  { clip: R.gouter_compote },
  { clip: R.pdj_dodeline },
]);

/** Déjeuner de la semaine : à la fourchette, la bouchée fait l'avion, il boit, il se régale (environ 65 s). */
const dejeunerSemaine = repas({ plat: 'assiette', bouchee: '#F5E2A8', couvert: 'fourchette', verre: 'G' }, [
  { clip: R.repas_pique },
  { clip: R.repas_miam },
  { clip: R.repas_avion },
  { clip: R.repas_boit },
  { clip: R.repas_pique },
  { clip: R.repas_dodeline },
  { clip: R.repas_avion },
  { clip: R.repas_miam },
  { clip: R.repas_boit },
]);

/** À table en famille : on mange, Papa raconte, on rit, Maman raconte, puis c'est au tour du lapin (environ 75 s). */
const enFamille = (mange: ClipDef): ProgramItem[] => [
  { clip: mange },
  { clip: R.repas_ecoute_papa },
  { clip: R.repas_rit },
  { clip: mange },
  { clip: R.repas_boit },
  { clip: R.repas_ecoute_maman },
  { clip: R.repas_miam },
  { clip: R.repas_raconte },
  { clip: R.repas_rit },
  { clip: mange },
  { clip: R.repas_dodeline },
];
const dejeunerDimanche = repas({ plat: 'assiette', bouchee: '#F5E2A8', couvert: 'fourchette', verre: 'G', famille: true, nappe: true }, enFamille(R.repas_pique));
const diner = repas({ plat: 'soupe', fumant: true, bouchee: '#F2953F', couvert: 'cuillere', verre: 'G', famille: true }, [{ clip: R.diner_souffle }, ...enFamille(R.repas_mange)]);

/** Mises en scène du groupe (tests). */
export const CUISINE_STAGES = { petitDej, gouter, dejeunerSemaine, dejeunerDimanche, diner } as const;

/** Cuisine et salle de bain : repas, goûter, dents. */
export const STAGES_CUISINE: StageTable = {
  petit_dej: petitDej,
  gouter,
  dejeuner: ({ target }) => (target.dow === 0 ? dejeunerDimanche : dejeunerSemaine),
  diner,
  dents,
};
