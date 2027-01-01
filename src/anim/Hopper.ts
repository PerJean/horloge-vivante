import type * as THREE from 'three';
import type { Rig, V3 } from '../scene/contracts';
import type { Animator, PoseOverlay } from './Animator';
import type { PoseBuffer } from './compile';
import { clamp, smoothstep } from './easing';

/**
 * Hopper : déplace `rig.root` le long d'une polyligne par petits bonds (docs/conception.md §6).
 *  - bond de 0,42 s, hauteur 0,10 à 0,13, vitesse 1,0 u/s (le nombre de bonds est arrondi pour
 *    que toutes les foulées soient égales) ;
 *  - anticipation de 0,2 s (accroupi), écrasement au départ et à l'atterrissage, stabilisation 0,25 s ;
 *  - cap limité à 6 rad/s ; écart > 60° → bond tournant sur place ;
 *  - l'arc du bond est porté par `hips` (l'ombre reste au sol et rétrécit en l'air).
 *
 *   const hopper = new Hopper(rig, animator);       // s'inscrit comme surcouche de l'Animator
 *   animator.play(CLIPS.idle_stand);
 *   hopper.start([[1, 0, 0], [1, 0, -1]], { speed: 1, endRotY: 0, onArrive: () => … });
 *   // à chaque image : hopper.update(dt); animator.update(dt);
 */

export const HOP_DURATION = 0.42;
export const HOP_SPEED = 1.0;
const ANTICIPATION = 0.2;
const SETTLE = 0.25;
const TURN_RATE = 6;
const TURN_IN_PLACE = (60 * Math.PI) / 180;
/** Fraction du bond au sol au départ (poussée) et à l'arrivée (réception). */
const PUSH = 0.14;
const LAND = 0.86;
/** Hauteur des hanches au repos (le corps s'écrase autour d'elles, les pieds restent au sol). */
const HIPS_Y = 0.3;
/** Durée d'un grand saut (`leap`). */
const LEAP_DURATION = 0.72;

export interface HopOptions {
  /** Vitesse moyenne (u/s). Défaut 1,0 (dehors : 1,2). */
  speed?: number;
  /** Un seul grand saut de cette hauteur (u), pour passer par-dessus un rebord (baignoire). */
  leap?: number;
  /** Cap final (rad) : petits bonds tournants à l'arrivée si besoin. */
  endRotY?: number;
  /** Appelé à la fin de la stabilisation. */
  onArrive?: () => void;
}

type State = 'idle' | 'anticip' | 'hop' | 'settle';

function wrapPi(a: number): number {
  let x = (a + Math.PI) % (Math.PI * 2);
  if (x < 0) x += Math.PI * 2;
  return x - Math.PI;
}

/** Pseudo-hasard déterministe ∈ [0, 1) à partir d'un entier. */
function hash01(n: number): number {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

export class Hopper implements PoseOverlay {
  private readonly root: THREE.Object3D;
  private readonly shadow: THREE.Object3D | null;
  private state: State = 'idle';
  /** Polyligne : x, y, z par point ; longueurs cumulées. */
  private pts = new Float32Array(0);
  private cum = new Float32Array(0);
  private n = 0;
  private total = 0;
  private stride = 0.42;
  private s = 0;
  private s0 = 0;
  private s1 = 0;
  private phase = 0;
  private stateT = 0;
  private hopIndex = 0;
  private height = 0.11;
  private leap = 0;
  private dur = HOP_DURATION;
  private travelHop = false;
  private turnTarget = 0;
  private endRotY: number | null = null;
  private onArrive: (() => void) | null = null;
  // Sortie vers la surcouche.
  private comp = 0;
  private air = 0;
  private arc = 0;
  private moving = 0;

  constructor(rig: Rig, animator?: Animator) {
    this.root = rig.root;
    this.shadow = (rig as Rig & { shadow?: THREE.Object3D | null }).shadow ?? null;
    animator?.addOverlay(this);
  }

  get isMoving(): boolean {
    return this.state !== 'idle';
  }

  /** Distance restante sur le chemin (u). */
  get remaining(): number {
    return this.state === 'idle' ? 0 : Math.max(0, this.total - this.s);
  }

  /**
   * Part de la position actuelle de root et suit les points (le premier peut être la position
   * actuelle : il est alors ignoré). Les y des points sont interpolés (marchepied, perron).
   */
  start(points: readonly V3[], opts: HopOptions = {}): void {
    const r = this.root.position;
    const list: V3[] = [[r.x, r.y, r.z]];
    for (const p of points) {
      const last = list[list.length - 1] as V3;
      if (Math.hypot(p[0] - last[0], p[2] - last[2]) > 1e-3) list.push(p);
    }
    this.n = list.length;
    this.pts = new Float32Array(this.n * 3);
    this.cum = new Float32Array(this.n);
    let acc = 0;
    list.forEach((p, i) => {
      this.pts.set(p, i * 3);
      if (i > 0) {
        const q = list[i - 1] as V3;
        acc += Math.hypot(p[0] - q[0], p[2] - q[2]);
      }
      this.cum[i] = acc;
    });
    this.total = acc;
    const speed = opts.speed ?? HOP_SPEED;
    this.leap = opts.leap ?? 0;
    const hops = this.leap > 0 ? 1 : Math.max(1, Math.round(acc / (speed * HOP_DURATION)));
    this.stride = acc / hops;
    this.s = 0;
    this.hopIndex = 0;
    this.endRotY = opts.endRotY ?? null;
    this.onArrive = opts.onArrive ?? null;
    if (acc < 0.02 && (this.endRotY === null || Math.abs(wrapPi(this.endRotY - this.root.rotation.y)) < 0.05)) {
      this.state = 'settle';
      this.stateT = SETTLE;
      return;
    }
    this.state = 'anticip';
    this.stateT = 0;
  }

  /** Arrête net sur place (sans rappel). */
  stop(): void {
    this.state = 'idle';
    this.onArrive = null;
    this.comp = this.air = this.arc = this.moving = 0;
    this.shadow?.scale.setScalar(1);
  }

  /** Point du chemin à l'abscisse s (écrit dans root.position). */
  private placeAt(s: number): void {
    const c = this.cum;
    let i = 0;
    while (i < this.n - 2 && (c[i + 1] as number) < s) i++;
    const a = i * 3;
    const b = Math.min(i + 1, this.n - 1) * 3;
    const seg = (c[Math.min(i + 1, this.n - 1)] as number) - (c[i] as number);
    const w = seg > 0 ? clamp((s - (c[i] as number)) / seg, 0, 1) : 0;
    const p = this.pts;
    this.root.position.set(
      (p[a] as number) + ((p[b] as number) - (p[a] as number)) * w,
      (p[a + 1] as number) + ((p[b + 1] as number) - (p[a + 1] as number)) * w,
      (p[a + 2] as number) + ((p[b + 2] as number) - (p[a + 2] as number)) * w,
    );
  }

  /** Cap vers un point un peu plus loin sur le chemin (virages arrondis). */
  private headingAhead(s: number): number {
    const target = Math.min(this.total, s + 0.3);
    const c = this.cum;
    let i = 0;
    while (i < this.n - 2 && (c[i + 1] as number) < target) i++;
    const a = i * 3;
    const b = Math.min(i + 1, this.n - 1) * 3;
    const seg = (c[Math.min(i + 1, this.n - 1)] as number) - (c[i] as number);
    const w = seg > 0 ? clamp((target - (c[i] as number)) / seg, 0, 1) : 1;
    const p = this.pts;
    const tx = (p[a] as number) + ((p[b] as number) - (p[a] as number)) * w;
    const tz = (p[a + 2] as number) + ((p[b + 2] as number) - (p[a + 2] as number)) * w;
    const dx = tx - this.root.position.x;
    const dz = tz - this.root.position.z;
    if (dx * dx + dz * dz < 1e-6) return this.root.rotation.y;
    return Math.atan2(dx, dz);
  }

  private turnToward(target: number, dt: number): void {
    const r = this.root.rotation;
    const err = wrapPi(target - r.y);
    const max = TURN_RATE * dt;
    r.y = wrapPi(r.y + clamp(err, -max, max));
  }

  private beginHop(): void {
    this.phase = 0;
    this.hopIndex++;
    this.height = 0.1 + 0.03 * hash01(this.hopIndex);
    this.dur = HOP_DURATION;
    const r = this.root.rotation.y;
    if (this.total - this.s > 1e-4) {
      const want = this.headingAhead(this.s);
      if (Math.abs(wrapPi(want - r)) > TURN_IN_PLACE) {
        // Bond tournant sur place.
        this.travelHop = false;
        this.turnTarget = want;
        this.s0 = this.s1 = this.s;
        return;
      }
      this.travelHop = true;
      if (this.leap > 0) {
        this.height = this.leap;
        this.dur = LEAP_DURATION;
      }
      this.s0 = this.s;
      this.s1 = Math.min(this.total, this.s + this.stride);
      if (this.total - this.s1 < this.stride * 0.25) this.s1 = this.total;
      return;
    }
    // Arrivé : petits bonds tournants vers le cap final.
    this.travelHop = false;
    this.turnTarget = this.endRotY ?? r;
    this.s0 = this.s1 = this.s;
  }

  private arrivedAndAligned(): boolean {
    if (this.total - this.s > 1e-4) return false;
    if (this.endRotY === null) return true;
    return Math.abs(wrapPi(this.endRotY - this.root.rotation.y)) < TURN_IN_PLACE * 0.5;
  }

  /** Avance le déplacement (à appeler AVANT animator.update). Aucune allocation. */
  update(dtIn: number): void {
    if (this.state === 'idle') return;
    const dt = Math.min(Math.max(0, dtIn), 0.1);
    this.air = this.arc = 0;
    switch (this.state) {
      case 'anticip': {
        this.stateT += dt;
        this.comp = smoothstep(this.stateT / ANTICIPATION);
        this.moving = 0;
        const want = this.total > 1e-4 ? this.headingAhead(0) : (this.endRotY ?? this.root.rotation.y);
        this.turnToward(want, dt);
        if (this.stateT >= ANTICIPATION) {
          this.state = 'hop';
          this.beginHop();
        }
        break;
      }
      case 'hop': {
        this.phase += dt / this.dur;
        const ph = Math.min(1, this.phase);
        const u = clamp((ph - PUSH) / (LAND - PUSH), 0, 1);
        if (this.travelHop) {
          // Grand saut : il monte d'abord, avance ensuite, puis redescend presque à la verticale.
          this.s = this.s0 + (this.s1 - this.s0) * (this.leap > 0 ? smoothstep(u) : u);
          this.placeAt(this.s);
          this.turnToward(this.headingAhead(this.s), dt);
          this.moving = 1;
        } else {
          this.turnToward(this.turnTarget, dt);
          this.moving = 0;
        }
        if (ph < PUSH) this.comp = 1 - ph / PUSH;
        else if (ph > LAND) this.comp = (ph - LAND) / (1 - LAND);
        else this.comp = 0;
        this.air = ph > PUSH && ph < LAND ? Math.sin(Math.PI * u) : 0;
        this.arc = this.height * 4 * u * (1 - u) * (this.travelHop ? 1 : 0.7);
        if (this.phase >= 1) {
          if (this.arrivedAndAligned()) {
            if (this.endRotY !== null) this.root.rotation.y = this.endRotY;
            this.state = 'settle';
            this.stateT = 0;
          } else {
            this.beginHop();
          }
        }
        break;
      }
      case 'settle': {
        this.stateT += dt;
        const x = clamp(this.stateT / SETTLE, 0, 1);
        // Relâchement avec un petit rebond (léger étirement).
        this.comp = (1 - x) * (1 - x) - 0.25 * Math.sin(Math.PI * x) * (1 - x);
        this.moving = 0;
        if (this.stateT >= SETTLE) {
          this.state = 'idle';
          this.comp = 0;
          const cb = this.onArrive;
          this.onArrive = null;
          cb?.();
        }
        break;
      }
    }
    if (this.shadow) this.shadow.scale.setScalar(Math.max(0.25, 1 - 2.2 * this.arc));
  }

  /** Surcouche : écrasement, arc, jambes et bras (appelée par l'Animator). */
  writeOverlay(pose: PoseBuffer): void {
    if (this.state === 'idle') return;
    const c = this.comp;
    const a = this.air;
    // Écrasement autour des hanches, pieds au sol : py compense la hauteur perdue.
    const sy = 1 - 0.1 * c + 0.07 * a;
    const sxz = 1 + 0.06 * c - 0.03 * a;
    pose.mulS('hips', sxz, sy, sxz);
    pose.addP('hips', 0, -HIPS_Y * (1 - sy) + this.arc, 0);
    pose.addR('chest', 0.14 * c + 0.1 * this.moving * a, 0, 0);
    pose.addR('head', -0.05 * a + 0.04 * c, 0, 0);
    // Jambes : poussée vers l'arrière puis repli vers l'avant pour la réception.
    const legs = a > 0 ? 0.45 * Math.sin(Math.PI * 2 * clamp((this.phase - PUSH) / (LAND - PUSH), 0, 1)) : -0.15 * c;
    pose.addR('legL', legs, 0, 0);
    pose.addR('legR', legs, 0, 0);
    pose.addR('footL', 0.55 * a, 0, 0);
    pose.addR('footR', 0.55 * a, 0, 0);
    // Bras en arrière pendant le vol, un peu écartés.
    pose.addR('armL', 0.45 * a + 0.2 * c, 0, 0.25 * a);
    pose.addR('armR', 0.45 * a + 0.2 * c, 0, -0.25 * a);
    pose.addR('tail', 0.35 * a, 0, 0);
  }
}
