import * as THREE from 'three';
import type { RoomId, Zone } from '../../core/activities/types';
import { ANCHOR_DEFS } from '../../core/nav/layout';
import type { SkyState } from '../../core/sky';
import type { Anchor, HouseWorld, Shot, V3 } from '../contracts';
import { MeshBuilder } from '../MeshBuilder';
import { roomToon, vertexToon } from '../materials';
import { createPropLibrary, type PropLibraryImpl } from '../props/PropLibrary';
import { buildBackdrops } from './backdrops';
import { ShadowBuilder, shadowMaterial, LowBuilder } from './build';
import { CARROT_COLS_X, CARROT_ROWS_Z, buildGarden, buildGate, buildSwing } from './garden';
import { buildIsland } from './island';
import { buildChambre, NIGHT_LIGHT_POS, VEILLEUSE_POS } from './rooms/chambre';
import type { RoomCtx, RoomResult } from './rooms/common';
import { buildCuisine } from './rooms/cuisine';
import { buildEntree } from './rooms/entree';
import { buildGrenier } from './rooms/grenier';
import { buildSalon } from './rooms/salon';
import { buildSdb } from './rooms/sdb';
import { HOUSE_SHOTS } from './shots';
import { buildStructure } from './structure';

/**
 * LA MAISON DE POUPÉE (façade ouverte vers +z), son jardin et l'île.
 *
 *   const house = createHouse();
 *   scene.add(house.group);
 *   house.applySky(skyAt(planning, now), 'sdb');   // fenêtres, lampes, veilleuse
 *   house.update(dt, now);                          // horloge murale à l'heure, poisson, canard, mobile
 *   const a = house.anchors['sdb.lavabo'];          // position de root du lapin
 *   cameraRig.goTo(house.shots.SDB_LAVABO);
 *
 * Coût : 1 maillage statique par pièce (+ structure, lampes, ombres, jardin, île), parties mobiles à part.
 */

export type HouseRoom = 'entree' | 'cuisine' | 'salon' | 'sdb' | 'chambre';
const ROOMS: readonly HouseRoom[] = ['entree', 'cuisine', 'salon', 'sdb', 'chambre'];

export interface HouseStats {
  meshes: number;
  triangles: number;
  materials: number;
  textures: number;
}

export interface House extends HouseWorld {
  readonly props: PropLibraryImpl;
  /** Où placer la lumière ponctuelle la nuit (au-dessus de la veilleuse champignon, vers le lit). */
  readonly nightLightPos: V3;
  /** Position de la veilleuse elle-même (chapeau du champignon). */
  readonly veilleusePos: V3;
  /** Matériau de chaque pièce (son `emissive` simule les lampes). */
  readonly roomMaterials: Readonly<Record<HouseRoom, THREE.MeshToonMaterial>>;
  /** Sous-groupes : maison (+ fenêtres), jardin, île (toujours visible). */
  readonly zones: Readonly<{ maison: THREE.Group; jardin: THREE.Group; ile: THREE.Group }>;
  /** Lampe à suivre pour la pièce active et position de la veilleuse (pour Environment.applySky). */
  focus(room: RoomId | null): { lampPos: V3 | null; nightLightPos: V3 };
  /** Compte (sans renderer) les maillages visibles, triangles, matériaux et textures. */
  stats(): HouseStats;
}

const WARM = new THREE.Color('#FFE3A3');
const LAMP_GLOW = new THREE.Color('#FFE6A8');
const NIGHT_GLOW = new THREE.Color('#FFB870');

/** Fige un objet statique (matrice calculée une fois). */
function fix<T extends THREE.Object3D>(o: T): T {
  o.updateMatrix();
  o.matrixAutoUpdate = false;
  return o;
}

export function createHouse(): House {
  const root = new THREE.Group();
  root.name = 'monde_maison';
  const maison = new THREE.Group();
  maison.name = 'maison';
  const jardin = new THREE.Group();
  jardin.name = 'jardin';
  const ile = new THREE.Group();
  ile.name = 'ile';
  root.add(ile, jardin, maison);

  const parts: Record<string, THREE.Object3D> = {};
  const places: Record<string, THREE.Object3D> = {};
  const mats = {
    lamp: vertexToon('lampes'),
    night: vertexToon('veilleuse'),
    glass: vertexToon('verre', { transparent: true, opacity: 0.42, depthWrite: false }),
  };

  const makeCtx = (target: THREE.Group, shadows: ShadowBuilder, lamps: MeshBuilder): RoomCtx => ({
    shadows,
    lamps,
    mats,
    part<T extends THREE.Object3D>(name: string, obj: T): T {
      obj.name = obj.name || name;
      if (!obj.parent) target.add(obj);
      parts[name] = obj;
      return obj;
    },
    place(name: string, pos: V3, rotY = 0): THREE.Object3D {
      const o = new THREE.Object3D();
      o.name = name;
      o.position.set(pos[0], pos[1], pos[2]);
      o.rotation.y = rotY;
      target.add(fix(o));
      places[name] = o;
      parts[name] = o;
      return o;
    },
  });

  // ── Maison : coque, pièces, grenier ──
  const houseShadows = new ShadowBuilder();
  const lampsMb = new LowBuilder();
  const ctx = makeCtx(maison, houseShadows, lampsMb);
  const shell = buildStructure();
  buildGrenier(ctx, shell);
  maison.add(fix(shell.mesh(vertexToon('maison'), 'coque')));

  const results: RoomResult[] = [buildEntree(ctx), buildCuisine(ctx), buildSalon(ctx), buildSdb(ctx), buildChambre(ctx)];
  const roomMaterials = {} as Record<HouseRoom, THREE.MeshToonMaterial>;
  const lampPositions: Partial<Record<RoomId, V3>> = {};
  for (const r of results) {
    const mat = roomToon(r.id);
    roomMaterials[r.id as HouseRoom] = mat;
    maison.add(fix(r.mb.mesh(mat, `piece_${r.id}`)));
    lampPositions[r.id] = r.lampPos;
  }
  lampPositions.jardin = [9.6, 3.2, 1.5];
  maison.add(fix(lampsMb.mesh(mats.lamp, 'globes')));
  if (!houseShadows.empty) maison.add(fix(houseShadows.mesh('ombres_maison')));

  // bandeaux de ciel derrière les fenêtres
  const backdrops = buildBackdrops();
  maison.add(backdrops.group);

  // ── Jardin ──
  const gardenShadows = new ShadowBuilder();
  const gctx = makeCtx(jardin, gardenShadows, new LowBuilder());
  const gardenMat = vertexToon('jardin');
  const garden = buildGarden(gctx, gardenMat);
  jardin.add(fix(garden.mesh(gardenMat, 'jardin_statique')));
  if (!gardenShadows.empty) jardin.add(fix(gardenShadows.mesh('ombres_jardin')));
  const swing = buildSwing(gardenMat);
  gctx.part('balancoire', swing.pivot);
  parts.balancoire_siege = swing.seat;
  gctx.part('portillon', buildGate(gardenMat));
  gctx.place('place_carotte', [CARROT_COLS_X[2], 0.235, CARROT_ROWS_Z[1]]);
  gctx.place('place_arrosoir', [11.0, 0, 0.15]);
  gctx.place('place_terrasse', [7.25, 0.07, -1.1]);

  // ── Île ──
  ile.add(fix(buildIsland().mesh(vertexToon('ile'), 'ile_terrain')));

  // ── Objets ──
  const store = new THREE.Group();
  store.name = 'objets_ranges';
  store.visible = false;
  maison.add(store);
  const props = createPropLibrary(places, store);
  const reveil = props.get('reveil');
  if (reveil) parts.reveil = reveil;

  for (const g of [root, maison, jardin, ile, store]) fix(g);

  // ── Ancres (depuis core/nav/layout : même source que le graphe de déplacement) ──
  const anchors: Record<string, Anchor> = {};
  for (const [id, a] of Object.entries(ANCHOR_DEFS)) {
    anchors[id] = { pos: [a.pos[0], a.pos[1], a.pos[2]], rotY: a.rotY, room: a.room, posture: a.posture };
  }
  const shots: Record<string, Shot> = { ...HOUSE_SHOTS };

  // ── Animations ambiantes (aucune allocation) ──
  const hourHand = parts.horloge_aiguilles?.getObjectByName('aiguille_h') ?? null;
  const minuteHand = parts.horloge_aiguilles?.getObjectByName('aiguille_m') ?? null;
  const fish = parts.poisson ?? null;
  const fishBody = fish?.children[0] ?? null;
  const duck = parts.canard ?? null;
  const duckY = duck?.position.y ?? 0;
  const mobile = parts.mobile ?? null;
  const sapin = parts.sapin ?? null;
  let t = 0;

  const house: House = {
    group: root,
    anchors,
    shots,
    props,
    parts,
    lampPositions,
    nightLightPos: NIGHT_LIGHT_POS,
    veilleusePos: VEILLEUSE_POS,
    roomMaterials,
    zones: { maison, jardin, ile },

    applySky(sky: SkyState, focusRoom: RoomId | null): void {
      const lamps = Math.min(1, Math.max(0, sky.lamps));
      for (const id of ROOMS) {
        const k = id === focusRoom ? 0.3 : 0.16;
        roomMaterials[id].emissive.copy(WARM).multiplyScalar(k * lamps);
      }
      mats.lamp.emissive.copy(LAMP_GLOW).multiplyScalar(0.95 * lamps);
      mats.night.emissive.copy(NIGHT_GLOW).multiplyScalar(0.9 * Math.min(1, Math.max(0, sky.night)));
      backdrops.apply(sky);
    },

    update(dt: number, now: Date): void {
      t += dt;
      if (hourHand && minuteHand) {
        const m = now.getMinutes() + now.getSeconds() / 60;
        const h = (now.getHours() % 12) + m / 60;
        hourHand.rotation.z = -(h / 12) * Math.PI * 2;
        minuteHand.rotation.z = -(m / 60) * Math.PI * 2;
      }
      if (fish) {
        fish.rotation.y = t * 0.7;
        if (fishBody) fishBody.position.y = 0.025 * Math.sin(t * 1.9);
      }
      if (duck) {
        duck.position.y = duckY + 0.012 * Math.sin(t * 1.6);
        duck.rotation.z = 0.06 * Math.sin(t * 1.1);
      }
      if (mobile) mobile.rotation.y = t * 0.1;
      if (sapin) {
        const mo = now.getMonth();
        const d = now.getDate();
        sapin.visible = mo === 11 || (mo === 0 && d <= 6);
      }
    },

    setZoneVisible(zone: Zone, visible: boolean): void {
      if (zone === 'maison') maison.visible = visible;
      else if (zone === 'jardin') jardin.visible = visible;
    },

    focus(room: RoomId | null) {
      return { lampPos: room ? (lampPositions[room] ?? null) : null, nightLightPos: NIGHT_LIGHT_POS };
    },

    stats(): HouseStats {
      return sceneStats(root);
    },

    dispose(): void {
      props.dispose();
      backdrops.dispose();
      root.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose();
      });
      root.removeFromParent();
    },
  };
  void shadowMaterial;
  return house;
}

/** Statistiques d'un sous-graphe (objets visibles seulement), calculées sans renderer. */
export function sceneStats(root: THREE.Object3D): HouseStats {
  let meshes = 0;
  let triangles = 0;
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  const visit = (o: THREE.Object3D) => {
    if (!o.visible) return;
    const m = o as THREE.Mesh;
    if (m.isMesh || (o as THREE.Points).isPoints) {
      meshes++;
      const g = m.geometry;
      if (m.isMesh) triangles += (g.index ? g.index.count : g.getAttribute('position').count) / 3;
      const list = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of list) {
        materials.add(mat);
        for (const v of Object.values(mat)) if (v && (v as THREE.Texture).isTexture) textures.add(v as THREE.Texture);
      }
    }
    for (const c of o.children) visit(c);
  };
  visit(root);
  return { meshes, triangles: Math.round(triangles), materials: materials.size, textures: textures.size };
}
