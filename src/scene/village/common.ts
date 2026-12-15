import * as THREE from 'three';
import type { RoomId } from '../../core/activities/types';
import type { SkyState } from '../../core/sky';
import { basic, vertexToon } from '../materials';
import type { V3 } from './layout';
import type { TextureFactory } from './geo';

/**
 * Matériaux du village. Les matériaux « partagés » viennent du cache de materials.ts (libérés par
 * disposeMaterials) ; les matériaux « possédés » (couleur pilotée par le ciel, textures) sont créés
 * une seule fois ici et libérés par dispose().
 */
export interface VillageMats {
  /** Coques des bâtiments, cour, chemins (toon coloré par sommets). */
  readonly shell: THREE.MeshToonMaterial;
  /** Aiguilles d'horloge (encre, non éclairé). */
  readonly ink: THREE.MeshBasicMaterial;
  /** Vitres : couleur du ciel, réchauffée le soir (double face). */
  readonly pane: THREE.MeshBasicMaterial;
  /** Globes des lampes (éteints le jour, chauds le soir). */
  readonly lamp: THREE.MeshBasicMaterial;
  /** Fabrique de textures dessinées (null sous Node). */
  readonly textures: TextureFactory;
  /** Ajoute un matériau possédé (libéré par dispose). */
  own<T extends THREE.Material>(m: T): T;
  dispose(): void;
}

export function makeVillageMats(textures: TextureFactory): VillageMats {
  const owned: THREE.Material[] = [];
  const own = <T extends THREE.Material>(m: T): T => {
    owned.push(m);
    return m;
  };
  const pane = own(new THREE.MeshBasicMaterial({ color: '#CFE6F7', side: THREE.DoubleSide }));
  pane.name = 'village:vitre';
  const lamp = own(new THREE.MeshBasicMaterial({ color: '#EDE6DA' }));
  lamp.name = 'village:lampe';
  return {
    shell: vertexToon('village:coque'),
    ink: basic('#3E3A48'),
    pane,
    lamp,
    textures,
    own,
    dispose() {
      for (const m of owned) {
        const map = (m as THREE.MeshBasicMaterial).map;
        map?.dispose();
        m.dispose();
      }
      owned.length = 0;
    },
  };
}

/** Maillage nommé (raccourci). */
export function named<T extends THREE.Object3D>(o: T, name: string): T {
  o.name = name;
  return o;
}

/**
 * Éléments communs aux bâtiments du village : interface d'un bâtiment, calcul des aiguilles,
 * lampes et vitres pilotées par le ciel, statistiques de budget (comptées sous Node).
 */
export interface Building {
  readonly group: THREE.Group;
  /** Parties mobiles nommées (aiguilles, portail, cloche, ballon…). */
  readonly parts: Record<string, THREE.Object3D>;
  update(dt: number, now: Date): void;
  /** `focusRoom` : pièce active (sa lueur est plus forte, comme dans la maison) ; absent = lueur moyenne. */
  applySky(sky: SkyState, focusRoom?: RoomId | null): void;
  dispose(): void;
}

/** Force de la lueur d'une pièce : 0,3 pour la pièce active, 0,16 pour les autres (comme House), 0,22 sans focus. */
export function glowStrength(room: RoomId, focusRoom: RoomId | null | undefined): number {
  if (focusRoom === undefined) return 0.22;
  return focusRoom === room ? 0.3 : 0.16;
}

/** Offset tourné : p + Ry(rotY)·off (même convention que Object3D.rotation.y). */
export function rotOff(p: Readonly<V3>, rotY: number, off: Readonly<V3>): V3 {
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  return [p[0] + off[0] * c + off[2] * s, p[1] + off[1], p[2] - off[0] * s + off[2] * c];
}

/** Angles (radians, sens horaire vu de face) des aiguilles pour une heure donnée. */
export function clockAngles(now: Date): { hour: number; minute: number } {
  const m = now.getMinutes() + now.getSeconds() / 60;
  const h = (now.getHours() % 12) + m / 60;
  return { hour: (h / 12) * Math.PI * 2, minute: (m / 60) * Math.PI * 2 };
}

/** Une horloge murale : deux aiguilles (pivots au centre du cadran), face vers +z local. */
export interface ClockHands {
  hour: THREE.Object3D;
  minute: THREE.Object3D;
}

export function setClock(c: ClockHands, now: Date): void {
  const a = clockAngles(now);
  // face vers +z : une rotation positive autour de z tourne dans le sens antihoraire → on inverse.
  c.hour.rotation.z = -a.hour;
  c.minute.rotation.z = -a.minute;
}

/** Cadran (centre, rayon) dont la face regarde +z dans le repère du bâtiment. */
export interface ClockSpec {
  x: number;
  y: number;
  z: number;
  r: number;
}

const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _zAxis = new THREE.Vector3(0, 0, 1);

/**
 * Toutes les aiguilles d'un bâtiment en UN seul InstancedMesh (2 instances par cadran) :
 * 1 draw call, mise à jour une fois par seconde, sans allocation.
 */
export class ClockHandsSet {
  readonly mesh: THREE.InstancedMesh;
  private lastSec = Number.NaN;

  constructor(
    private readonly clocks: readonly ClockSpec[],
    material: THREE.Material,
  ) {
    const g = new THREE.BoxGeometry(1, 1, 0.014);
    g.translate(0, 0.36, 0); // pivot au centre du cadran, petite queue derrière
    this.mesh = new THREE.InstancedMesh(g, material, clocks.length * 2);
    this.mesh.name = 'aiguilles';
    this.mesh.frustumCulled = false;
  }

  /** Place les aiguilles à l'heure de `now` (ne recalcule que si la seconde a changé). */
  update(now: Date): void {
    const sec = Math.floor(now.getTime() / 1000);
    if (sec === this.lastSec) return;
    this.lastSec = sec;
    const m = now.getMinutes() + now.getSeconds() / 60;
    const h = (now.getHours() % 12) + m / 60;
    const aH = (h / 12) * Math.PI * 2;
    const aM = (m / 60) * Math.PI * 2;
    for (let i = 0; i < this.clocks.length; i++) {
      const c = this.clocks[i] as ClockSpec;
      _p.set(c.x, c.y, c.z + 0.09);
      _q.setFromAxisAngle(_zAxis, -aH);
      _s.set(c.r * 0.13, c.r * 0.58, 1);
      _m4.compose(_p, _q, _s);
      this.mesh.setMatrixAt(i * 2, _m4);
      _p.set(c.x, c.y, c.z + 0.1);
      _q.setFromAxisAngle(_zAxis, -aM);
      _s.set(c.r * 0.08, c.r * 0.86, 1);
      _m4.compose(_p, _q, _s);
      this.mesh.setMatrixAt(i * 2 + 1, _m4);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Petit utilitaire : point local (ox, oz) d'un objet tourné de `r` autour de y et posé en (x, z). */
export function place(x: number, z: number, r: number, ox: number, oz: number): [number, number] {
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [x + ox * c + oz * s, z - ox * s + oz * c];
}

const LAMP_OFF = new THREE.Color('#EDE6DA');
const LAMP_ON = new THREE.Color('#FFF0C2');
const WARM = new THREE.Color('#FFE3A3');
const PANE_WARM = new THREE.Color('#FFD68A');
const tmpA = new THREE.Color();
const tmpB = new THREE.Color();

/** Couleur des globes de lampes selon le facteur « lampes » du ciel (0..1). */
export function lampColor(target: THREE.Color, lamps: number): void {
  target.copy(LAMP_OFF).lerp(LAMP_ON, Math.min(1, Math.max(0, lamps)));
}

/** Lumière intérieure simulée : émission chaude du matériau de la pièce. */
export function roomGlow(mat: THREE.MeshToonMaterial, lamps: number, k = 0.22): void {
  mat.emissive.copy(WARM).multiplyScalar(Math.min(1, Math.max(0, lamps)) * k);
}

/**
 * Couleur des vitres : un morceau de ciel (mélange haut/horizon), réchauffé par les lampes le soir.
 */
export function paneColor(target: THREE.Color, sky: SkyState): void {
  tmpA.setHex(sky.horizon);
  tmpB.setHex(sky.top);
  target.copy(tmpA).lerp(tmpB, 0.35);
  // vitre un peu plus claire que le ciel le jour (reflet)
  target.lerp(tmpB.setRGB(1, 1, 1), 0.25 * (1 - sky.night));
  target.lerp(PANE_WARM, Math.min(1, sky.lamps) * 0.55);
}

export interface BudgetStats {
  triangles: number;
  meshes: number;
}

/** Triangles et maillages (draw calls potentiels) d'un groupe ; un InstancedMesh = 1 draw call. */
export function budgetOf(root: THREE.Object3D): BudgetStats {
  let triangles = 0;
  let meshes = 0;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    meshes++;
    const g = m.geometry;
    const per = g.index ? g.index.count / 3 : (g.getAttribute('position')?.count ?? 0) / 3;
    const inst = (o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh).count : 1;
    triangles += per * inst;
  });
  return { triangles: Math.round(triangles), meshes };
}

/** Libère les géométries d'un groupe (les matériaux partagés sont libérés par materials.ts). */
export function disposeGeometries(root: THREE.Object3D): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) m.geometry.dispose();
  });
}
