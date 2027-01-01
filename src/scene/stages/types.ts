import type * as THREE from 'three';
import type { ActivityId, OutfitId } from '../../core/activities/types';
import type { Animator } from '../../anim/Animator';
import { CLIPS } from '../../anim/clips';
import type { CritterRig } from '../../characters/rig';
import type { PropLibraryImpl } from '../props/PropLibrary';
import type { VillageControls } from '../Director';
import type { RouteControls } from '../route/Route';
import { POSES } from '../../anim/poses';
import type { ClipDef } from '../../anim/types';
import type { Posture, V3 } from '../contracts';
import type { Fx, FxKind } from '../fx/Fx';
import type { Target } from '../staging';

/**
 * Types de la MISE EN SCÈNE. Une activité = une `Stage` : programme de clips du lapin, objets posés,
 * particules, autres personnages. Chaque groupe d'activités a son fichier dans scene/stages/.
 */

/** Élément d'un programme : un clip joué une fois (non bouclé) ou pendant `secs` secondes (bouclé). */
export interface ProgramItem {
  clip: ClipDef;
  secs?: number;
}

export interface FxSpec {
  kind: FxKind;
  /** Intervalle entre deux émissions (s). */
  every: number;
  /** Où : au-dessus de la tête, à la bouche, au-dessus d'un objet de la maison (nom) ou en un point. */
  at: 'tete' | 'bouche' | { prop: string } | { pos: V3 };
  count?: number;
  scale?: number;
}

/** Autres personnages (créés à la demande, cachés quand on ne s'en sert pas). */
export type CastId = 'maman' | 'papa' | 'souris' | 'renard' | 'maitresse';

export interface ExtraSpec {
  who: CastId;
  /** Position de root (même convention que les ancres : au sol, ou sur l'assise). */
  pos: V3;
  rotY: number;
  rotX?: number;
  program: ProgramItem[];
  outfit?: OutfitId;
}

/**
 * Ce que reçoit une mise en scène pour animer le décor pendant l'activité (sablier retourné,
 * pages du livre, balançoire, assiette qui se vide…). Aucune allocation par image, s'il vous plaît.
 */
export interface StageRuntime {
  /** Secondes depuis l'arrivée sur l'ancre. */
  t: number;
  dt: number;
  /** Progression du créneau ∈ [0, 1]. */
  progress: number;
  props: PropLibraryImpl;
  /** Parties mobiles du décor (maison + village). */
  parts: Readonly<Record<string, THREE.Object3D>>;
  fx: Fx;
  rig: CritterRig;
  animator: Animator;
  /** Commandes du village (portail de l'école, cloche, lumignon, porte de l'église), null en test. */
  village: VillageControls | null;
  /** Commandes de la voiture (pancarte, vitesse), null en test. */
  route: RouteControls | null;
  /** Autres personnages présents (Maman, Papa…), s'ils ont été demandés par `extras`. */
  extra(who: CastId): { rig: CritterRig; animator: Animator } | null;
}

export interface Stage {
  program: ProgramItem[];
  /** Objets de la maison rendus visibles pendant l'activité (vaisselle sur la table…). */
  table?: string[];
  fx?: FxSpec[];
  extras?: ExtraSpec[];
  /** À l'arrivée (après le placement et le premier clip). */
  enter?(rt: StageRuntime): void;
  /** À chaque image pendant l'activité (pas pendant les déplacements). */
  update?(rt: StageRuntime): void;
  /** Au départ (ou au placement direct ailleurs) : remettre le décor dans son état normal. */
  exit?(rt: StageRuntime): void;
}

/** Contexte pour les mises en scène qui dépendent du jour (Papa et Maman le dimanche…). */
export interface StageContext {
  target: Target;
  posture: Posture;
}

export type StageEntry = Stage | ((ctx: StageContext) => Stage);
export type StageTable = Partial<Record<ActivityId, StageEntry>>;

// ───────────────────────────── Outils ─────────────────────────────

const variants = new Map<string, ClipDef>();

/**
 * Le même clip générique (coucou, rire, bâillement…) joué assis : on ajoute la pose de base de la
 * posture. Les variantes sont mémorisées (identité stable pour le cache de compilation).
 */
export function onPosture(clip: ClipDef, posture: Posture): ClipDef {
  if (clip.base || posture === 'stand') return clip;
  const k = `${clip.name}@${posture}`;
  let v = variants.get(k);
  if (!v) {
    v = { ...clip, name: k, base: POSES[posture] };
    variants.set(k, v);
  }
  return v;
}

const idleSitBed: ClipDef = { ...CLIPS.idle_sit, base: POSES.sitBed, name: 'idle_sitBed' };
const idleStool: ClipDef = { ...CLIPS.idle_stand, base: POSES.stool, name: 'idle_stool' };

/** Repos selon la posture (quand rien d'autre n'est prévu). */
export function idleFor(posture: Posture): ClipDef {
  switch (posture) {
    case 'sit':
      return CLIPS.idle_sit;
    case 'sitFloor':
      return CLIPS.idle_sitFloor;
    case 'lieBack':
      return CLIPS.sleep;
    case 'sitBed':
      return idleSitBed;
    case 'stool':
      return idleStool;
    default:
      return CLIPS.idle_stand;
  }
}

/** Repos de `secs` secondes dans la posture. */
export const idle = (p: Posture, secs = 12): ProgramItem => ({ clip: idleFor(p), secs });
/** Clip générique joué une fois dans la posture. */
export const once = (c: ClipDef, p: Posture): ProgramItem => ({ clip: onPosture(c, p) });
