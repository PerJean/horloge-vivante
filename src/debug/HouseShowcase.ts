import * as THREE from 'three';
import { activity } from '../core/activities/registry';
import { ANCHOR_DEFS } from '../core/nav/layout';
import { defaultPlanning } from '../core/schedule/defaults';
import { resolveAt } from '../core/schedule/resolve';
import { skyAt } from '../core/sky';
import type { RoomId } from '../core/activities/types';
import { CameraRig, type FreeRect } from '../scene/CameraRig';
import { allCachedMaterials } from '../scene/materials';
import { createRenderer } from '../scene/createRenderer';
import { createEnvironment } from '../scene/env/Environment';
import { createFx, type FxKind } from '../scene/fx/Fx';
import { createHouse } from '../scene/house/House';
import type { DebugParams } from './params';

/**
 * Vitrine de la maison (?dev=house) :
 *   &shot=NOM          plan de caméra (défaut MAISON)
 *   &at=2027-01-11T20:05   heure simulée (le ciel suit le planning par défaut)
 *   &anchor=ID         capsule grise de 1,15 u + 2 oreilles posée à l'ancre (échelle)
 *   &info=1            draw calls / triangles / matériaux / textures (console, préfixe [info])
 *   &props=all         montre tous les objets à leur place (même ceux rangés)
 *   &fx=vapeur|mousse|zzz|etincelle|pouf|bulles   quelques particules à l'ancre
 *   &free=x,y,w,h      zone libre en fractions de l'écran (simule l'interface), ex. 0,0,0.7,1
 *   &anim=1            boucle d'animation (sinon une seule image)
 *   &goto=NOM          transition animée depuis &shot vers ce plan (avec &anim=1)
 */
export function run(canvas: HTMLCanvasElement, params: DebugParams): void {
  const q = new URLSearchParams(location.search);
  const renderer = createRenderer(canvas, { quality: 'belle', maxDpr: params.dpr ?? 1.5 });
  const scene = new THREE.Scene();
  const house = createHouse();
  scene.add(house.group);
  const env = createEnvironment(scene);
  const fx = createFx(scene);
  const rig = new CameraRig();

  const date = params.start ?? new Date();
  const planning = defaultPlanning();
  const sky = skyAt(planning, date);
  const current = resolveAt(planning, date).current;
  const anchorId = q.get('anchor');
  const anchorDef = anchorId ? (ANCHOR_DEFS as Record<string, (typeof ANCHOR_DEFS)[keyof typeof ANCHOR_DEFS]>)[anchorId] : undefined;
  const shotName = q.get('shot') ?? 'MAISON';
  const shot = house.shots[shotName] ?? house.shots.MAISON;
  if (!shot) throw new Error('plan inconnu');
  const room: RoomId | null = anchorDef?.room ?? roomOfShot(shotName) ?? activity(current.activity).piece;
  house.applySky(sky, room);
  env.applySky(sky, house.focus(room));
  rig.breath = sky.night > 0.8 ? 0.5 : 1;

  if (q.get('props') === 'all') {
    for (const n of house.props.names()) {
      const o = house.props.get(n);
      if (o) o.visible = true;
    }
  }

  // capsule d'échelle (1,15 u) + oreilles (gauche pliée) + museau (pour voir le cap)
  if (anchorDef) {
    const g = new THREE.Group();
    const mat = new THREE.MeshToonMaterial({ color: '#A8A4AE' });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.59, 4, 12), mat);
    body.position.y = 0.575;
    const earR = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.36, 3, 8), mat);
    earR.position.set(0.12, 1.35, -0.02);
    earR.rotation.z = -0.15;
    const earL = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.2, 3, 8), mat);
    earL.position.set(-0.13, 1.27, 0.02);
    earL.rotation.set(0.5, 0, 0.2);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshToonMaterial({ color: '#E98AA0' }));
    nose.position.set(0, 0.95, 0.27);
    g.add(body, earR, earL, nose);
    g.position.set(anchorDef.pos[0], anchorDef.pos[1], anchorDef.pos[2]);
    g.rotation.order = 'YXZ';
    g.rotation.y = anchorDef.rotY;
    g.rotation.x = anchorDef.rotX ?? 0;
    scene.add(g);
  }

  const fxKind = q.get('fx') as FxKind | null;
  const fxAt = new THREE.Vector3();
  if (anchorDef) fxAt.set(anchorDef.pos[0], anchorDef.pos[1] + 1.0, anchorDef.pos[2] + 0.2);
  else fxAt.set(shot.center[0], shot.center[1], shot.center[2]);

  const freeRect = (w: number, h: number): FreeRect => {
    const f = (q.get('free') ?? '').split(',').map(Number);
    if (f.length === 4 && f.every((v) => Number.isFinite(v))) {
      return { x: (f[0] as number) * w, y: (f[1] as number) * h, w: (f[2] as number) * w, h: (f[3] as number) * h };
    }
    return { x: 0, y: 0, w, h };
  };
  const resize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    rig.setViewport(w, h, freeRect(w, h));
  };
  resize();
  window.addEventListener('resize', resize);
  rig.snapTo(shot);
  const gotoName = q.get('goto');
  const gotoShot = gotoName ? house.shots[gotoName] : undefined;
  if (gotoShot) rig.goTo(gotoShot);

  const frame = (dt: number, now: Date) => {
    if (fxKind) fx.emit(fxKind, fxAt);
    fx.update(dt);
    house.update(dt, now);
    rig.update(dt);
    env.update(dt, rig.camera, rig.focusDistance);
    renderer.render(scene, rig.camera);
  };

  // pré-chauffage des particules pour la capture figée
  if (fxKind) for (let i = 0; i < 40; i++) frame(0.05, date);
  frame(0, date);

  if (q.get('info') === '1') {
    const i = renderer.info;
    const s = house.stats();
    console.warn(
      `[info] plan=${shotName} drawCalls=${i.render.calls} triangles=${i.render.triangles} ` +
        `programmes=${i.programs?.length ?? 0} textures=${i.memory.textures} geometries=${i.memory.geometries} ` +
        `materiauxCache=${allCachedMaterials().length} maison: maillages=${s.meshes} triangles=${s.triangles} materiaux=${s.materials} textures=${s.textures}`,
    );
  }
  window.__ready = true;

  if (q.get('anim') === '1') {
    let last = performance.now();
    const t0 = date.getTime();
    const start = last;
    const loop = (t: number) => {
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t;
      frame(dt, new Date(t0 + (t - start)));
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
}

function roomOfShot(name: string): RoomId | null {
  if (name.startsWith('ENTREE')) return 'entree';
  if (name.startsWith('CUISINE')) return 'cuisine';
  if (name.startsWith('SALON')) return 'salon';
  if (name.startsWith('SDB')) return 'sdb';
  if (name.startsWith('CHAMBRE') || name === 'NUIT') return 'chambre';
  if (name.startsWith('JARDIN')) return 'jardin';
  return null;
}
