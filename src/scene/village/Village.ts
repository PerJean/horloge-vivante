import * as THREE from 'three';
import type { RoomId, Zone } from '../../core/activities/types';
import type { SkyState } from '../../core/sky';
import type { Anchor, Shot, V3 } from '../contracts';
import { budgetOf, type BudgetStats, lampColor, makeVillageMats, paneColor } from './common';
import { defaultTextureFactory, type TextureFactory } from './geo';
import {
  CHURCH_ANCHORS_LOCAL,
  CHURCH_LAMPS_LOCAL,
  CHURCH_SHOTS_LOCAL,
  CHURCH_SITE,
  PATH_SHOTS,
  SCHOOL_ANCHORS_LOCAL,
  SCHOOL_LAMPS_LOCAL,
  SCHOOL_SHOTS_LOCAL,
  SCHOOL_SITE,
  anchorToWorld,
  shotToWorld,
  toWorld,
} from './layout';
import { buildChurch } from './Church';
import { buildPaths, villagePaths } from './Paths';
import { buildSchool } from './School';

/**
 * LE VILLAGE : école (à gauche de la maison), église (à droite) et chemins depuis la maison.
 * Tout est construit une seule fois ; update() ne fait aucune allocation.
 *
 *   const village = createVillage();
 *   scene.add(village.group);
 *   village.applySky(sky, room);                   // vitres, lampes, lueur des pièces (plus forte pour `room`), vitraux
 *   env.applySky(sky, village.focus(room));        // lumière mobile sur la lampe de la pièce du village
 *   village.update(dt, now);                       // horloges à l'heure, vapeur, vitrail, flammes, cloche
 *   village.setZoneVisible('ecole', false);        // on ne dessine que la zone utile
 *   const a = village.anchors['eco.pupitre'];      // ancre MONDE (contrat Anchor)
 *   cameraRig.goTo(village.shots.ECOLE_CLASSE);    // plan MONDE (contrat Shot)
 *   walkAlong(village.paths.ecole);                // points ≈ 0,5 u, de la maison vers l'école
 */
export interface Village {
  readonly group: THREE.Group;
  /** Ancres en coordonnées MONDE (contrat Anchor de scene/contracts.ts). */
  readonly anchors: Readonly<Record<string, Anchor>>;
  /** Plans de caméra en coordonnées MONDE (contrat Shot). */
  readonly shots: Readonly<Record<string, Shot>>;
  /**
   * Chemins à suivre (points monde espacés d'≈ 0,5 u, sans saut), de la maison vers le village :
   *  - ecole : ancre ent.porte (dans l'entrée) → seuil de la porte → … → portail → ancre eco.portail ;
   *  - eglise : portillon du jardin (côté jardin, nœud jar_portillon_in) → … → parvis → ancre egl.porte.
   * Pour le retour, parcourir le tableau à l'envers.
   */
  readonly paths: Readonly<{ ecole: readonly V3[]; eglise: readonly V3[] }>;
  /** Parties mobiles nommées (aiguilles, portail, ballon, cloche, flammes, porte, dalles…). */
  readonly parts: Readonly<Record<string, THREE.Object3D>>;
  /** Lampe principale (MONDE) des pièces éclairées du village : ecole_classe, ecole_cantine, eglise. */
  readonly lampPositions: Readonly<Partial<Record<RoomId, V3>>>;
  /** Pour env.applySky : lampe de la pièce du village (null ailleurs ou dans la cour), pas de veilleuse. */
  focus(room: RoomId | null): { lampPos: V3 | null; nightLightPos: V3 | null };
  /** 'ecole' et 'eglise' masquent / montrent le bâtiment ; 'maison' et 'jardin' ne concernent pas le village. */
  setZoneVisible(zone: Zone, visible: boolean): void;
  /** Ciel : vitres, globes, lueur des pièces (`focusRoom` = pièce active, plus lumineuse), vitraux. */
  applySky(sky: SkyState, focusRoom?: RoomId | null): void;
  update(dt: number, now: Date): void;
  /** Ouvre (1) ou ferme (0) le portail de l'école. */
  setGate(open: number): void;
  /** Fait sonner la cloche de l'église (balancement amorti pendant `seconds`). */
  ringBell(seconds?: number): void;
  /** Flamme du lumignon que le lapin allume (0 → 1). */
  setCandle(p: number): void;
  /** Ouvre (1) ou ferme (0) la porte de l'église. */
  setChurchDoor(open: number): void;
  /** Triangles et maillages par bâtiment (pour les tests de budget). */
  stats(): Record<string, BudgetStats>;
  dispose(): void;
}

export interface VillageOptions {
  /** Fabrique de textures dessinées (par défaut : canvas du DOM, null sous Node). */
  textures?: TextureFactory;
}

export function createVillage(opts: VillageOptions = {}): Village {
  const mats = makeVillageMats(opts.textures ?? defaultTextureFactory);
  const group = new THREE.Group();
  group.name = 'village';

  const school = buildSchool(mats);
  const church = buildChurch(mats);
  const paths = buildPaths(mats);
  group.add(school.group, church.group, paths.group);

  const anchors: Record<string, Anchor> = {};
  for (const [k, a] of Object.entries(SCHOOL_ANCHORS_LOCAL)) anchors[k] = anchorToWorld(SCHOOL_SITE, a);
  for (const [k, a] of Object.entries(CHURCH_ANCHORS_LOCAL)) anchors[k] = anchorToWorld(CHURCH_SITE, a);

  const shots: Record<string, Shot> = {};
  for (const [k, s] of Object.entries(SCHOOL_SHOTS_LOCAL)) shots[k] = shotToWorld(SCHOOL_SITE, s);
  for (const [k, s] of Object.entries(CHURCH_SHOTS_LOCAL)) shots[k] = shotToWorld(CHURCH_SITE, s);
  for (const [k, s] of Object.entries(PATH_SHOTS)) shots[k] = { center: [...s.center] as V3, w: s.w, h: s.h, yaw: s.yaw, pitch: s.pitch };

  const lampPositions: Partial<Record<RoomId, V3>> = {};
  for (const [k, p] of Object.entries(SCHOOL_LAMPS_LOCAL)) lampPositions[k as RoomId] = toWorld(SCHOOL_SITE, p);
  for (const [k, p] of Object.entries(CHURCH_LAMPS_LOCAL)) lampPositions[k as RoomId] = toWorld(CHURCH_SITE, p);
  // réponses de focus() préparées une fois (aucune allocation à l'usage)
  const focusOf: Partial<Record<RoomId, { lampPos: V3 | null; nightLightPos: V3 | null }>> = {};
  for (const [k, p] of Object.entries(lampPositions)) focusOf[k as RoomId] = { lampPos: p, nightLightPos: null };
  const noFocus = { lampPos: null, nightLightPos: null };

  const parts: Record<string, THREE.Object3D> = { ...school.parts, ...church.parts, ...paths.parts };
  const vp = villagePaths();

  return {
    group,
    anchors,
    shots,
    paths: { ecole: vp.ecole, eglise: vp.eglise },
    parts,
    lampPositions,
    focus(room) {
      return (room && focusOf[room]) || noFocus;
    },
    setZoneVisible(zone, visible) {
      if (zone === 'ecole') school.group.visible = visible;
      else if (zone === 'eglise') church.group.visible = visible;
    },
    applySky(sky, focusRoom) {
      paneColor(mats.pane.color, sky);
      lampColor(mats.lamp.color, sky.lamps);
      school.applySky(sky, focusRoom);
      church.applySky(sky, focusRoom);
    },
    update(dt, now) {
      if (school.group.visible) school.update(dt, now);
      if (church.group.visible) church.update(dt, now);
    },
    setGate: school.setGate,
    ringBell: church.ringBell,
    setCandle: church.setCandle,
    setChurchDoor: church.setDoor,
    stats() {
      return { ecole: budgetOf(school.group), eglise: budgetOf(church.group), chemins: budgetOf(paths.group) };
    },
    dispose() {
      school.dispose();
      church.dispose();
      paths.dispose();
      mats.dispose();
      group.removeFromParent();
    },
  };
}

export type { V3 };
