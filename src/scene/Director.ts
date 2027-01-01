import * as THREE from 'three';
import type { ClipDef } from '../anim/types';
import type { ActivityId, OutfitId, RoomId, Zone } from '../core/activities/types';
import { estimateMs, planTransition, shouldSnap, type Route, type Situation, type Step } from '../core/director/machine';
import { findPath, findPathToPos, estimateDuration, type PathResult } from '../core/nav/pathfind';
import { ANCHOR_DEFS, roomAt } from '../core/nav/layout';
import type { Animator } from '../anim/Animator';
import type { Hopper } from '../anim/Hopper';
import { CLIPS } from '../anim/clips';
import { conduire } from '../anim/clips/sortie';
import { placeAtAnchor } from '../anim/place';
import type { CritterRig } from '../characters/rig';
import type { CameraRig } from './CameraRig';
import type { Posture, Shot, V3 } from './contracts';
import type { Fx } from './fx/Fx';
import type { PropLibraryImpl } from './props/PropLibrary';
import { ALLEE, PORTIERE, SAUT, SIEGE } from './route/layout';
import type { RouteControls } from './route/Route';
import { idleFor, onPosture, stageOf, type CastId, type ExtraSpec, type FxSpec, type ProgramItem, type Stage, type Target } from './staging';
import type { StageRuntime } from './stages/types';

/**
 * LE METTEUR EN SCÈNE : exécute les transitions décidées par core/director/machine.ts.
 * On lui donne une CIBLE (staging.targetAt) ; il fait finir le geste, coucou, ranger, changer de
 * tenue, marcher (par la coulisse pour changer d'étage), partir sur le chemin, puis jouer le
 * programme de l'activité. Si la transition est trop longue pour le créneau, après un saut
 * d'horloge ou au démarrage, il place le lapin directement (« snap »).
 *
 * Aucune allocation par image en régime établi (les vecteurs de travail sont réutilisés).
 */

/** Ancre résolue (maison, jardin ou village), en coordonnées monde. */
export interface AnchorInfo {
  id: string;
  pos: V3;
  rotY: number;
  rotX: number;
  room: RoomId;
  posture: Posture;
  /** Point au sol d'où l'on monte sur l'assise (= pos pour une ancre debout). */
  standPos: V3;
  /** Objet du décor auquel s'attacher (siège de la balançoire). */
  parent?: string;
  /** Hauteur du saut pour monter et descendre (rebord de la baignoire). */
  leap?: number;
  /** Ancre du graphe de navigation de la maison (sinon : village, déplacement en ligne droite). */
  nav: boolean;
}

export interface DirectorWorld {
  scene: THREE.Scene;
  rig: CritterRig;
  animator: Animator;
  hopper: Hopper;
  camera: CameraRig;
  fx: Fx;
  props: PropLibraryImpl;
  parts: Readonly<Record<string, THREE.Object3D>>;
  anchor(id: string): AnchorInfo | null;
  shot(id: string): Shot | null;
  route(r: Route): readonly V3[];
  /** Commandes du village (portail, cloche, lumignon, porte de l'église) ; facultatif (tests). */
  village?: VillageControls;
  /** La voiture des sorties ; facultatif (tests). */
  sortie?: RouteControls;
  /** Fabrique un autre personnage (Maman, Papa, copains…) ; facultatif (tests). */
  makeExtra?(who: CastId): { rig: CritterRig; animator: Animator } | null;
}

export interface VillageControls {
  /** Portail de l'école : 0 fermé, 1 ouvert. */
  setGate(open: number): void;
  /** La cloche de l'église se balance pendant `seconds` secondes. */
  ringBell(seconds?: number): void;
  /** Flamme du lumignon que le lapin allume : 0 éteinte, 1 allumée. */
  setCandle(p: number): void;
  /** Porte de l'église : 0 fermée, 1 ouverte. */
  setChurchDoor(open: number): void;
}

/** Un autre personnage en scène : il joue son propre programme en boucle. */
interface ExtraActor {
  rig: CritterRig;
  animator: Animator;
  program: ProgramItem[];
  index: number;
  left: number;
  active: boolean;
}

export interface SetTargetOptions {
  /** Forcer le placement direct (démarrage, aperçu, configuration). */
  snap?: boolean;
  /** Faire coucou (le changement est annoncé). */
  announce?: boolean;
  /** Temps restant dans le créneau (ms). */
  remainingMs?: number;
  /** Saut d'horloge détecté. */
  jumped?: boolean;
  /** Durée passée en arrière-plan (ms). */
  hiddenMs?: number;
}

export interface DirectorState {
  activity: ActivityId | null;
  anchor: string | null;
  room: RoomId | null;
  zone: Zone | null;
  outfit: OutfitId;
  /** Bonnet et écharpe portés. */
  winter: boolean;
  moving: boolean;
  step: string | null;
  clip: string | null;
  shot: string | null;
  snaps: number;
  transitions: number;
}

/** Une étape en cours : update renvoie vrai quand elle est terminée. */
interface Runner {
  name: string;
  update(dt: number): boolean;
}

const SEATED: Posture[] = ['sit', 'stool', 'sitBed', 'lieBack'];
const BED = new Set(['ch.dodo', 'ch.lit_assis']);
const WALK_SPEED = 1.0;
const ROUTE_SPEED = 1.2;

export class Director {
  private readonly w: DirectorWorld;
  private target: Target | null = null;
  /** Situation atteinte (après la dernière entrée en activité). */
  private here: Situation | null = null;
  private hereAnchor: AnchorInfo | null = null;
  private posture: Posture = 'stand';
  private queue: Step[] = [];
  private runner: Runner | null = null;
  private stage: Stage | null = null;
  private program: ProgramItem[] = [];
  private progIndex = 0;
  private progLeft = 0;
  private fxTimers: number[] = [];
  private reacting = 0;
  /** Geste interrompu par un toucher, repris au même instant après le rire. */
  private readonly touched = { clip: null as ClipDef | null, time: 0 };
  private snaps = 0;
  private transitions = 0;
  private shotName: string | null = null;
  private progress = 0;
  private attachedTo: THREE.Object3D | null = null;
  private readonly extras = new Map<CastId, ExtraActor>();
  /** Contexte passé aux mises en scène (réutilisé : aucune allocation par image). */
  private readonly rt: StageRuntime;
  private readonly tmp = new THREE.Vector3();
  private readonly tmp2 = new THREE.Vector3();

  constructor(world: DirectorWorld) {
    this.w = world;
    this.rt = {
      t: 0,
      dt: 0,
      progress: 0,
      props: world.props,
      parts: world.parts,
      fx: world.fx,
      rig: world.rig,
      animator: world.animator,
      village: world.village ?? null,
      route: world.sortie ?? null,
      extra: (who) => {
        const e = this.extras.get(who);
        return e && e.active ? { rig: e.rig, animator: e.animator } : null;
      },
    };
    world.animator.onEvent((name) => {
      if (name === 'mousse') {
        world.rig.sockets.mouth.getWorldPosition(this.tmp);
        world.fx.emit('mousse', this.tmp, { count: 3, scale: 0.6 });
      } else if (name === 'joie') {
        world.animator.wagTail(1.0);
      }
    });
  }

  // ───────────────────────────── API ─────────────────────────────

  /** Nouvelle cible (appelée par l'app quand la clé de la cible change, ou pour forcer un placement). */
  setTarget(t: Target, opts: SetTargetOptions = {}): void {
    const same = this.target?.key === t.key;
    this.target = t;
    if (same && !opts.snap) {
      // Même activité, même ancre : rien à faire (la tenue suit à l'entrée suivante).
      return;
    }
    const to = this.situationOf(t);
    if (!this.here || opts.snap) {
      this.snapTo(t);
      return;
    }
    // Transition interrompue (une autre était en cours) : on repart de la position actuelle.
    const from: Situation = this.runner || this.queue.length ? this.situationNow() : this.here;
    const steps = planTransition(from, to, { announce: !!opts.announce });
    const est = estimateMs(steps, (a) => this.walkMs(a));
    const midRoute = (this.runner?.name ?? '').startsWith('travel') || this.runner?.name === 'drive';
    if (
      midRoute ||
      shouldSnap({
        remainingMs: opts.remainingMs ?? Number.POSITIVE_INFINITY,
        estimateMs: est,
        jumped: !!opts.jumped,
        hiddenMs: opts.hiddenMs ?? 0,
        force: false,
      })
    ) {
      this.snapTo(t, true);
      return;
    }
    this.transitions++;
    this.w.hopper.stop();
    this.runner = null;
    this.queue = steps;
  }

  /** Progression du créneau ∈ [0, 1] (somnolence de l'histoire, assiette qui se vide…). */
  setProgress(p: number): void {
    this.progress = p;
    this.w.animator.setProgress(p);
  }

  /** Le lapin a été touché : il rit (si rien d'autre n'est en cours). */
  react(): boolean {
    if (this.runner || this.queue.length || this.reacting > 0) return false;
    if (this.here?.activity === 'dormir' || this.here?.activity === 'sieste') {
      this.w.animator.kickEars(3);
      return true;
    }
    this.touched.clip = this.w.animator.currentClip;
    this.touched.time = this.w.animator.clipTime;
    this.w.animator.play(onPosture(CLIPS.laugh, this.posture), { fade: 0.2 });
    this.w.animator.kickEars(6);
    this.reacting = CLIPS.laugh.duration;
    return true;
  }

  /** Fait-il la sieste (pénombre dans la chambre, selon les rideaux) ? */
  get napping(): boolean {
    return !this.busy && this.here?.activity === 'sieste';
  }

  get busy(): boolean {
    return !!this.runner || this.queue.length > 0;
  }

  /** Pièce où se trouve le lapin (lumières) : celle de l'activité, ou celle traversée. */
  currentRoom(): RoomId | null {
    if (!this.busy) return this.hereAnchor?.room ?? null;
    const p = this.w.rig.root.getWorldPosition(this.tmp2);
    const r = roomAt([p.x, p.y, p.z]);
    return r;
  }

  state(): DirectorState {
    return {
      activity: this.here?.activity ?? null,
      anchor: this.here?.anchor ?? null,
      room: this.hereAnchor?.room ?? null,
      zone: this.here?.zone ?? null,
      outfit: this.w.rig.getOutfit(),
      winter: this.w.rig.getExtras().winter,
      moving: this.busy,
      step: this.runner?.name ?? (this.queue[0]?.kind ?? null),
      clip: this.w.animator.currentClip?.name ?? null,
      shot: this.shotName,
      snaps: this.snaps,
      transitions: this.transitions,
    };
  }

  /** À chaque image. */
  update(dt: number): void {
    const w = this.w;
    // Étapes de transition
    if (!this.runner && this.queue.length) this.runner = this.startStep(this.queue.shift() as Step);
    if (this.runner && this.runner.update(dt)) this.runner = null;
    if (!this.runner && this.queue.length) this.runner = this.startStep(this.queue.shift() as Step);

    // Programme de l'activité (seulement quand on y est)
    if (!this.busy && this.program.length) {
      if (this.reacting > 0) {
        this.reacting -= dt;
        if (this.reacting <= 0) this.resumeAfterLaugh();
      } else {
        this.progLeft -= dt;
        const item = this.program[this.progIndex] as ProgramItem;
        const done = item.secs !== undefined ? this.progLeft <= 0 : w.animator.finished;
        if (done) this.playItem((this.progIndex + 1) % this.program.length, 0.35);
      }
      this.updateFx(dt);
      if (this.stage?.update) {
        this.rt.t += dt;
        this.rt.dt = dt;
        this.rt.progress = this.progress;
        this.stage.update(this.rt);
      }
    }

    w.hopper.update(dt);
    w.animator.update(dt);
    for (const e of this.extras.values()) {
      if (!e.active) continue;
      e.left -= dt;
      const item = e.program[e.index] as ProgramItem | undefined;
      if (item && (item.secs !== undefined ? e.left <= 0 : e.animator.finished)) this.playExtra(e, (e.index + 1) % e.program.length, 0.35);
      e.animator.update(dt);
    }
  }

  /** Autres personnages présents (tests, diagnostic). */
  cast(): CastId[] {
    return [...this.extras.entries()].filter(([, e]) => e.active).map(([k]) => k);
  }

  // ───────────────────────────── Placement direct ─────────────────────────────

  private snapTo(t: Target, puff = false): void {
    const w = this.w;
    this.snaps++;
    this.queue = [];
    this.runner = null;
    w.hopper.stop();
    w.animator.dropAllProps();
    this.stage?.exit?.(this.rt);
    this.stage = null;
    w.props.returnAll();
    this.hideExtras();
    const a = this.anchorOrHome(t.anchor);
    w.rig.root.scale.setScalar(1);
    w.rig.setOutfit(t.outfit, { backpack: t.backpack, winter: t.winter });
    this.enter(t, a, true);
    if (puff) {
      w.rig.root.getWorldPosition(this.tmp);
      this.tmp.y += 0.6;
      w.fx.emit('pouf', this.tmp);
    }
  }

  /** Arrivée sur l'ancre : posture exacte, programme, objets, caméra. */
  private enter(t: Target, a: AnchorInfo, snapCamera: boolean): void {
    const w = this.w;
    this.detach();
    // La voiture d'abord : l'ancre du volant s'y attache.
    w.sortie?.place(t.sortie ? 'route' : 'maison');
    w.sortie?.setDestination(t.sortie);
    placeAtAnchor(w.rig, { pos: a.pos, rotY: a.rotY, rotX: a.rotX });
    if (a.parent) this.attachTo(w.parts[a.parent] ?? null);
    this.posture = a.posture;
    this.here = this.situationOf(t);
    this.hereAnchor = a;
    // Tenue (le cartable peut changer sur place, à l'école)
    const ex = w.rig.getExtras();
    if (w.rig.getOutfit() !== t.outfit || ex.backpack !== t.backpack || ex.winter !== t.winter) {
      w.rig.setOutfit(t.outfit, { backpack: t.backpack, winter: t.winter });
    }
    this.syncCartable();
    // Objets posés
    this.stage = stageOf(t, a.posture);
    for (const n of this.stage.table ?? []) {
      const o = w.props.get(n);
      if (o) o.visible = true;
    }
    // Autres personnages
    this.showExtras(this.stage.extras ?? [], t.winter);
    // Programme
    this.program = this.stage.program;
    this.fxTimers = (this.stage.fx ?? []).map((f, i) => f.every * (0.3 + 0.2 * i));
    this.playItem(0, snapCamera ? 0 : 0.4);
    this.rt.t = 0;
    this.rt.dt = 0;
    this.rt.progress = this.progress;
    this.stage.enter?.(this.rt);
    // Caméra
    const shot = w.shot(t.shot);
    this.shotName = shot ? t.shot : null;
    if (shot) {
      if (snapCamera) w.camera.snapTo(shot);
      else w.camera.goTo(shot);
    }
    w.camera.breath = t.activity === 'dormir' || t.activity === 'sieste' ? 0.5 : 1;
    // Portail ouvert seulement à l'arrivée et à la sortie de l'école ; porte de l'église refermée.
    w.village?.setGate(t.zone === 'ecole' && (t.phase === 'arrivee' || t.phase === 'sortie') ? 1 : 0);
    w.village?.setChurchDoor(0);
  }

  /**
   * Après le rire, le geste reprend où il en était : relancé du début, il ferait sauter les objets tenus
   * (brosse, bol, livre).
   */
  private resumeAfterLaugh(): void {
    const { clip, time } = this.touched;
    if (clip) this.w.animator.play(clip, { time, fade: 0.3 });
    else this.playItem(this.progIndex, 0.3);
    this.touched.clip = null;
  }

  private playItem(i: number, fade: number): void {
    const item = this.program[i];
    if (!item) return;
    this.progIndex = i;
    this.progLeft = item.secs ?? item.clip.duration;
    this.w.animator.play(item.clip, { fade });
  }

  private updateFx(dt: number): void {
    const specs = this.stage?.fx;
    if (!specs) return;
    for (let i = 0; i < specs.length; i++) {
      const f = specs[i] as FxSpec;
      this.fxTimers[i] = (this.fxTimers[i] ?? 0) - dt;
      if ((this.fxTimers[i] as number) > 0) continue;
      this.fxTimers[i] = f.every;
      if (!this.fxPos(f, this.tmp)) continue;
      this.w.fx.emit(f.kind, this.tmp, { count: f.count, scale: f.scale });
    }
  }

  private fxPos(f: FxSpec, out: THREE.Vector3): boolean {
    const w = this.w;
    if (f.at === 'tete') {
      w.rig.joints.head.getWorldPosition(out);
      out.y += 0.35;
      out.x += 0.15;
      return true;
    }
    if (f.at === 'bouche') {
      w.rig.sockets.mouth.getWorldPosition(out);
      return true;
    }
    if ('pos' in f.at) {
      out.set(f.at.pos[0], f.at.pos[1], f.at.pos[2]);
      return true;
    }
    const o = w.props.get(f.at.prop);
    if (!o || !o.visible) return false;
    o.getWorldPosition(out);
    out.y += 0.12;
    return true;
  }

  // ───────────────────────────── Autres personnages ─────────────────────────────

  /** `winter` : les copains et la maîtresse mettent aussi leur bonnet dans la cour. */
  private showExtras(specs: readonly ExtraSpec[], winter: boolean): void {
    const w = this.w;
    const wanted = new Set(specs.map((x) => x.who));
    for (const [who, e] of this.extras) if (!wanted.has(who)) this.hideExtra(e);
    for (const x of specs) {
      let e = this.extras.get(x.who);
      if (!e) {
        const made = w.makeExtra?.(x.who);
        if (!made) continue;
        e = { ...made, program: [], index: 0, left: 0, active: false };
        this.extras.set(x.who, e);
      }
      e.rig.setOutfit(x.outfit ?? 'jour', { winter });
      placeAtAnchor(e.rig, { pos: x.pos, rotY: x.rotY, rotX: x.rotX });
      if (!e.rig.root.parent) w.scene.add(e.rig.root);
      e.rig.root.visible = true;
      e.program = x.program.length ? x.program : [{ clip: idleFor('stand'), secs: 10 }];
      e.active = true;
      this.playExtra(e, 0, 0);
    }
  }

  private playExtra(e: ExtraActor, i: number, fade: number): void {
    const item = e.program[i];
    if (!item) return;
    e.index = i;
    e.left = item.secs ?? item.clip.duration;
    e.animator.play(item.clip, { fade });
  }

  private hideExtra(e: ExtraActor): void {
    e.active = false;
    e.animator.dropAllProps();
    e.rig.root.visible = false;
  }

  private hideExtras(): void {
    for (const e of this.extras.values()) this.hideExtra(e);
  }

  // ───────────────────────────── Étapes ─────────────────────────────

  private startStep(s: Step): Runner {
    switch (s.kind) {
      case 'finish':
        return this.stepFinish();
      case 'wave':
        return this.stepWave();
      case 'stowProps':
        return this.stepStow();
      case 'outfit':
        return this.stepOutfit(s.outfit, s.backpack, s.winter, s.puff);
      case 'walk':
        return this.stepMove(s.toAnchor, 'walk');
      case 'hop':
        return this.stepMove(s.toAnchor, 'hop');
      case 'travel':
        return this.stepTravel(s.route, s.direction);
      case 'drive':
        return this.stepDrive(s.direction);
      case 'enter':
        return this.stepEnter();
    }
  }

  private stepFinish(): Runner {
    const anim = this.w.animator;
    let done = false;
    let t = 0;
    const clip = anim.currentClip;
    if (!clip || this.reacting > 0) done = true;
    else if (clip.loop) anim.requestExit(() => (done = true));
    this.reacting = 0;
    this.program = [];
    return {
      name: 'finish',
      update: (dt) => {
        t += dt;
        return done || anim.finished || t > 2;
      },
    };
  }

  private stepWave(): Runner {
    const w = this.w;
    w.animator.play(onPosture(CLIPS.wave, this.posture), { fade: 0.2 });
    // Couché, la pose redresse déjà la tête vers nous : la tourner encore la plongerait sous la couette.
    if (this.posture !== 'lieBack') w.animator.setLookTarget(w.camera.camera.position);
    let t = 0;
    return {
      name: 'wave',
      update: (dt) => {
        t += dt;
        if (t >= CLIPS.wave.duration + 0.1) {
          w.animator.setLookTarget(null);
          // Couché et sur le point de se lever : il garde les yeux ouverts (le repos couché, c'est dormir).
          const seLeve = this.posture === 'lieBack' && !BED.has(this.target?.anchor ?? '');
          if (!seLeve) w.animator.play(idleFor(this.posture), { fade: 0.3 });
          return true;
        }
        return false;
      },
    };
  }

  private stepStow(): Runner {
    const w = this.w;
    w.animator.dropAllProps();
    for (const n of this.stage?.table ?? []) w.props.returnHome(n);
    this.stage?.exit?.(this.rt);
    this.hideExtras();
    this.stage = null;
    let t = 0;
    return { name: 'stowProps', update: (dt) => (t += dt) > 0.3 };
  }

  private stepOutfit(outfit: OutfitId, backpack: boolean, winter: boolean, puff: boolean): Runner {
    const w = this.w;
    let t = 0;
    let swapped = false;
    if (puff) {
      w.rig.root.getWorldPosition(this.tmp);
      this.tmp.y += 0.6;
      w.fx.emit('pouf', this.tmp);
    }
    const swapAt = puff ? 0.15 : 0.05;
    return {
      name: 'outfit',
      update: (dt) => {
        t += dt;
        if (!swapped && t >= swapAt) {
          swapped = true;
          w.rig.setOutfit(outfit, { backpack, winter });
          this.syncCartable();
        }
        return t >= (puff ? 0.7 : 0.4);
      },
    };
  }

  /**
   * Marcher jusqu'à une ancre : descendre de l'assise, suivre le graphe (coulisse pour changer
   * d'étage), monter sur l'assise. `hop` = trajet en ligne droite (école, église).
   */
  private stepMove(anchorId: string, mode: 'walk' | 'hop'): Runner {
    const w = this.w;
    const a = this.anchorOrHome(anchorId);
    const fromAnchor = this.hereAnchor;
    const moves: Move[] = [];

    // Du lit au lit (s'asseoir pour l'histoire ↔ se coucher) : un simple glissement.
    if (fromAnchor && BED.has(fromAnchor.id) && BED.has(a.id) && !this.busyAway()) {
      moves.push({ kind: 'tween', pos: a.pos, rotY: a.rotY, rotX: a.rotX, dur: 1.4 });
      return this.runMoves('walk', moves, a);
    }

    // 1. Descendre (assise → sol)
    const start = this.rootPos();
    if (SEATED.includes(this.posture) && fromAnchor) {
      if (fromAnchor.posture === 'lieBack') {
        const sitUp = this.w.anchor('ch.lit_assis');
        if (sitUp) moves.push({ kind: 'tween', pos: sitUp.pos, rotY: sitUp.rotY, rotX: 0, dur: 1.0 });
      } else {
        moves.push({ kind: 'tween', pos: start, rotY: fromAnchor.rotY, rotX: 0, dur: 0.15 });
      }
      moves.push({ kind: 'hops', pts: [fromAnchor.standPos], speed: WALK_SPEED, leap: fromAnchor.leap });
    }
    const from: V3 = SEATED.includes(this.posture) && fromAnchor ? fromAnchor.standPos : start;

    // 2. Le trajet
    if (mode === 'walk' && a.nav && ANCHOR_DEFS[a.id as keyof typeof ANCHOR_DEFS]) {
      this.pushPath(moves, findPath(from, a.id));
    } else if (mode === 'walk' && a.nav) {
      this.pushPath(moves, findPathToPos(from, a.standPos));
    } else {
      moves.push({ kind: 'hops', pts: [a.standPos], speed: WALK_SPEED });
    }

    // 3. Monter sur l'assise et se tourner
    if (SEATED.includes(a.posture)) {
      if (a.posture === 'lieBack') {
        const sitUp = this.w.anchor('ch.lit_assis');
        if (sitUp) moves.push({ kind: 'hops', pts: [sitUp.pos], speed: WALK_SPEED, endRotY: sitUp.rotY });
        moves.push({ kind: 'tween', pos: a.pos, rotY: a.rotY, rotX: a.rotX, dur: 1.2 });
      } else {
        moves.push({ kind: 'hops', pts: [a.pos], speed: WALK_SPEED, endRotY: a.rotY, leap: a.leap });
      }
    } else {
      moves.push({ kind: 'hops', pts: [a.pos], speed: WALK_SPEED, endRotY: a.rotY });
    }

    // Caméra : on suit le lapin s'il change de pièce, ou de coin du jardin (les plans y sont serrés)
    if (!fromAnchor || fromAnchor.room !== a.room || a.room === 'jardin') w.camera.follow(w.rig.root);
    return this.runMoves(mode, moves, a);
  }

  private stepTravel(route: Route, dir: 'aller' | 'retour'): Runner {
    const w = this.w;
    const pts = [...w.route(route)];
    if (dir === 'retour') pts.reverse();
    // On ouvre le portail de l'école ou la porte de l'église pour passer.
    if (route === 'ecole') w.village?.setGate(1);
    else if (route === 'eglise') w.village?.setChurchDoor(1);
    else if (dir === 'aller') w.sortie?.setDestination(this.target?.sortie ?? null);
    w.camera.follow(w.rig.root);
    return this.runMoves(`travel:${route}`, [{ kind: 'hops', pts, speed: ROUTE_SPEED }], null);
  }

  /**
   * La voiture, devant la maison. Aller : il saute au volant et la voiture s'éloigne vers nous ; l'image
   * suivante, elle est sur la route. Retour : l'inverse. La caméra change de plan d'un coup, comme au cinéma.
   */
  private stepDrive(sens: 'aller' | 'retour'): Runner {
    const w = this.w;
    const route = w.sortie;
    const volant = this.w.anchor('rte.volant');
    const voiture = w.parts.voiture;
    if (!route || !volant || !voiture) return { name: 'drive', update: () => true };
    const DUREE = 4.2;
    const shot = w.shot('ROUTE_MAISON');
    const assis = (): void => {
      w.hopper.stop();
      this.detach();
      placeAtAnchor(w.rig, { pos: [ALLEE.x + SIEGE[0], SIEGE[1], voiture.getWorldPosition(this.tmp).z + SIEGE[2]], rotY: 0 });
      this.attachTo(voiture);
      w.animator.play(conduire, { fade: 0.2 });
      this.posture = 'sit';
    };
    let saut: MoveRun | null = null;
    let u = 0;
    if (sens === 'aller') {
      if (shot) w.camera.goTo(shot);
      this.detach();
      saut = this.startMove({ kind: 'hops', pts: [[ALLEE.x + SIEGE[0], SIEGE[1], ALLEE.place + SIEGE[2]]], speed: WALK_SPEED, endRotY: 0, leap: SAUT });
    } else {
      route.drive('retour', 0);
      assis();
      if (shot) w.camera.snapTo(shot);
    }
    return {
      name: 'drive',
      update: (dt) => {
        if (saut) {
          if (!saut.update(dt)) return false;
          saut = null;
          if (sens === 'retour') return true;
          assis();
          return false;
        }
        u = Math.min(1, u + dt / DUREE);
        // Départ en douceur, et à l'arrivée un freinage en douceur.
        route.drive(sens, sens === 'aller' ? u * u : 1 - (1 - u) * (1 - u));
        if (u < 1) return false;
        if (sens === 'aller') {
          route.place('route');
          route.setSpeed(2.2, true);
          const t = this.target;
          const suite = t ? w.shot(t.shot) : null;
          if (suite) w.camera.snapTo(suite);
          this.hereAnchor = volant;
          this.posture = 'sit';
          if (this.here) this.here = { ...this.here, anchor: volant.id, zone: 'sortie' };
          return true;
        }
        this.detach();
        w.animator.play(CLIPS.idle_stand, { fade: 0.25 });
        this.posture = 'stand';
        this.hereAnchor = null;
        saut = this.startMove({ kind: 'hops', pts: [PORTIERE], speed: WALK_SPEED, leap: SAUT });
        return false;
      },
    };
  }

  private stepEnter(): Runner {
    const t = this.target;
    if (t) {
      const a = this.anchorOrHome(t.anchor);
      this.enter(t, a, false);
      // S'habiller / se mettre en pyjama : « pouf » à l'arrivée devant l'armoire.
      if (t.activity === 'habiller' || t.activity === 'pyjama') {
        this.w.rig.root.getWorldPosition(this.tmp);
        this.tmp.y += 0.6;
        this.w.fx.emit('pouf', this.tmp);
      }
    }
    let d = 0;
    return { name: 'enter', update: (dt) => (d += dt) > 0.2 };
  }

  // ───────────────────────────── Déplacements ─────────────────────────────

  /** Découpe un chemin du graphe en bonds, avec un passage par la coulisse pour changer d'étage. */
  private pushPath(moves: Move[], p: PathResult): void {
    let pts: V3[] = [];
    for (const s of p.segments) {
      if (s.type === 'coulisse') {
        if (pts.length) moves.push({ kind: 'hops', pts, speed: WALK_SPEED });
        pts = [];
        moves.push({ kind: 'coulisse', from: s.from, to: s.to });
      } else {
        pts.push(s.to);
      }
    }
    if (pts.length) moves.push({ kind: 'hops', pts, speed: WALK_SPEED });
  }

  private runMoves(name: string, moves: Move[], arrive: AnchorInfo | null): Runner {
    const w = this.w;
    this.detach();
    this.program = [];
    // Debout pour sauter (sauf glissement dans le lit : le clip suit l'inclinaison).
    const first = moves[0];
    if (!(first?.kind === 'tween' && first.rotX !== 0)) w.animator.play(CLIPS.idle_stand, { fade: 0.25 });
    this.posture = 'stand';
    let i = -1;
    let cur: MoveRun | null = null;
    const next = (): boolean => {
      i++;
      const m = moves[i];
      if (!m) return false;
      cur = this.startMove(m);
      return true;
    };
    next();
    return {
      name,
      update: (dt) => {
        while (cur) {
          if (!cur.update(dt)) return false;
          dt = 0;
          if (!next()) cur = null;
        }
        if (arrive) {
          this.hereAnchor = arrive;
          this.posture = arrive.posture;
          if (this.here) this.here = { ...this.here, anchor: arrive.id, zone: zoneOfRoom(arrive.room) };
        }
        return true;
      },
    };
  }

  private startMove(m: Move): MoveRun {
    const w = this.w;
    const root = w.rig.root;
    if (m.kind === 'hops') {
      let arrived = false;
      w.hopper.start(
        m.pts.map((p) => [p[0], p[1], p[2]] as V3),
        { speed: m.speed, endRotY: m.endRotY, leap: m.leap, onArrive: () => (arrived = true) },
      );
      return { update: () => arrived || !w.hopper.isMoving };
    }
    if (m.kind === 'tween') {
      const p0 = root.position.clone();
      const rx0 = root.rotation.x;
      const ry0 = root.rotation.y;
      let t = 0;
      if (m.rotX !== 0) w.animator.play(m.rotX < -0.5 ? CLIPS.sleep : idleFor('sitBed'), { fade: m.dur * 0.8 });
      return {
        update: (dt) => {
          t = Math.min(1, t + dt / m.dur);
          const e = t * t * (3 - 2 * t);
          root.position.set(
            p0.x + (m.pos[0] - p0.x) * e,
            p0.y + (m.pos[1] - p0.y) * e,
            p0.z + (m.pos[2] - p0.z) * e,
          );
          root.rotation.order = 'YXZ';
          root.rotation.x = rx0 + (m.rotX - rx0) * e;
          root.rotation.y = ry0 + (m.rotY - ry0) * e;
          return t >= 1;
        },
      };
    }
    // Coulisse : on rentre dans le mur du fond, on ressort à l'autre étage.
    let t = 0;
    let moved = false;
    w.hopper.start([[m.from[0], m.from[1], m.from[2]]], { speed: WALK_SPEED, endRotY: Math.PI });
    return {
      update: (dt) => {
        if (w.hopper.isMoving && t === 0) return false;
        t += dt;
        if (t < 0.35) root.scale.setScalar(Math.max(0.01, 1 - t / 0.35));
        else if (!moved) {
          moved = true;
          root.scale.setScalar(0.01);
          root.position.set(m.to[0], m.to[1], m.to[2]);
          root.rotation.set(0, 0, 0);
        } else if (t > 0.9) {
          root.scale.setScalar(Math.min(1, (t - 0.9) / 0.35));
        }
        if (t >= 1.25) {
          root.scale.setScalar(1);
          return true;
        }
        return false;
      },
    };
  }

  // ───────────────────────────── Outils ─────────────────────────────

  private walkMs(anchorId: string): number {
    const a = this.w.anchor(anchorId);
    if (!a) return 8000;
    try {
      const from = this.hereAnchor?.standPos ?? this.rootPos();
      if (a.nav && ANCHOR_DEFS[a.id as keyof typeof ANCHOR_DEFS]) return (estimateDuration(findPath(from, a.id)) + 1.5) * 1000;
      return (dist(from, a.pos) / WALK_SPEED + 1.5) * 1000;
    } catch {
      return 8000;
    }
  }

  private situationOf(t: Target): Situation {
    return { activity: t.activity, anchor: t.anchor, zone: t.zone, outfit: t.outfit, backpack: t.backpack, winter: t.winter, cold: t.cold };
  }

  /** Situation actuelle pendant une transition interrompue (d'après la position). */
  private situationNow(): Situation {
    const base = this.here as Situation;
    const p = this.rootPos();
    const room = roomAt(p);
    const zone: Zone = room === null ? (p[2] < -25 ? 'sortie' : p[0] < -18 ? 'ecole' : p[0] > 20 ? 'eglise' : 'jardin') : room === 'jardin' ? 'jardin' : 'maison';
    const ex = this.w.rig.getExtras();
    return { ...base, anchor: '?', zone, outfit: this.w.rig.getOutfit(), backpack: !!ex.backpack, winter: !!ex.winter };
  }

  private busyAway(): boolean {
    return this.here !== null && this.here.zone !== 'maison';
  }

  private rootPos(): V3 {
    const p = this.w.rig.root.getWorldPosition(this.tmp2);
    return [p.x, p.y, p.z];
  }

  private anchorOrHome(id: string): AnchorInfo {
    const a = this.w.anchor(id) ?? this.w.anchor('sal.tapis');
    if (!a) throw new Error(`ancre inconnue : ${id}`);
    return a;
  }

  /** Le cartable de la patère n'est visible que s'il est à la maison. */
  private syncCartable(): void {
    const c = this.w.props.get('cartable');
    if (!c) return;
    const worn = !!this.w.rig.getExtras().backpack;
    const away = this.target?.zone === 'ecole';
    c.visible = !worn && !away;
  }

  private attachTo(parent: THREE.Object3D | null): void {
    if (!parent) return;
    parent.attach(this.w.rig.root);
    this.attachedTo = parent;
  }

  private detach(): void {
    if (!this.attachedTo) return;
    this.w.scene.attach(this.w.rig.root);
    this.attachedTo = null;
  }
}

type Move =
  | { kind: 'hops'; pts: V3[]; speed: number; endRotY?: number; leap?: number }
  | { kind: 'tween'; pos: V3; rotY: number; rotX: number; dur: number }
  | { kind: 'coulisse'; from: V3; to: V3 };

interface MoveRun {
  update(dt: number): boolean;
}

function dist(a: V3, b: V3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function zoneOfRoom(r: RoomId): Zone {
  if (r === 'jardin') return 'jardin';
  if (r.startsWith('ecole')) return 'ecole';
  if (r === 'eglise') return 'eglise';
  if (r === 'route') return 'sortie';
  return 'maison';
}
