import * as THREE from 'three';
import type { Shot } from './contracts';

/**
 * Caméra « diorama » (FOV 35°) qui cadre des PLANS {centre, w, h, yaw, pitch} dans la zone de l'écran
 * laissée libre par l'interface.
 *
 *   const rig = new CameraRig();
 *   rig.setViewport(innerWidth, innerHeight, { x: 0, y: 0, w: innerWidth * 0.7, h: innerHeight });
 *   rig.snapTo(house.shots.MAISON);
 *   rig.goTo(house.shots.SDB_LAVABO);      // 2 à 4,5 s, Bézier qui recule vers l'avant
 *   rig.follow(rig.root) / rig.follow(null);
 *   rig.update(dt);                          // chaque image, aucune allocation
 */

export interface FreeRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const CAMERA_FOV = 35;
const TAN = Math.tan(((CAMERA_FOV / 2) * Math.PI) / 180);
const DEG = Math.PI / 180;
/** Plan de la façade ouverte : devant, on est sûr de ne traverser aucun mur. */
const Z_SAFE = 2.6;

/**
 * Distance caméra ↔ centre pour qu'un rectangle w × h tienne dans la zone libre :
 * d = 1,08·max((h/2)/(tan(fov/2)·fh), (w/2)/(tan(fov/2)·fw·W/H)) avec fh, fw les fractions libres.
 * Avec une zone libre de toute la hauteur, c'est la formule de docs §4 : (w/2)/(tan·aspectLibre).
 */
export function shotDistance(shot: Shot, viewW: number, viewH: number, free: FreeRect): number {
  const fh = Math.max(1, free.h) / Math.max(1, viewH);
  const freeW = Math.max(1, free.w) / Math.max(1, viewH);
  return 1.08 * Math.max(shot.h / 2 / (TAN * fh), shot.w / 2 / (TAN * freeW));
}

/** Position de la caméra pour un plan : centre + d·(sin yaw·cos pitch, sin pitch, cos yaw·cos pitch). */
export function shotPosition(shot: Shot, d: number, out: THREE.Vector3): THREE.Vector3 {
  const yaw = shot.yaw * DEG;
  const pitch = shot.pitch * DEG;
  return out.set(
    shot.center[0] + d * Math.sin(yaw) * Math.cos(pitch),
    shot.center[1] + d * Math.sin(pitch),
    shot.center[2] + d * Math.cos(yaw) * Math.cos(pitch),
  );
}

export function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function bezier3(p0: THREE.Vector3, c1: THREE.Vector3, c2: THREE.Vector3, p3: THREE.Vector3, t: number, out: THREE.Vector3): THREE.Vector3 {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return out.set(
    a * p0.x + b * c1.x + c * c2.x + d * p3.x,
    a * p0.y + b * c1.y + c * c2.y + d * p3.y,
    a * p0.z + b * c1.z + c * c2.z + d * p3.z,
  );
}

export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  /** Amplitude de la « respiration » (1 le jour, 0,5 la nuit). */
  breath = 1;
  /** Décalage du suivi (au-dessus et devant le lapin). */
  readonly followOffset = new THREE.Vector3(0, 1.7, 5.4);

  private viewW = 1;
  private viewH = 1;
  private free: FreeRect = { x: 0, y: 0, w: 1, h: 1 };
  private shot: Shot | null = null;

  /** Position et cible « de base » (sans respiration). */
  private readonly pos = new THREE.Vector3(0, 6, 18);
  private readonly target = new THREE.Vector3(0, 4, 0);

  // transition
  private moving = false;
  private t = 0;
  private dur = 1;
  private readonly p0 = new THREE.Vector3();
  private readonly c1 = new THREE.Vector3();
  private readonly c2 = new THREE.Vector3();
  private readonly p3 = new THREE.Vector3();
  private readonly t0 = new THREE.Vector3();
  private readonly t3 = new THREE.Vector3();

  // suivi
  private followed: THREE.Object3D | null = null;
  private readonly tmp = new THREE.Vector3();
  private readonly tmp2 = new THREE.Vector3();

  private clock = 0;

  constructor() {
    this.camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.1, 400);
    this.camera.name = 'camera';
  }

  /** Plan en cours (ou visé). */
  get currentShot(): Shot | null {
    return this.shot;
  }

  /** Vrai pendant une transition. */
  get isMoving(): boolean {
    return this.moving;
  }

  /** Distance caméra ↔ cible (pour le brouillard adaptatif). */
  get focusDistance(): number {
    return this.pos.distanceTo(this.target);
  }

  /**
   * Taille du canvas (px CSS) et zone libre (px, origine en haut à gauche) : le cadrage est centré dans
   * la zone libre grâce à setViewOffset, et la distance garantit que le plan y tient entièrement.
   */
  setViewport(widthPx: number, heightPx: number, freeRect?: FreeRect): void {
    this.viewW = Math.max(1, widthPx);
    this.viewH = Math.max(1, heightPx);
    this.free = freeRect ? { ...freeRect } : { x: 0, y: 0, w: this.viewW, h: this.viewH };
    const cam = this.camera;
    cam.aspect = this.viewW / this.viewH;
    const dx = this.viewW / 2 - (this.free.x + this.free.w / 2);
    const dy = this.viewH / 2 - (this.free.y + this.free.h / 2);
    if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) cam.setViewOffset(this.viewW, this.viewH, dx, dy, this.viewW, this.viewH);
    else cam.clearViewOffset();
    cam.updateProjectionMatrix();
    // le plan courant est recadré pour la nouvelle zone
    if (this.shot && !this.followed) {
      if (this.moving) {
        this.destination(this.shot, this.p3, this.t3);
        this.controls();
      } else {
        this.destination(this.shot, this.pos, this.target);
      }
    }
  }

  /** Position et cible de la caméra pour un plan, dans la zone libre actuelle. */
  destination(shot: Shot, outPos: THREE.Vector3, outTarget: THREE.Vector3): void {
    const d = shotDistance(shot, this.viewW, this.viewH, this.free);
    shotPosition(shot, d, outPos);
    outTarget.set(shot.center[0], shot.center[1], shot.center[2]);
  }

  /** Place la caméra immédiatement sur un plan. */
  snapTo(shot: Shot): void {
    this.shot = shot;
    this.followed = null;
    this.moving = false;
    this.destination(shot, this.pos, this.target);
    this.apply();
  }

  /**
   * Glisse vers un plan en `durationS` secondes (par défaut clamp(1,6 + 0,12·distance, 2, 4,5)),
   * en Bézier qui recule vers l'avant de la maison (jamais à travers un mur), easeInOutCubic.
   */
  goTo(shot: Shot, durationS?: number): void {
    this.shot = shot;
    this.followed = null;
    this.p0.copy(this.pos);
    this.t0.copy(this.target);
    this.destination(shot, this.p3, this.t3);
    const dist = this.p0.distanceTo(this.p3);
    if (dist < 1e-3 && this.t0.distanceTo(this.t3) < 1e-3) {
      this.moving = false;
      return;
    }
    this.controls();
    this.dur = durationS ?? Math.min(4.5, Math.max(2.0, 1.6 + 0.12 * dist));
    this.t = 0;
    this.moving = true;
  }

  /** Points de contrôle : on sort par la façade ouverte, on longe l'avant, on rentre. */
  private controls(): void {
    const dist = this.p0.distanceTo(this.p3);
    const push = Math.max(2, 0.35 * dist);
    // départ : on recule d'abord tout droit (vers +z) si l'on est près ou dans la maison
    this.c1.lerpVectors(this.p0, this.p3, 1 / 3);
    this.c2.lerpVectors(this.p0, this.p3, 2 / 3);
    const inside0 = this.p0.z < Z_SAFE + 1;
    const inside3 = this.p3.z < Z_SAFE + 1;
    if (inside0) this.c1.set(this.p0.x, this.p0.y + 0.3, Math.max(this.p0.z, Z_SAFE) + push);
    else this.c1.add(this.tmp.set(0, 0.5, push * 0.5));
    if (inside3) this.c2.set(this.p3.x, this.p3.y + 0.3, Math.max(this.p3.z, Z_SAFE) + push);
    else this.c2.add(this.tmp.set(0, 0.5, push * 0.5));
    // jamais plus en arrière que nécessaire si les deux bouts sont déjà loin devant
    if (!inside0 && !inside3) {
      const zMax = Math.max(this.p0.z, this.p3.z);
      this.c1.z = Math.min(this.c1.z, zMax);
      this.c2.z = Math.min(this.c2.z, zMax);
    }
  }

  /** Suit un objet (trajet du lapin) avec un lissage exponentiel ; null = arrêter de suivre. */
  follow(object: THREE.Object3D | null): void {
    this.followed = object;
    if (object) this.moving = false;
  }

  update(dt: number): void {
    this.clock += dt;
    if (this.followed) {
      const o = this.followed;
      o.getWorldPosition(this.tmp);
      // plus de recul si la zone libre est étroite (portrait)
      const freeAspect = this.free.w / Math.max(1, this.free.h);
      const k = Math.max(1, 1.25 / Math.max(0.3, freeAspect));
      this.tmp2.copy(this.followOffset).multiplyScalar(k).add(this.tmp);
      const a = 1 - Math.exp(-2 * dt);
      this.pos.lerp(this.tmp2, a);
      this.tmp.y += 0.7;
      this.target.lerp(this.tmp, 1 - Math.exp(-3 * dt));
    } else if (this.moving) {
      this.t = Math.min(1, this.t + dt / this.dur);
      const e = easeInOutCubic(this.t);
      bezier3(this.p0, this.c1, this.c2, this.p3, e, this.pos);
      this.target.lerpVectors(this.t0, this.t3, e);
      if (this.t >= 1) this.moving = false;
    }
    this.apply();
  }

  /** Applique position + respiration (quelques centimètres) à la caméra. */
  private apply(): void {
    const t = this.clock;
    const b = this.breath;
    const cam = this.camera;
    cam.position.set(
      this.pos.x + b * 0.06 * Math.sin((2 * Math.PI * t) / 23),
      this.pos.y + b * 0.035 * Math.sin((2 * Math.PI * t) / 17),
      this.pos.z + b * 0.045 * Math.sin((2 * Math.PI * t) / 29),
    );
    this.tmp.set(
      this.target.x + b * 0.02 * Math.sin((2 * Math.PI * t) / 19),
      this.target.y + b * 0.015 * Math.sin((2 * Math.PI * t) / 31),
      this.target.z,
    );
    cam.lookAt(this.tmp);
    cam.updateMatrixWorld();
  }
}
