/**
 * CONTRATS entre les modules 3D. Ne pas modifier sans mettre à jour tous les modules qui les utilisent.
 *  - characters/  : le lapin (Rig)
 *  - scene/house/ : la maison, le jardin, les objets (HouseWorld)
 *  - scene/env/   : ciel, lumières (Environment)
 *  - scene/CameraRig.ts : caméra (plans Shot)
 *  - core/nav/    : graphe de déplacement dans la maison
 *
 * Repère du monde : y vers le haut, la façade ouverte de la maison regarde +z (vers la caméra),
 * 1 u ≈ hauteur du lapin sans les oreilles (1,15 u). Voir docs/conception.md §4.
 */
import type * as THREE from 'three';
import type { OutfitId, RoomId, Zone } from '../core/activities/types';
import type { SkyState } from '../core/sky';

export type V3 = [number, number, number];

// ───────────────────────────── Lapin ─────────────────────────────

export const JOINT_NAMES = [
  'hips', 'body', 'chest', 'neck', 'head',
  'earL1', 'earL2', 'earR1', 'earR2',
  'armL', 'forearmL', 'armR', 'forearmR',
  'legL', 'footL', 'legR', 'footR',
  'tail',
] as const;
export type JointName = (typeof JOINT_NAMES)[number];

export type EyeMode = 'open' | 'closed' | 'happy' | 'half' | 'wide';
export type MouthMode = 'smile' | 'neutral' | 'open' | 'o' | 'chew' | 'teeth' | 'yawn';

export interface OutfitExtras {
  backpack?: boolean;
  /** Écharpe + bonnet d'hiver (dehors, de novembre à mars). */
  winter?: boolean;
  /** Chapeau de paille (dehors, de juin à août). */
  summerHat?: boolean;
}

export interface Rig {
  readonly root: THREE.Group;
  /**
   * Articulations. Chaque articulation a une pose de repos (debout, bras le long du corps).
   * Les poses d'animation sont des DÉCALAGES par rapport au repos (voir anim/).
   */
  readonly joints: Readonly<Record<JointName, THREE.Object3D>>;
  /** Prises pour attacher des objets : mains, dos (cartable), tête (chapeau), bouche (mousse). */
  readonly sockets: Readonly<{
    handL: THREE.Object3D;
    handR: THREE.Object3D;
    back: THREE.Object3D;
    hat: THREE.Object3D;
    mouth: THREE.Object3D;
  }>;
  setEyes(mode: EyeMode): void;
  setMouth(mode: MouthMode): void;
  setOutfit(outfit: OutfitId, extras?: OutfitExtras): void;
  getOutfit(): OutfitId;
  /** Sphère englobante locale (pour le toucher). */
  readonly bounds: { center: THREE.Vector3; radius: number };
  dispose(): void;
}

// ───────────────────────────── Maison ─────────────────────────────

export type Posture = 'stand' | 'sit' | 'sitFloor' | 'sitBed' | 'lieBack' | 'stool';

/** Position du lapin (position de root, au sol ou sur l'assise) et cap (rotation autour de y). */
export interface Anchor {
  pos: V3;
  rotY: number;
  room: RoomId;
  posture: Posture;
}

/**
 * Plan de caméra : on cadre un rectangle w × h centré sur `center`, vu sous `yaw` (degrés, autour de y,
 * 0 = de face depuis +z) et `pitch` (degrés vers le bas). La distance est calculée pour que le
 * rectangle tienne dans la zone libre de l'écran.
 */
export interface Shot {
  center: V3;
  w: number;
  h: number;
  yaw: number;
  pitch: number;
}

export interface PropLibrary {
  /** Objet nommé (brosse à dents, bol, livre…), ou null s'il n'existe pas. */
  get(name: string): THREE.Object3D | null;
  /** Attache l'objet à une prise (main du lapin…). L'origine de l'objet = point de saisie. */
  attach(name: string, socket: THREE.Object3D, offset?: { pos?: V3; rot?: V3 }): void;
  /** Remet l'objet à sa place d'origine dans la maison. */
  returnHome(name: string): void;
  names(): string[];
}

export interface HouseWorld {
  readonly group: THREE.Group;
  readonly anchors: Readonly<Record<string, Anchor>>;
  readonly shots: Readonly<Record<string, Shot>>;
  readonly props: PropLibrary;
  /** Parties mobiles nommées du décor (portes d'armoire, rideaux, balançoire, sablier…). */
  readonly parts: Readonly<Record<string, THREE.Object3D>>;
  /** Position monde de la lampe principale de chaque pièce (la lumière ponctuelle mobile s'y place). */
  readonly lampPositions: Readonly<Partial<Record<RoomId, V3>>>;
  /** Couleurs des fenêtres, lampes allumées le soir, veilleuse la nuit. */
  applySky(sky: SkyState, focusRoom: RoomId | null): void;
  /** Animations ambiantes (horloge murale à l'heure, poisson, rideaux…). */
  update(dt: number, now: Date): void;
  setZoneVisible(zone: Zone, visible: boolean): void;
  dispose(): void;
}
