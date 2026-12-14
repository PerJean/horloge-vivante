import * as THREE from 'three';
import type { JointName } from '../scene/contracts';
import { clamp } from './easing';
import type { PoseBuffer } from './compile';

/**
 * Couches vivantes ajoutées par-dessus le clip (docs/conception.md §6) :
 * respiration, clignement, ressort des oreilles, regard, balancement, nez, queue.
 * Chaque couche garde son état dans des nombres (aucune allocation par image).
 */

const TAU = Math.PI * 2;

/** Respiration : 3,2 s éveillé, 4,2 s endormi (plus ample). */
export class Breath {
  private phase = 0;
  update(dt: number, mode: 'awake' | 'sleep' | false, pose: PoseBuffer): void {
    if (!mode) return;
    const T = mode === 'sleep' ? 4.2 : 3.2;
    const amp = mode === 'sleep' ? 1.5 : 1;
    this.phase = (this.phase + dt / T) % 1;
    const v = Math.sin(TAU * this.phase) * amp;
    pose.mulS('body', 1 + 0.012 * v, 1 + 0.02 * v, 1 + 0.014 * v);
    pose.addP('chest', 0, 0.006 * v, 0);
    pose.addR('head', -0.012 * v, 0, 0);
  }
  reset(): void {
    this.phase = 0;
  }
}

/** Clignement : toutes les 2,5 à 6 s, 120 ms, double clignement dans 15 % des cas. */
export class Blink {
  private next = 2;
  private t = -1;
  private pendingDouble = false;
  constructor(private readonly rnd: () => number) {
    this.next = 1 + rnd() * 3;
  }
  /** Renvoie l'ouverture des paupières (1 = ouvert). */
  update(dt: number, enabled: boolean): number {
    if (!enabled) {
      this.t = -1;
      return 1;
    }
    if (this.t >= 0) {
      this.t += dt;
      const D = 0.12;
      if (this.t >= D) {
        this.t = -1;
        if (this.pendingDouble) {
          this.pendingDouble = false;
          this.next = 0.14;
        } else {
          this.next = 2.5 + this.rnd() * 3.5;
        }
        return 1;
      }
      const x = this.t / D;
      // Fermeture rapide (40 %), réouverture plus douce.
      return x < 0.4 ? 1 - x / 0.4 : (x - 0.4) / 0.6;
    }
    this.next -= dt;
    if (this.next <= 0) {
      this.t = 0;
      this.pendingDouble = this.rnd() < 0.15;
    }
    return 1;
  }
  reset(): void {
    this.t = -1;
    this.next = 1 + this.rnd() * 3;
  }
}

/** Balancement léger (±1°) pour éviter l'effet statue. */
export class Sway {
  private t = 0;
  update(dt: number, enabled: boolean, pose: PoseBuffer): void {
    this.t += dt;
    if (!enabled) return;
    pose.addR('chest', 0, 0, 0.017 * Math.sin(TAU * 0.2 * this.t));
    pose.addR('head', 0, 0.012 * Math.sin(TAU * 0.11 * this.t + 1), 0.01 * Math.sin(TAU * 0.13 * this.t + 2));
  }
}

/** Frémissement du nez : toutes les 4 à 8 s, 0,5 s à 10 Hz. Renvoie l'écrasement (1 = repos). */
export class NoseTwitch {
  private next = 3;
  private t = -1;
  constructor(private readonly rnd: () => number) {}
  update(dt: number, enabled: boolean): number {
    if (!enabled) return 1;
    if (this.t >= 0) {
      this.t += dt;
      if (this.t > 0.5) {
        this.t = -1;
        this.next = 4 + this.rnd() * 4;
        return 1;
      }
      return 1 - 0.2 * (0.5 + 0.5 * Math.sin(TAU * 10 * this.t - Math.PI / 2));
    }
    this.next -= dt;
    if (this.next <= 0) this.t = 0;
    return 1;
  }
}

/** Queue qui frétille (événement de joie). */
export class TailWag {
  private t = 0;
  private dur = 0;
  start(duration = 1.2): void {
    this.t = duration;
    this.dur = duration;
  }
  update(dt: number, pose: PoseBuffer): void {
    if (this.t <= 0) return;
    this.t = Math.max(0, this.t - dt);
    const k = this.t / this.dur;
    const ph = (this.dur - this.t) * 6;
    pose.addR('tail', 0.15 * Math.sin(TAU * ph * 0.5) * k, 0.5 * Math.sin(TAU * ph) * k, 0);
  }
}

/** Ressort amorti à 2 axes (rx, rz). */
class Spring2 {
  x0 = 0;
  x1 = 0;
  v0 = 0;
  v1 = 0;
  step(dt: number, t0: number, t1: number, k: number, c: number): void {
    const a0 = k * (t0 - this.x0) - c * this.v0;
    const a1 = k * (t1 - this.x1) - c * this.v1;
    this.v0 += a0 * dt;
    this.v1 += a1 * dt;
    this.x0 += this.v0 * dt;
    this.x1 += this.v1 * dt;
  }
  reset(): void {
    this.x0 = this.x1 = this.v0 = this.v1 = 0;
  }
}

const tmpP = new THREE.Vector3();
const tmpS = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const tmpA = new THREE.Vector3();

/**
 * Ressort des oreilles : chaque oreille suit l'accélération de sa base (tête et hanches comprises),
 * exprimée dans le repère de la tête. k = 90, c = 9 ; la pointe a son propre ressort plus vif
 * (amplitude ×1,5 au total : effet de fouet). Petit frémissement d'une oreille toutes les 8 à 20 s.
 */
export class EarSprings {
  private readonly base = [new Spring2(), new Spring2()];
  private readonly tip = [new Spring2(), new Spring2()];
  private readonly prevPos = [new THREE.Vector3(), new THREE.Vector3()];
  private readonly prevVel = [new THREE.Vector3(), new THREE.Vector3()];
  private readonly acc = [new THREE.Vector3(), new THREE.Vector3()];
  private primed = false;
  private twitchNext = 6;
  private twitchT = -1;
  private twitchSide = 0;
  constructor(private readonly rnd: () => number) {}

  /** Ajoute les décalages courants des ressorts à la pose. */
  write(pose: PoseBuffer, gain: number): void {
    const names: [JointName, JointName][] = EAR_JOINTS;
    for (let i = 0; i < 2; i++) {
      const b = this.base[i] as Spring2;
      const t = this.tip[i] as Spring2;
      const [j1, j2] = names[i] as [JointName, JointName];
      pose.addR(j1, b.x0 * gain, 0, b.x1 * gain);
      pose.addR(j2, t.x0 * gain, 0, t.x1 * gain);
    }
  }

  /**
   * Mesure l'accélération de la base de chaque oreille (après application de la pose) et fait avancer
   * les ressorts. `head` doit avoir sa matrixWorld à jour.
   */
  update(dt: number, head: THREE.Object3D, ears: readonly THREE.Object3D[]): void {
    if (dt <= 0) return;
    const h = Math.min(dt, 1 / 20);
    head.matrixWorld.decompose(tmpP, tmpQ, tmpS);
    tmpQ.invert();
    for (let i = 0; i < 2; i++) {
      const ear = ears[i];
      if (!ear) continue;
      tmpP.copy(ear.position).applyMatrix4(head.matrixWorld);
      const prev = this.prevPos[i] as THREE.Vector3;
      const pv = this.prevVel[i] as THREE.Vector3;
      const acc = this.acc[i] as THREE.Vector3;
      if (!this.primed) {
        prev.copy(tmpP);
        pv.set(0, 0, 0);
        acc.set(0, 0, 0);
        continue;
      }
      // Vitesse et accélération (lissée) de la base de l'oreille, dans le repère de la tête.
      tmpA.copy(tmpP).sub(prev).divideScalar(dt);
      prev.copy(tmpP);
      tmpS.copy(tmpA).sub(pv).divideScalar(dt);
      pv.copy(tmpA);
      tmpS.applyQuaternion(tmpQ);
      acc.lerp(tmpS, 0.5);
      const side = i === 0 ? 1 : -1;
      // Accélération vers l'avant → oreilles en arrière ; vers le haut → oreilles qui s'abaissent et s'écartent.
      const tx = clamp(-0.03 * acc.z - 0.022 * acc.y, -0.75, 0.55);
      const tz = clamp(0.03 * acc.x - side * 0.012 * acc.y, -0.6, 0.6);
      const b = this.base[i] as Spring2;
      const t = this.tip[i] as Spring2;
      for (let s = 0; s < 2; s++) {
        b.step(h / 2, tx, tz, 90, 9);
        t.step(h / 2, b.x0 * 0.6, b.x1 * 0.6, 130, 7);
      }
    }
    this.primed = true;
    // Frémissement d'oreille.
    if (this.twitchT >= 0) {
      this.twitchT += dt;
      if (this.twitchT > 0.32) this.twitchT = -1;
      else if ((this.twitchT > 0 && this.twitchT - dt <= 0) || (this.twitchT >= 0.16 && this.twitchT - dt < 0.16)) {
        (this.tip[this.twitchSide] as Spring2).v0 += 4.5;
      }
    } else {
      this.twitchNext -= dt;
      if (this.twitchNext <= 0) {
        this.twitchT = 0;
        this.twitchSide = this.rnd() < 0.5 ? 0 : 1;
        this.twitchNext = 8 + this.rnd() * 12;
        (this.tip[this.twitchSide] as Spring2).v0 += 4.5;
      }
    }
  }

  /** Petite secousse (rire, toucher). */
  kick(amount = 5): void {
    for (let i = 0; i < 2; i++) {
      (this.base[i] as Spring2).v0 += amount * (i === 0 ? 1 : 0.8);
      (this.tip[i] as Spring2).v1 += amount * 0.6 * (i === 0 ? 1 : -1);
    }
  }

  reset(): void {
    for (const s of this.base) s.reset();
    for (const s of this.tip) s.reset();
    this.primed = false;
  }
}

const EAR_JOINTS: [JointName, JointName][] = [
  ['earL1', 'earL2'],
  ['earR1', 'earR2'],
];

/** Lissage critique (type smoothDamp) d'un angle vers une cible. */
class Damped {
  x = 0;
  v = 0;
  step(target: number, dt: number, time: number): void {
    const w = 2 / time;
    const k = w * dt;
    const e = 1 / (1 + k + 0.48 * k * k + 0.235 * k * k * k);
    const ch = this.x - target;
    const tmp = (this.v + w * ch) * dt;
    this.v = (this.v - w * tmp) * e;
    this.x = target + (ch + tmp) * e;
  }
}

const tmpDir = new THREE.Vector3();
const tmpHead = new THREE.Vector3();
const LOOK_MAX = (35 * Math.PI) / 180;

/** Regard : lacet et tangage vers une cible, 30 % cou / 70 % tête, borné à ±35°, lissé. */
export class Look {
  private readonly yaw = new Damped();
  private readonly pitch = new Damped();
  private targetYaw = 0;
  private targetPitch = 0;

  write(pose: PoseBuffer): void {
    const y = this.yaw.x;
    const p = this.pitch.x;
    pose.addR('neck', 0.3 * p, 0.3 * y, 0);
    pose.addR('head', 0.7 * p, 0.7 * y, 0);
  }

  /** Calcule les angles cibles (repère de la poitrine) ; `target` null → regard droit devant. */
  update(dt: number, target: THREE.Vector3 | null, enabled: boolean, chest: THREE.Object3D, head: THREE.Object3D): void {
    if (target && enabled) {
      head.getWorldPosition(tmpHead);
      tmpDir.copy(target).sub(tmpHead);
      chest.matrixWorld.decompose(tmpP, tmpQ, tmpS);
      tmpDir.applyQuaternion(tmpQ.invert());
      const horiz = Math.hypot(tmpDir.x, tmpDir.z);
      // Cible derrière : on ne se tord pas le cou, on reste borné.
      this.targetYaw = clamp(Math.atan2(tmpDir.x, tmpDir.z), -LOOK_MAX, LOOK_MAX);
      this.targetPitch = clamp(Math.atan2(-tmpDir.y, Math.max(1e-3, horiz)), -LOOK_MAX, LOOK_MAX);
    } else {
      this.targetYaw = 0;
      this.targetPitch = 0;
    }
    this.yaw.step(this.targetYaw, dt, 0.25);
    this.pitch.step(this.targetPitch, dt, 0.25);
  }

  /** Place directement le regard sur sa cible (captures figées). */
  snap(): void {
    this.yaw.x = this.targetYaw;
    this.pitch.x = this.targetPitch;
    this.yaw.v = this.pitch.v = 0;
  }
}
