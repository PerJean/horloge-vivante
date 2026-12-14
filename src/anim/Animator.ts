import * as THREE from 'three';
import { mulberry32 } from '../core/rng';
import { JOINT_NAMES } from '../scene/contracts';
import type { EyeMode, MouthMode, PropLibrary, Rig, V3 } from '../scene/contracts';
import type { FaceRig } from '../characters/face';
import { applyPose, blendPose, compiled, PoseBuffer, sampleClip, STRIDE, wrapTime, type CompiledClip } from './compile';
import { smoothstep } from './easing';
import { createFallbackProps } from './fallbackProps';
import { Blink, Breath, EarSprings, Look, NoseTwitch, Sway, TailWag } from './layers';
import type { ClipDef, DriveContext, SocketName } from './types';

/**
 * Animator : joue un clip sur un personnage, avec fondu enchaîné, événements, points de sortie,
 * objets tenus et couches vivantes (respiration, clignement, ressort des oreilles, regard, nez,
 * balancement, queue). AUCUNE allocation par image (update / setClipTime).
 *
 *   const anim = new Animator(rig, { props: house.props });
 *   anim.play(CLIPS.brushTeeth);
 *   anim.onEvent((name) => { if (name === 'mousse') foam.grow(); });
 *   // à chaque image : hopper.update(dt); anim.update(dt);
 */

export const DEFAULT_FADE = 0.35;

export interface AnimatorOptions {
  /** Objets de la maison. Un nom inconnu (ou pas de bibliothèque) → objet factice (anim/fallbackProps). */
  props?: PropLibrary | null;
  /** Graine des couches aléatoires (clignement, nez, oreilles) : captures reproductibles. */
  seed?: number;
}

export interface PlayOptions {
  /** Durée du fondu depuis la pose courante (s). Défaut 0,35 ; 0 = coupe franche. */
  fade?: number;
  /** Instant de départ dans le clip (s). */
  time?: number;
}

/** Surcouche additive (Hopper, réactions) : ajoute des décalages à la pose avant les couches vivantes. */
export interface PoseOverlay {
  writeOverlay(pose: PoseBuffer): void;
}

export type AnimEventListener = (name: string, clip: string) => void;

/** Champs facultatifs d'un CritterRig (characters/rig.ts) dont l'Animator sait tirer parti. */
interface RigExtras {
  rest?: Float32Array;
  face?: FaceRig;
}

const EYES_OPEN: Readonly<Record<EyeMode, boolean>> = { open: true, wide: true, half: true, closed: false, happy: false };

function captureRest(joints: readonly THREE.Object3D[]): Float32Array {
  const rest = new Float32Array(joints.length * STRIDE);
  joints.forEach((j, i) => {
    rest.set([j.rotation.x, j.rotation.y, j.rotation.z, j.position.x, j.position.y, j.position.z, j.scale.x, j.scale.y, j.scale.z], i * STRIDE);
  });
  return rest;
}

export class Animator {
  readonly rig: Rig;
  /** Pose finale de la dernière image (clip + fondu + surcouches + couches vivantes). */
  readonly pose = new PoseBuffer();
  /** Vitesse de lecture (debug : accéléré). */
  speed = 1;
  /** Couches vivantes actives (l'éditeur de poses les coupe). */
  livingLayers = true;

  private readonly sampled = new PoseBuffer();
  private readonly mixed = new PoseBuffer();
  private readonly from = new PoseBuffer();
  private readonly joints: THREE.Object3D[];
  private readonly rest: Float32Array;
  private readonly face: FaceRig | null;
  private readonly earBases: THREE.Object3D[];

  private clip: CompiledClip | null = null;
  private t = 0;
  /** Dernier instant pour lequel les événements ont été émis. */
  private lastT = 0;
  private fadeDur = 0;
  private fadeT = 0;
  private progress = 0;
  private clock = 0;
  private readonly lookTarget = new THREE.Vector3();
  private hasLookTarget = false;
  private readonly listeners: AnimEventListener[] = [];
  private readonly overlays: PoseOverlay[] = [];
  private exitCb: (() => void) | null = null;
  private exitNow = false;

  private readonly breath = new Breath();
  private readonly blink: Blink;
  private readonly sway = new Sway();
  private readonly nose: NoseTwitch;
  private readonly tail = new TailWag();
  private readonly ears: EarSprings;
  private readonly look = new Look();

  private readonly props: PropLibrary | null;
  private fallback: ReturnType<typeof createFallbackProps> | null = null;
  /** Objets tenus : nom → bibliothèque qui l'a attaché. */
  private readonly held = new Map<string, PropLibrary>();
  private readonly ctx: DriveContext;

  constructor(rig: Rig, opts: AnimatorOptions = {}) {
    this.rig = rig;
    this.joints = JOINT_NAMES.map((n) => rig.joints[n]);
    const ex = rig as Rig & RigExtras;
    this.rest = ex.rest ?? captureRest(this.joints);
    this.face = ex.face ?? null;
    this.earBases = [rig.joints.earL1, rig.joints.earR1];
    this.props = opts.props ?? null;
    const rnd = mulberry32(opts.seed ?? 1);
    this.blink = new Blink(rnd);
    this.nose = new NoseTwitch(rnd);
    this.ears = new EarSprings(rnd);
    this.ctx = { t: 0, duration: 1, progress: 0, dt: 0, pose: this.pose, eyeOpenness: 1 };
  }

  // ───────────────────────────── Lecture ─────────────────────────────

  /** Joue un clip (fondu de 0,35 s depuis la pose courante par défaut). Rejouer le même clip le relance. */
  play(def: ClipDef | CompiledClip, opts: PlayOptions = {}): void {
    const c = compiled(def);
    const fade = opts.fade ?? DEFAULT_FADE;
    if (this.clip && fade > 0) {
      this.from.copy(this.mixed);
      this.fadeDur = fade;
      this.fadeT = 0;
    } else {
      this.fadeDur = 0;
    }
    this.clip = c;
    this.t = wrapTime(c, opts.time ?? 0);
    this.lastT = this.t - 1e-6;
    this.exitCb = null;
    this.exitNow = false;
    this.swapProps(c);
  }

  /** Clip en cours (null avant le premier play). */
  get currentClip(): ClipDef | null {
    return this.clip?.def ?? null;
  }

  /** Instant courant dans le clip (s). */
  get clipTime(): number {
    return this.t;
  }

  /** Clip non bouclé arrivé à sa fin (la dernière pose est tenue). */
  get finished(): boolean {
    return !!this.clip && !this.clip.loop && this.t >= this.clip.duration;
  }

  /**
   * Fige le clip à l'instant t (captures, éditeur) : pas de fondu, pas d'événements ; le regard est
   * placé directement sur sa cible et les ressorts des oreilles sont au repos.
   */
  setClipTime(t: number): void {
    if (!this.clip) return;
    this.t = wrapTime(this.clip, t);
    this.lastT = this.t;
    this.fadeDur = 0;
    this.ears.reset();
    this.evaluate(0);
    this.look.snap();
    this.evaluate(0);
  }

  /** Progression du créneau de l'activité ∈ [0, 1], lue par `drive` (somnolence, assiette qui se vide…). */
  setProgress(p: number): void {
    this.progress = p < 0 ? 0 : p > 1 ? 1 : p;
  }

  /** Cible du regard (monde) ; null = regard droit devant. La position est copiée. */
  setLookTarget(p: THREE.Vector3 | V3 | null): void {
    if (!p) {
      this.hasLookTarget = false;
      return;
    }
    if (Array.isArray(p)) this.lookTarget.set(p[0], p[1], p[2]);
    else this.lookTarget.copy(p as THREE.Vector3);
    this.hasLookTarget = true;
  }

  /** Abonnement aux événements des clips. Renvoie la fonction de désabonnement. */
  onEvent(cb: AnimEventListener): () => void {
    this.listeners.push(cb);
    return () => {
      const i = this.listeners.indexOf(cb);
      if (i >= 0) this.listeners.splice(i, 1);
    };
  }

  /**
   * Demande à quitter proprement : `cb` est appelé au prochain instant `exitAt` atteint (ou à la fin
   * d'un clip non bouclé). Sans `exitAt`, on peut quitter tout de suite (appel à la prochaine image).
   */
  requestExit(cb: () => void): void {
    this.exitCb = cb;
    const c = this.clip;
    this.exitNow = !c || (c.exitAt.length === 0 && c.loop) || this.finished;
  }

  /** Prochain instant de sortie propre (s, dans le clip) ou null. */
  nextExit(): number | null {
    const c = this.clip;
    if (!c) return null;
    for (const x of c.exitAt) if (x >= this.t) return x;
    if (c.loop && c.exitAt.length > 0) return c.exitAt[0] as number;
    return c.loop ? null : c.duration;
  }

  /** Ajoute une surcouche (Hopper). */
  addOverlay(o: PoseOverlay): void {
    if (!this.overlays.includes(o)) this.overlays.push(o);
  }

  removeOverlay(o: PoseOverlay): void {
    const i = this.overlays.indexOf(o);
    if (i >= 0) this.overlays.splice(i, 1);
  }

  /** Queue qui frétille (aussi déclenché par l'événement « joie »). */
  wagTail(duration = 1.2): void {
    this.tail.start(duration);
  }

  /** Secousse des oreilles (rire, toucher ; aussi l'événement « oreilles »). */
  kickEars(amount = 5): void {
    this.ears.kick(amount);
  }

  // ───────────────────────────── Objets tenus ─────────────────────────────

  /** Attache un objet à une prise (hors clip, ex. le cartable dans la main). */
  holdProp(name: string, socket: SocketName, offset?: { pos?: V3; rot?: V3 }): void {
    const lib = this.libFor(name);
    if (!lib) return;
    lib.attach(name, this.rig.sockets[socket], offset);
    this.held.set(name, lib);
  }

  /** Rend un objet (il retourne à sa place dans la maison). */
  dropProp(name: string): void {
    const lib = this.held.get(name);
    if (!lib) return;
    lib.returnHome(name);
    this.held.delete(name);
  }

  /** Rend tous les objets tenus. */
  dropAllProps(): void {
    for (const [name, lib] of this.held) lib.returnHome(name);
    this.held.clear();
  }

  private libFor(name: string): PropLibrary | null {
    if (this.props && this.props.get(name)) return this.props;
    this.fallback ??= createFallbackProps();
    return this.fallback.get(name) ? this.fallback : null;
  }

  private swapProps(c: CompiledClip): void {
    const wanted = c.def.props ?? [];
    for (const [name, lib] of [...this.held]) {
      if (!wanted.some((p) => p.name === name)) {
        lib.returnHome(name);
        this.held.delete(name);
      }
    }
    for (const p of wanted) {
      const off: { pos?: V3; rot?: V3 } = {};
      if (p.pos) off.pos = p.pos;
      if (p.rot) off.rot = p.rot;
      this.holdProp(p.name, p.socket, off);
    }
  }

  // ───────────────────────────── Image ─────────────────────────────

  /** Avance le temps, émet les événements, puis calcule et applique la pose. Aucune allocation. */
  update(dt: number): void {
    const c = this.clip;
    const step = Math.max(0, dt) * this.speed;
    if (c) {
      const prev = this.t;
      let next = prev + step;
      if (c.loop) {
        if (next >= c.duration) {
          this.emitRange(c, this.lastT, c.duration);
          this.checkExit(c, this.lastT, c.duration);
          next = next % c.duration;
          this.lastT = -1e-6;
        }
      } else if (next > c.duration) {
        next = c.duration;
      }
      this.emitRange(c, this.lastT, next);
      this.checkExit(c, this.lastT, next);
      this.lastT = next;
      this.t = next;
    }
    if (this.exitCb && this.exitNow) {
      const cb = this.exitCb;
      this.exitCb = null;
      this.exitNow = false;
      cb();
    }
    this.evaluate(step);
  }

  private emitRange(c: CompiledClip, a: number, b: number): void {
    const et = c.eventTimes;
    for (let i = 0; i < et.length; i++) {
      const t = et[i] as number;
      if (t > a && t <= b) this.emit(c.eventNames[i] as string, c.name);
    }
  }

  private emit(name: string, clip: string): void {
    if (name === 'joie') {
      this.tail.start(1.2);
      this.ears.kick(3);
    } else if (name === 'oreilles') {
      this.ears.kick(5);
    }
    for (let i = 0; i < this.listeners.length; i++) (this.listeners[i] as AnimEventListener)(name, clip);
  }

  private checkExit(c: CompiledClip, a: number, b: number): void {
    if (!this.exitCb) return;
    const ex = c.exitAt;
    for (let i = 0; i < ex.length; i++) {
      const t = ex[i] as number;
      if (t > a && t <= b) {
        this.exitNow = true;
        return;
      }
    }
    if (!c.loop && b >= c.duration) this.exitNow = true;
  }

  /** Calcule et applique la pose de l'instant courant (dt sert aux couches vivantes). */
  private evaluate(dt: number): void {
    const c = this.clip;
    const pose = this.pose;
    if (c) sampleClip(c, this.t, this.sampled);
    else this.sampled.reset();

    // Fondu enchaîné depuis la pose gelée.
    if (this.fadeDur > 0) {
      this.fadeT += dt;
      const w = smoothstep(this.fadeT / this.fadeDur);
      blendPose(this.from, this.sampled, w, this.mixed);
      if (this.fadeT >= this.fadeDur) this.fadeDur = 0;
    } else {
      this.mixed.copy(this.sampled);
    }
    pose.copy(this.mixed);

    // Modulation libre du clip (progression du créneau…).
    const ctx = this.ctx;
    ctx.eyeOpenness = 1;
    if (c?.def.drive) {
      ctx.t = this.t;
      ctx.duration = c.duration;
      ctx.progress = this.progress;
      ctx.dt = dt;
      c.def.drive(ctx);
    }

    for (let i = 0; i < this.overlays.length; i++) (this.overlays[i] as PoseOverlay).writeOverlay(pose);

    // Couches vivantes.
    const L = c?.layers;
    const live = this.livingLayers;
    this.clock += dt;
    if (live && L) {
      this.breath.update(dt, L.breath, pose);
      this.sway.update(dt, L.sway, pose);
      this.tail.update(dt, pose);
      if (L.look) this.look.write(pose);
      if (L.ears > 0) this.ears.write(pose, L.ears);
    }

    applyPose(this.joints, this.rest, pose);

    // Visage.
    const eyes: EyeMode = pose.eyes ?? 'open';
    const mouth: MouthMode = pose.mouth ?? 'smile';
    this.rig.setEyes(eyes);
    this.rig.setMouth(mouth);
    const f = this.face;
    if (f) {
      const blinkOpen = this.blink.update(dt, live && !!L?.blink && EYES_OPEN[eyes]);
      f.setEyeOpenness(blinkOpen * ctx.eyeOpenness);
      f.setNoseSquash(this.nose.update(dt, live && !!L?.nose));
      if (mouth === 'chew') f.setChew(Math.sin(this.clock * Math.PI * 2 * 3.2));
    }

    // Mesures pour les ressorts et le regard (matrices à jour après la pose).
    if (live && L && (L.ears > 0 || L.look)) {
      this.rig.root.updateMatrixWorld(true);
      if (L.look) this.look.update(dt, this.hasLookTarget ? this.lookTarget : null, true, this.rig.joints.chest, this.rig.joints.head);
      if (L.ears > 0) this.ears.update(dt, this.rig.joints.head, this.earBases);
    }
  }

  /** Remet le personnage au repos et rend les objets. */
  reset(): void {
    this.dropAllProps();
    this.clip = null;
    this.fadeDur = 0;
    this.pose.reset();
    this.mixed.reset();
    this.ears.reset();
    applyPose(this.joints, this.rest, this.pose);
    this.rig.setEyes('open');
    this.rig.setMouth('smile');
  }

  dispose(): void {
    this.dropAllProps();
    this.fallback?.dispose();
    this.fallback = null;
    this.listeners.length = 0;
    this.overlays.length = 0;
  }
}
