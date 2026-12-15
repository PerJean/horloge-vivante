import * as THREE from 'three';
import { createRenderer } from '../scene/createRenderer';
import { type FreeRect, shotDistance, shotPosition } from '../scene/CameraRig';
import { computeFreeRect, type Rect } from '../ui/hudModel';
import { MeshBuilder } from '../scene/MeshBuilder';
import { vertexToon } from '../scene/materials';
import type { RoomId } from '../core/activities/types';
import type { Anchor, Shot } from '../scene/contracts';
import { createVillage } from '../scene/village/Village';
import { skyAt } from '../core/sky';
import { defaultPlanning } from '../core/schedule/defaults';
import { parseParams } from './params';

/**
 * Vitrine du village (village-dev.html) : île d'herbe simple + maison « placeholder » crème (ou la vraie
 * maison avec &house=1), école + église + chemins, ciel de core/sky.ts. Paramètres : voir village-dev.html.
 * Le bandeau indique la hauteur à l'écran du lapin principal du plan (fraction de la hauteur de l'image).
 * Signale la fin du rendu avec window.__ready = true.
 */

const q = new URLSearchParams(location.search);
const params = parseParams(location.search);
const now = params.start ?? new Date();
const shotName = q.get('shot') ?? 'ILE';
const capsMode = q.get('capsules'); // '1' = pièce du plan, 'all' = toutes les ancres
/** '1' = HUD réel (horloge, bulle, badge : zone libre de ui/hudModel) ; 'droite' = 30 % de la largeur réservés à droite. */
const uiMode = q.get('ui');
const realHouse = q.get('house') === '1';

const canvas = document.getElementById('scene') as HTMLCanvasElement;
const info = document.getElementById('info') as HTMLDivElement;
if (q.get('info') === '0') info.style.display = 'none';

const renderer = createRenderer(canvas, { quality: 'belle' });
const scene = new THREE.Scene();
const sky = skyAt(defaultPlanning(), now);

// ── Ciel : dôme en dégradé (horizon → haut) ──
{
  const g = new THREE.SphereGeometry(300, 24, 12);
  const pos = g.getAttribute('position');
  const cols = new Float32Array(pos.count * 3);
  const top = new THREE.Color(sky.top);
  const hor = new THREE.Color(sky.horizon);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.max(0, pos.getY(i) / 300 / 0.6));
    c.copy(hor).lerp(top, Math.pow(t, 0.7));
    cols[i * 3] = c.r;
    cols[i * 3 + 1] = c.g;
    cols[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const dome = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  dome.renderOrder = -10;
  scene.add(dome);
}
scene.background = new THREE.Color(sky.horizon);

// ── Lumières (comme env/DayNight : hémisphère + directionnelle depuis (5, 8, 6)) ──
const hemi = new THREE.HemisphereLight(new THREE.Color('#DDF0FF').lerp(new THREE.Color(sky.top), 0.25), new THREE.Color('#CBB89A'), sky.hemi);
scene.add(hemi);
const sun = new THREE.DirectionalLight(new THREE.Color(sky.sunColor), sky.sunIntensity);
sun.position.set(5, 8, 6);
scene.add(sun);

/** Île d'herbe simple + maison placeholder + amorces des chemins (copiées de house/island.ts et garden.ts). */
function placeholderIsland(): void {
  const mb = new MeshBuilder();
  mb.cylinder(1, 1, 1, '#7A5236', { pos: [0, -0.52, 0], scale: [36, 1, 15] }, 48);
  mb.disc(1, '#A6D785', { pos: [0, -0.01, 0], scale: [36, 1, 15] }, 48);
  for (const [x, z, r] of [[-14, -8, 3], [9, 8, 2.5], [-30, 4, 2], [32, -2, 2.4], [2, -10, 3.5]] as const) {
    mb.disc(r, '#9CCF7C', { pos: [x, -0.006, z], scale: [1.6, 1, 1] }, 16);
  }
  // jardin (zone de la maison) en vert plus clair, avec le portillon
  mb.box(7.9, 0.01, 7.5, '#B1DE90', { pos: [10.25, -0.004, -0.25] });
  for (const z of [-0.05, 1.05]) mb.box(0.12, 0.85, 0.12, '#FFFFFF', { pos: [14.2, 0.425, z] });
  // maison placeholder : boîte crème + toit tuiles + porte d'entrée
  mb.box(12.3, 5.6, 4.15, '#F6E7CF', { pos: [0, 2.8, -0.075] });
  const roof = new THREE.Shape([new THREE.Vector2(-6.6, 5.35), new THREE.Vector2(6.6, 5.35), new THREE.Vector2(0, 8.65)]);
  mb.extrude(roof, 5.05, '#D9786A', { pos: [0, 0, -2.6] });
  mb.box(0.92, 1.7, 0.1, '#5FB3A9', { pos: [-6.2, 0.85, -0.3], rot: [0, Math.PI / 2, 0] });
  mb.box(0.1, 1.9, 1.1, '#FFF8EE', { pos: [6.2, 0.95, -0.6] });
  // amorces de dalles (les mêmes positions que la vraie maison)
  const amorces: [number, number][] = [
    [-6.75, -0.25], [-7.45, 0.3], [-8.2, 0.95], [-9.0, 1.3], [-9.85, 1.5], [-10.7, 1.65], [-11.5, 1.75],
    [7.7, -0.35], [8.5, -0.2], [9.3, -0.2], [10.1, -0.28], [10.9, -0.42], [11.7, -0.48], [12.5, -0.45], [13.3, -0.25], [13.85, 0.2], [14.6, 0.5],
    [15.4, 0.35], [16.15, 0.0], [16.9, -0.35],
  ];
  for (const [x, z] of amorces) mb.cylinder(0.33, 0.33, 0.04, '#E8DCC8', { pos: [x, 0, z], rot: [0, x * 1.3, 0] }, 7);
  scene.add(mb.mesh(vertexToon('vitrine:ile')));
}

// ── Le village ──
const village = createVillage();
scene.add(village.group);
/** Pièce du plan (lueur plus forte, lumière ponctuelle sur sa lampe le soir, comme env/Environment). */
const SHOT_ROOM: Record<string, RoomId> = {
  ECOLE_CLASSE: 'ecole_classe',
  ECOLE_CANTINE: 'ecole_cantine',
  ECOLE_COUR: 'ecole_cour',
  ECOLE_DEHORS: 'ecole_cour',
  EGLISE: 'eglise',
  EGLISE_BANC: 'eglise',
  EGLISE_CIERGES: 'eglise',
  EGLISE_DEHORS: 'eglise',
};
const focusRoom = SHOT_ROOM[shotName] ?? null;
village.applySky(sky, focusRoom);
{
  const f = village.focus(focusRoom);
  if (f.lampPos && sky.lamps > 0) {
    const lamp = new THREE.PointLight('#FFC27A', 7 * Math.min(1, sky.lamps), 6, 2);
    lamp.position.set(...f.lampPos);
    scene.add(lamp);
  }
}
const gate = q.get('gate');
if (gate !== null) village.setGate(Number(gate));
if (q.get('bell') === '1') village.ringBell(30);
const candle = q.get('candle');
if (candle !== null) village.setCandle(Number(candle));
village.update(0, now);

// ── Capsules d'échelle (1,15 u + oreilles ; nez = cap) ──
const MAIN = /^(eco\.(pupitre|cantine|cour|portail|marelle|toboggan|toboggan_bas)|egl\.(banc|cierges|porte|parvis))$/;
function capsule(a: Anchor, name: string): THREE.Object3D {
  const big = /papa/.test(name) ? 1.35 : /maman|maitresse/.test(name) ? 1.3 : 1;
  const sitting = a.posture === 'sit' || a.posture === 'stool';
  const fur = MAIN.test(name) ? '#A8A4AE' : /copain1|cour_copain1/.test(name) ? '#F0DCC0' : /copain2|cour_copain2/.test(name) ? '#E8894A' : '#C9C4CC';
  const mb = new MeshBuilder();
  const h = sitting ? 0.85 : 1.15;
  const r = 0.28;
  const fwd = sitting ? 0.06 : 0;
  mb.capsule(r, h - 2 * r, fur, { pos: [0, h / 2, fwd] }, 4, 10);
  for (const s of [-1, 1]) mb.capsule(0.06, 0.32, fur, { pos: [s * 0.12, h + 0.2, fwd - 0.02], rot: [0, 0, -s * 0.15] }, 3, 6);
  mb.sphere(0.07, '#E98AA0', { pos: [0, h - 0.3, fwd + r + 0.02] }, 8, 6); // nez : indique le cap
  for (const s of [-1, 1]) mb.sphere(0.035, '#3E3A48', { pos: [s * 0.1, h - 0.18, fwd + r - 0.02] }, 6, 4); // yeux
  if (sitting) mb.sphere(0.1, fur, { pos: [0, 0.05, 0.3], scale: [2.2, 0.8, 1.3] }, 8, 6); // genoux vers l'avant
  const m = mb.mesh(vertexToon('vitrine:capsule'));
  m.position.set(...a.pos);
  m.rotation.y = a.rotY;
  m.scale.setScalar(big);
  m.name = `capsule:${name}`;
  return m;
}

const MAIN_OF: Record<string, string> = {
  ECOLE_CLASSE: 'eco.pupitre',
  ECOLE_CANTINE: 'eco.cantine',
  ECOLE_COUR: 'eco.cour',
  ECOLE_DEHORS: 'eco.portail',
  EGLISE: 'egl.banc',
  EGLISE_BANC: 'egl.banc',
  EGLISE_CIERGES: 'egl.cierges',
  EGLISE_DEHORS: 'egl.parvis',
};
/** Qui est présent dans chaque plan (comme dans l'application : le lapin, et les copains / parents de la scène). */
const CAST: Record<string, RegExp> = {
  ECOLE_CLASSE: /^eco\.(pupitre|copain\d|maitresse)$/,
  ECOLE_CANTINE: /^eco\.cantine(_copain\d)?$/,
  ECOLE_COUR: /^eco\.(cour|cour_copain\d)$/,
  ECOLE_DEHORS: /^eco\.(portail|cour_copain\d)$/,
  EGLISE: /^egl\.(banc|papa|maman)$/,
  EGLISE_BANC: /^egl\.(banc|papa|maman)$/,
  EGLISE_CIERGES: /^egl\.cierges(_maman)?$/,
  EGLISE_DEHORS: /^egl\.parvis$/,
};
const capsules: Record<string, THREE.Object3D> = {};
if (capsMode) {
  for (const [k, a] of Object.entries(village.anchors)) {
    if (capsMode !== 'all' && !CAST[shotName]?.test(k)) continue;
    capsules[k] = capsule(a, k);
    scene.add(capsules[k]);
  }
  // chemins : un lapin au tiers du trajet
  const path = shotName === 'CHEMIN_ECOLE' ? village.paths.ecole : shotName === 'CHEMIN_EGLISE' ? village.paths.eglise : null;
  if (path) {
    const i = Math.floor(path.length * 0.45);
    const p = path[i] as [number, number, number];
    const nxt = path[i + 1] as [number, number, number];
    const walker = capsule({ pos: p, rotY: Math.atan2(nxt[0] - p[0], nxt[2] - p[2]), room: 'jardin', posture: 'stand' }, 'eco.cour');
    capsules.walker = walker;
    scene.add(walker);
  }
}
// Points des chemins (débogage)
if (q.get('dots') === '1') {
  const mb = new MeshBuilder();
  for (const [k, pts] of Object.entries(village.paths)) {
    for (const p of pts) mb.sphere(0.06, k === 'ecole' ? '#E8574B' : '#7FA7E0', { pos: [p[0], p[1] + 0.08, p[2]] }, 6, 4);
  }
  scene.add(mb.mesh(vertexToon('vitrine:points')));
}

// ── Caméra : même calcul de cadrage que CameraRig (shotDistance, shotPosition, setViewOffset) ──
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 400);
const WIDE: Shot = { center: [1.5, 3, -4], w: 66, h: 24, yaw: 0, pitch: 18 };
const shots: Record<string, Shot> = { ILE: WIDE, ...village.shots };
const shot = shots[shotName] ?? WIDE;

/**
 * Widgets du HUD comme dans ui/hud.css (paysage : horloge en bas à gauche, bulle en bas à droite, badge en
 * haut au centre ; portrait : horloge et bulle partagent la bande du bas). Mêmes tailles que les tests du HUD.
 */
function hudWidgets(W: number, H: number): { clock: Rect; bubble: Rect; badge: Rect } {
  const vmin = Math.min(W, H) / 100;
  const clamp = (a: number, v: number, b: number): number => Math.min(b, Math.max(a, v));
  const m = Math.max(16, 2.5 * vmin);
  const portrait = H > W;
  const c = portrait ? clamp(200, 44 * vmin, 400) : clamp(200, 40 * vmin, 380);
  const bw = portrait ? clamp(220, W - c - 3 * m, 420) : clamp(260, 44 * vmin, 420);
  const bh = bw * 0.51;
  const badgeH = clamp(68, 12 * vmin, 112);
  return {
    clock: { x: m, y: H - m - c, w: c, h: c },
    bubble: { x: W - m - bw, y: H - m - bh, w: bw, h: bh },
    badge: { x: W / 2 - badgeH * 1.3, y: 30, w: badgeH * 2.6, h: badgeH },
  };
}

/** Calque de débogage : widgets du HUD (gris) et zone libre (pointillés). */
const overlay = document.createElement('div');
overlay.style.cssText = 'position:fixed;inset:0;pointer-events:none';
document.body.appendChild(overlay);
function drawRect(r: Rect, css: string): void {
  const d = document.createElement('div');
  d.style.cssText = `position:absolute;left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px;${css}`;
  overlay.appendChild(d);
}

let free: FreeRect = { x: 0, y: 0, w: 1, h: 1 };

function frame(): void {
  const W = window.innerWidth;
  const H = window.innerHeight;
  renderer.setSize(W, H, false);
  camera.aspect = W / H;
  overlay.replaceChildren();
  if (uiMode === '1') {
    const wg = hudWidgets(W, H);
    free = computeFreeRect({ w: W, h: H }, wg);
    for (const r of [wg.clock, wg.bubble, wg.badge]) drawRect(r, 'background:#FFF8EEb0;border-radius:24px;border:2px solid #3E3A4855');
    drawRect(free, 'border:2px dashed #3E3A4888;box-sizing:border-box');
  } else if (uiMode === 'droite') {
    free = { x: 0, y: 0, w: W * 0.7, h: H };
  } else {
    free = { x: 0, y: 0, w: W, h: H };
  }
  const d = shotDistance(shot, W, H, free);
  shotPosition(shot, d, camera.position);
  camera.lookAt(shot.center[0], shot.center[1], shot.center[2]);
  const dx = W / 2 - (free.x + free.w / 2);
  const dy = H / 2 - (free.y + free.h / 2);
  if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) camera.setViewOffset(W, H, dx, dy, W, H);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  scene.fog = new THREE.Fog(new THREE.Color(sky.horizon), d + 15, d + 100);
}

/** Hauteur à l'écran (fraction de H) du lapin principal du plan, pieds → bout des oreilles. */
function bunnyScreenHeight(): string {
  const main = capsules[MAIN_OF[shotName] ?? ''] ?? capsules.walker;
  if (!main) return '';
  const box = new THREE.Box3().setFromObject(main);
  const a = new THREE.Vector3(0, box.min.y, 0);
  const b = new THREE.Vector3(0, box.max.y, 0);
  main.getWorldPosition(a).setY(box.min.y);
  main.getWorldPosition(b).setY(box.max.y);
  a.project(camera);
  b.project(camera);
  // pixels : le lapin doit tenir dans la zone libre (hors des widgets du HUD)
  const W = window.innerWidth;
  const H = window.innerHeight;
  const xPx = ((a.x + 1) / 2) * W;
  const yTop = ((1 - b.y) / 2) * H;
  const yFoot = ((1 - a.y) / 2) * H;
  const inside = xPx > free.x && xPx < free.x + free.w && yTop > free.y && yFoot < free.y + free.h;
  const zone = uiMode ? ` · ${inside ? 'dans' : 'HORS de'} la zone libre (${((b.y - a.y) / 2 / (free.h / H)).toFixed(2)} de sa hauteur)` : '';
  return ` · lapin ${((b.y - a.y) / 2).toFixed(2)} H (centre ${(xPx / W).toFixed(2)}, ${((yTop + yFoot) / 2 / H).toFixed(2)})${zone}`;
}

async function start(): Promise<void> {
  let house: { update(dt: number, now: Date): void } | null = null;
  if (realHouse) {
    try {
      const mod = await import('../scene/house/House');
      const h = mod.createHouse();
      scene.add(h.group);
      h.applySky(sky, null);
      house = h;
    } catch (e) {
      console.warn('[vitrine] maison indisponible, placeholder', e);
      placeholderIsland();
    }
  } else {
    placeholderIsland();
  }
  frame();
  window.addEventListener('resize', () => {
    frame();
    renderer.render(scene, camera);
  });

  // Rendu (quelques images pour laisser vivre horloges, vitrail, flammes), puis signal de fin.
  let frames = 0;
  const t0 = performance.now();
  const loop = (): void => {
    const dt = 1 / 30;
    const tNow = new Date(now.getTime() + (performance.now() - t0));
    village.update(dt, params.freeze ? now : tNow);
    house?.update(dt, tNow);
    renderer.render(scene, camera);
    frames++;
    if (frames === 3) {
      const st = village.stats();
      info.textContent = `${shotName} · ${now.toLocaleString('fr-FR')} · ciel ${sky.phase} · ${renderer.info.render.calls} draw calls · ${renderer.info.render.triangles} triangles · ${Object.entries(st)
        .map(([k, v]) => `${k} ${v.triangles} tri / ${v.meshes} maillages`)
        .join(' · ')}${bunnyScreenHeight()}`;
      window.__ready = true;
    }
    requestAnimationFrame(loop);
  };
  loop();
}
void start();
