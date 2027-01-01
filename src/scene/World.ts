import * as THREE from 'three';
import type { Quality } from '../core/schedule/types';
import type { RoomId } from '../core/activities/types';
import { dimByCurtains, type SkyState } from '../core/sky';
import { ANCHOR_DEFS, P_ECOLE, P_EGLISE, type AnchorDef } from '../core/nav/layout';
import type { Route } from '../core/director/machine';
import { Animator } from '../anim/Animator';
import { Hopper } from '../anim/Hopper';
import { createBunny, createCopain, createMaitresse, createMaman, createPapa, type CritterRig } from '../characters/rig';
import { CameraRig, type FreeRect } from './CameraRig';
import type { Shot, V3 } from './contracts';
import { createRenderer } from './createRenderer';
import { Director, type AnchorInfo, type DirectorState, type SetTargetOptions } from './Director';
import { createEnvironment, type Environment } from './env/Environment';
import { createFx, type Fx } from './fx/Fx';
import { createHouse, type House } from './house/House';
import { disposeMaterials } from './materials';
import { P_VOITURE, ROUTE_ANCHORS, ROUTE_PORTIERE, ROUTE_SHOTS, SAUT } from './route/layout';
import { createRoute, type RouteSet } from './route/Route';
import type { Target } from './staging';
import { createVillage, type Village } from './village/Village';

/**
 * LE MONDE 3D : maison, village, ciel, lumières, particules, caméra et le lapin avec son
 * metteur en scène. L'app lui donne une cible (staging.targetAt) et l'heure ; il s'occupe du reste.
 *
 *   const world = createWorld(canvas, { quality: 'auto' });
 *   world.setTarget(targetAt(planning, resolved, now), { snap: true });
 *   world.tick(now, resolved.progress, sky);      // 1 fois par seconde
 *   world.frame(dt, now);                         // à chaque image (rendu compris)
 */

export interface WorldOptions {
  quality: Quality;
  /** Plafond du rapport de pixels (debug ?dpr=). */
  dpr?: number | null;
  seed?: number;
  /** Réutiliser un renderer (redémarrage doux sans perdre le contexte WebGL). */
  renderer?: THREE.WebGLRenderer;
}

export interface RenderStats {
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
}

export interface World {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: CameraRig;
  readonly rig: CritterRig;
  readonly director: Director;
  setTarget(t: Target, opts?: SetTargetOptions): void;
  /** 1 Hz : ciel, lumières de la pièce, progression du créneau. */
  tick(now: Date, progress: number, sky: SkyState): void;
  /** À chaque image : animation puis rendu. */
  frame(dt: number, now: Date): void;
  /** Taille du canvas (px CSS) et zone libre laissée par l'interface. */
  setLayout(w: number, h: number, free?: FreeRect): void;
  /** Le lapin est-il sous ce point (px CSS, relatif au canvas) ? */
  hitBunny(x: number, y: number): boolean;
  /** Position à l'écran (px CSS, relatif au canvas) du ventre du lapin (tests). */
  bunnyOnScreen(): { x: number; y: number };
  /** Plan de caméra imposé (debug ?camera=). */
  forceShot(name: string): boolean;
  setQuality(q: Quality): void;
  /** Fige l'animation à l'instant t du clip en cours (captures reproductibles, ?clipTime=). */
  freezeAt(t: number | null): void;
  shotNames(): string[];
  state(): DirectorState;
  stats(): RenderStats;
  /** Libère tout (sauf le renderer s'il a été fourni). */
  dispose(): void;
}

/** Point au sol devant une assise du village (pas de données d'approche là-bas). */
function frontOf(pos: V3, rotY: number, seated: boolean): V3 {
  if (!seated) return [pos[0], pos[1], pos[2]];
  return [pos[0] + Math.sin(rotY) * 0.5, Math.max(0, pos[1] - 0.5), pos[2] + Math.cos(rotY) * 0.5];
}

/** Lampe du soir : hauteur au-dessus de l'ancre du lapin (unités monde). */
const KEY_LAMP_UP = 1.6;
/**
 * Pièces où la lampe du soir suit le lapin : avancée vers la caméra, et hauteur maximale si elle diffère
 * de la règle générale. Dans la cuisine elle recule, pour ne brûler ni la table ni Papa et Maman au dîner.
 * La salle de bain, petite, garde son plafonnier (un mur trop proche brûlerait l'image).
 */
const KEY_LAMP_ROOMS: Partial<Record<RoomId, { front: number; max?: number }>> = {
  cuisine: { front: 2.4, max: 2.15 },
  chambre: { front: 1.5 },
  salon: { front: 1.5 },
  entree: { front: 1.5 },
};

export function createWorld(canvas: HTMLCanvasElement, opts: WorldOptions): World {
  const ownRenderer = !opts.renderer;
  const renderer = opts.renderer ?? createRenderer(canvas, { quality: opts.quality, maxDpr: opts.dpr ?? undefined });
  const scene = new THREE.Scene();
  scene.name = 'monde';

  const house: House = createHouse();
  scene.add(house.group);
  const village: Village = createVillage();
  scene.add(village.group);
  const sortie: RouteSet = createRoute();
  scene.add(sortie.group);
  const env: Environment = createEnvironment(scene);
  const fx: Fx = createFx(scene);
  const camera = new CameraRig();

  const rig = createBunny({ outline: opts.quality !== 'eco' });
  scene.add(rig.root);
  const animator = new Animator(rig, { props: house.props, seed: opts.seed ?? 1 });
  const hopper = new Hopper(rig, animator);

  // ── Ancres (maison + jardin + village) ──
  const anchors = new Map<string, AnchorInfo>();
  for (const [id, d] of Object.entries(ANCHOR_DEFS) as [string, AnchorDef][]) {
    anchors.set(id, {
      id,
      pos: d.pos,
      rotY: d.rotY,
      rotX: d.rotX ?? 0,
      room: d.room,
      posture: d.posture,
      standPos: d.approaches[0]?.standPos ?? d.pos,
      parent: d.parent,
      leap: d.leap,
      nav: true,
    });
  }
  // Portillon du jardin (départ du chemin de l'église).
  anchors.set('jar.portillon', {
    id: 'jar.portillon',
    pos: [14.2, 0, 0.5],
    rotY: Math.PI / 2,
    rotX: 0,
    room: 'jardin',
    posture: 'stand',
    standPos: [14.2, 0, 0.5],
    nav: true,
  });
  for (const [id, a] of Object.entries(village.anchors)) {
    const seated = a.posture !== 'stand' && a.posture !== 'sitFloor';
    anchors.set(id, { id, pos: a.pos, rotY: a.rotY, rotX: 0, room: a.room, posture: a.posture, standPos: frontOf(a.pos, a.rotY, seated), nav: false });
  }

  // Sorties en voiture : au volant, il est attaché à la caisse et la suit.
  for (const [id, a] of Object.entries(ROUTE_ANCHORS)) {
    const assis = a.posture === 'sit';
    anchors.set(id, {
      id, pos: a.pos, rotY: a.rotY, rotX: 0, room: a.room, posture: a.posture, nav: false,
      standPos: assis ? ROUTE_PORTIERE : a.pos,
      ...(assis ? { parent: 'voiture', leap: SAUT } : {}),
    });
  }

  const shots: Record<string, Shot> = { ...ROUTE_SHOTS, ...village.shots, ...house.shots };
  const parts: Record<string, THREE.Object3D> = { ...sortie.parts, ...village.parts, ...house.parts };
  const routes: Record<Route, readonly V3[]> = {
    ecole: village.paths.ecole.length ? village.paths.ecole : P_ECOLE,
    eglise: village.paths.eglise.length ? village.paths.eglise : P_EGLISE,
    voiture: P_VOITURE,
  };

  const extras: CritterRig[] = [];
  const director = new Director({
    scene,
    rig,
    animator,
    hopper,
    camera,
    fx,
    props: house.props,
    parts,
    anchor: (id) => anchors.get(id) ?? null,
    shot: (id) => shots[id] ?? null,
    route: (r) => routes[r],
    village: {
      setGate: (v) => village.setGate(v),
      ringBell: (s) => village.ringBell(s),
      setCandle: (v) => village.setCandle(v),
      setChurchDoor: (v) => village.setChurchDoor(v),
    },
    sortie,
    makeExtra: (who) => {
      const outline = opts.quality !== 'eco';
      const r =
        who === 'maman' ? createMaman({ outline })
        : who === 'papa' ? createPapa({ outline })
        : who === 'maitresse' ? createMaitresse({ outline })
        : createCopain(who, { outline });
      extras.push(r);
      return { rig: r, animator: new Animator(r, { seed: (opts.seed ?? 1) + extras.length }) };
    },
  });

  let lastSky: SkyState | null = null;
  let lastRoom: string | null | undefined;
  let forced: Shot | null = null;
  let frozenAt: number | null = null;

  // Lampe du soir à la maison : elle éclaire le lapin de face, un peu au-dessus de sa tête, depuis son
  // ancre (la suspension de la cuisine, juste au-dessus de sa tête, le surexposait ; l'armoire, loin du
  // plafonnier de la chambre, le laissait dans l'ombre). La nuit, la veilleuse reste à sa place.
  const keyLamp: V3 = [0, 0, 0];
  const houseFocus = (room: RoomId | null): ReturnType<House['focus']> => {
    const f = house.focus(room);
    const id = director.state().anchor;
    const a = id ? anchors.get(id) : undefined;
    const reglage = room ? KEY_LAMP_ROOMS[room] : undefined;
    if (!f.lampPos || !a || a.room !== room || !reglage) return f;
    keyLamp[0] = a.pos[0];
    // Jamais collée au plafond (tache claire) : au plus à la hauteur de la lampe de la pièce, moins 0,3.
    keyLamp[1] = Math.min(a.pos[1] + KEY_LAMP_UP, reglage.max ?? f.lampPos[1] - 0.3);
    keyLamp[2] = a.pos[2] + reglage.front;
    return { lampPos: keyLamp, nightLightPos: f.nightLightPos };
  };

  const isAway = (room: RoomId | null): room is RoomId => room !== null && (room.startsWith('ecole') || room === 'eglise');

  const applyLights = (sky: SkyState): void => {
    const room = director.currentRoom();
    let s = sky;
    if (nap > 0) {
      napSky ??= { ...sky };
      s = dimByCurtains(sky, nap, napSky);
    }
    env.applySky(s, room === 'route' ? sortie.focus : isAway(room) ? village.focus(room) : houseFocus(room));
  };

  const applySky = (sky: SkyState): void => {
    const room = director.currentRoom();
    // Au village, la lampe mobile se place dans la classe, la cantine ou l'église.
    const away = isAway(room);
    house.applySky(sky, away || room === 'route' ? null : room);
    sortie.applySky(sky);
    applyLights(sky);
    village.applySky(sky, away ? room : null);
    lastRoom = room;
  };

  // Sieste : en plein jour, la chambre s'assombrit d'autant que les rideaux sont tirés (fondu doux).
  const CURTAIN_CLOSED = 2.1;
  const NAP_FADE_PER_S = 0.8;
  let nap = 0;
  /** Placement direct (rechargement, saut d'heure) : pas de fondu. */
  let napNow = true;
  let napSky: SkyState | null = null;
  const updateNap = (dt: number): void => {
    const x = director.napping ? (parts.rideauG?.scale.x ?? 1) : 1;
    const goal = Math.min(1, Math.max(0, (x - 1) / (CURTAIN_CLOSED - 1)));
    if (!lastSky) return;
    const step = napNow ? 1 : NAP_FADE_PER_S * dt;
    napNow = false;
    if (nap === goal) return;
    nap = goal > nap ? Math.min(goal, nap + step) : Math.max(goal, nap - step);
    applyLights(lastSky);
  };

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const sphere = new THREE.Sphere();
  let viewW = 1;
  let viewH = 1;

  return {
    renderer,
    scene,
    camera,
    rig,
    director,
    setTarget(t, o) {
      director.setTarget(t, o);
      if (!director.busy) napNow = true;
      if (forced) camera.snapTo(forced);
    },
    tick(now, progress, sky) {
      director.setProgress(progress);
      lastSky = sky;
      applySky(sky);
      void now;
    },
    frame(dt, now) {
      if (frozenAt === null) director.update(dt);
      else {
        director.update(0);
        animator.setClipTime(frozenAt);
      }
      if (forced && !camera.isMoving && camera.currentShot !== forced) camera.snapTo(forced);
      // Changement de pièce pendant un trajet : la lampe suit le lapin.
      if (lastSky && director.busy) {
        const room = director.currentRoom();
        if (room !== lastRoom && room !== null) applySky(lastSky);
      }
      updateNap(dt);
      fx.update(dt);
      house.update(dt, now);
      village.update(dt, now);
      sortie.update(dt);
      camera.update(dt);
      env.update(dt, camera.camera, camera.focusDistance);
      renderer.render(scene, camera.camera);
    },
    setLayout(w, h, free) {
      viewW = w;
      viewH = h;
      renderer.setSize(w, h, false);
      camera.setViewport(w, h, free);
    },
    hitBunny(x, y) {
      ndc.set((x / Math.max(1, viewW)) * 2 - 1, -(y / Math.max(1, viewH)) * 2 + 1);
      raycaster.setFromCamera(ndc, camera.camera);
      sphere.center.copy(rig.bounds.center);
      rig.root.localToWorld(sphere.center);
      sphere.radius = rig.bounds.radius * 1.15;
      return raycaster.ray.intersectsSphere(sphere);
    },
    bunnyOnScreen() {
      const p = rig.root.localToWorld(new THREE.Vector3(0, 0.55, 0)).project(camera.camera);
      return { x: ((p.x + 1) / 2) * viewW, y: ((1 - p.y) / 2) * viewH };
    },
    forceShot(name) {
      const s = shots[name];
      if (!s) return false;
      forced = s;
      camera.snapTo(s);
      return true;
    },
    setQuality(q) {
      rig.setOutline(q !== 'eco');
      for (const r of extras) r.setOutline(q !== 'eco');
    },
    freezeAt(t) {
      frozenAt = t;
    },
    shotNames: () => Object.keys(shots),
    state: () => director.state(),
    stats() {
      const i = renderer.info;
      return { calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures };
    },
    dispose() {
      hopper.stop();
      animator.dispose();
      rig.dispose();
      for (const r of extras) r.dispose();
      fx.dispose();
      env.dispose();
      village.dispose();
      sortie.dispose();
      house.dispose();
      house.props.dispose();
      disposeMaterials();
      scene.clear();
      renderer.renderLists.dispose();
      if (ownRenderer) renderer.dispose();
    },
  };
}
