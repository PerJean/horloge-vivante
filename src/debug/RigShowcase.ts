import * as THREE from 'three';
import { OUTFIT_IDS, type OutfitId } from '../core/activities/types';
import { lyingRoot } from '../core/nav/layout';
import { createRenderer } from '../scene/createRenderer';
import { MeshBuilder } from '../scene/MeshBuilder';
import { vertexToon } from '../scene/materials';
import type { EyeMode, MouthMode, OutfitExtras, Posture, V3 } from '../scene/contracts';
import { createBunny, createCopain, createMaitresse, createMaman, createPapa, type CritterRig } from '../characters/rig';
import { EYE_MODES, MOUTH_MODES } from '../characters/face';
import { Animator } from '../anim/Animator';
import { CLIPS, getClip } from '../anim/clips';
import { POSES, type PoseName } from '../anim/poses';
import { placeAtAnchor } from '../anim/place';
import { createFallbackProps } from '../anim/fallbackProps';
import type { ClipDef, Pose } from '../anim/types';
import type { DebugParams } from './params';

/**
 * Vitrine du lapin (?dev=rig), fond crème neutre, éclairage « jour » de la maison (docs §9).
 *
 *   ?dev=rig                                   planche-contact (vues, tenues, poses, expressions, famille)
 *   ?dev=rig&pose=sit&outfit=pyjama&view=three  vue seule (view = front | three | side | back)
 *   ?dev=rig&clip=brushTeeth&clipTime=1.2       image figée d'un clip (sans clipTime : animé)
 *   ?dev=rig&cast=1                            la famille et les copains alignés
 *   ?dev=rig&editor=1                          éditeur de poses (lil-gui)
 * Options : who=bunny|maman|papa|souris|renard|maitresse, eyes=…, mouth=…, backpack=1, winter=1,
 *           summer=1, eco=1 (sans contour), zoom=face, yaw=<degrés>, anim=1 (animé).
 * window.__ready = true quand l'image est rendue.
 */

const BG = '#F6EEE3';
const CELL_BG = ['#F8F1E7', '#F3EADF'];
const VIEW_YAW: Record<string, number> = { front: 0, three: 35, side: 90, back: 180 };

type Who = 'bunny' | 'maman' | 'papa' | 'souris' | 'renard' | 'maitresse';

function makeCritter(who: Who, eco: boolean): CritterRig {
  const o = eco ? { outline: false } : {};
  switch (who) {
    case 'maman':
      return createMaman();
    case 'papa':
      return createPapa();
    case 'souris':
      return createCopain('souris');
    case 'renard':
      return createCopain('renard');
    case 'maitresse':
      return createMaitresse();
    default:
      return createBunny(o);
  }
}

// ───────────────────────────── Décor minimal ─────────────────────────────

const decorMat = (): THREE.Material => vertexToon('vitrine');

function chair(seat = 0.55): THREE.Mesh {
  const mb = new MeshBuilder();
  const wood = '#C8945F';
  mb.roundedBox(0.5, 0.06, 0.46, 0.02, wood, { pos: [0, seat - 0.03, 0] }, 1);
  mb.roundedBox(0.44, 0.045, 0.4, 0.02, '#F4A7B9', { pos: [0, seat + 0.012, 0.0] }, 1);
  for (const [x, z] of [[-0.2, -0.18], [0.2, -0.18], [-0.2, 0.18], [0.2, 0.18]] as const) {
    mb.cylinder(0.025, 0.025, seat - 0.05, wood, { pos: [x, (seat - 0.05) / 2, z] }, 8);
  }
  mb.roundedBox(0.5, 0.42, 0.05, 0.02, wood, { pos: [0, seat + 0.24, -0.22] }, 1);
  return mb.mesh(decorMat(), 'chaise');
}

function table(top = 0.72, z = 0.38): THREE.Mesh {
  const mb = new MeshBuilder();
  mb.cylinder(0.42, 0.42, 0.05, '#E9C89A', { pos: [0, top - 0.025, z] }, 28);
  mb.cylinder(0.43, 0.43, 0.015, '#FFFFFF', { pos: [0, top + 0.003, z] }, 28);
  mb.cylinder(0.05, 0.07, top - 0.05, '#C8945F', { pos: [0, (top - 0.05) / 2, z + 0.1] }, 10);
  return mb.mesh(decorMat(), 'table');
}

function stool(h = 0.25): THREE.Mesh {
  const mb = new MeshBuilder();
  mb.roundedBox(0.46, h, 0.42, 0.04, '#F2B84B', { pos: [0, h / 2, 0] }, 2);
  return mb.mesh(decorMat(), 'marchepied');
}

/** Lit (repère : matelas en y = 0,55, oreiller vers −z). */
function bed(): THREE.Mesh {
  const mb = new MeshBuilder();
  mb.roundedBox(1.2, 0.35, 1.9, 0.05, '#B9825A', { pos: [0, 0.2, 0] }, 2);
  mb.roundedBox(1.1, 0.14, 1.8, 0.06, '#FBF6EE', { pos: [0, 0.48, 0] }, 2);
  mb.roundedBox(1.2, 0.9, 0.08, 0.04, '#B9825A', { pos: [0, 0.45, -0.95] }, 2);
  // Oreiller incliné.
  mb.roundedBox(0.8, 0.16, 0.42, 0.08, '#FFFFFF', { pos: [0, 0.68, -0.68], rot: [0.75, 0, 0] }, 3);
  return mb.mesh(decorMat(), 'lit');
}

/** Couette (devant le lapin couché), à poser APRÈS le lapin. */
function duvet(): THREE.Mesh {
  const mb = new MeshBuilder();
  mb.roundedBox(1.12, 0.12, 1.05, 0.06, '#8FB0E0', { pos: [0, 0.6, 0.38] }, 3);
  mb.roundedBox(1.13, 0.125, 0.12, 0.06, '#FFFFFF', { pos: [0, 0.605, -0.13] }, 3);
  return mb.mesh(decorMat(), 'couette');
}

// ───────────────────────────── Mise en scène d'un personnage ─────────────────────────────

interface Subject {
  scene: THREE.Scene;
  rig: CritterRig;
  anim: Animator;
  /** Centre et taille du cadrage (monde). */
  center: THREE.Vector3;
  height: number;
  width: number;
  yaw: number;
  pitch: number;
  label: string;
}

function lights(scene: THREE.Scene): void {
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb8a898, 1.5));
  const sun = new THREE.DirectionalLight(0xfff6e6, 2.4);
  sun.position.set(5, 8, 6);
  scene.add(sun);
}

function poseClip(p: Pose, name = 'pose'): ClipDef {
  return { name, duration: 1, loop: true, keys: [{ t: 0, pose: p }] };
}

interface StageOpts {
  who?: Who;
  outfit?: OutfitId;
  extras?: OutfitExtras;
  pose?: PoseName;
  clip?: string;
  clipTime?: number;
  eyes?: EyeMode;
  mouth?: MouthMode;
  yaw?: number;
  pitch?: number;
  eco?: boolean;
  zoom?: 'body' | 'face';
  label?: string;
}

const POSTURE_OF: Partial<Record<string, Posture>> = {
  sit: 'sit',
  idle_sit: 'sit',
  eatSpoon: 'sit',
  sitFloor: 'sitFloor',
  idle_sitFloor: 'sitFloor',
  sitBed: 'sitBed',
  drowsy_sitBed: 'sitBed',
  lieBack: 'lieBack',
  sleep: 'lieBack',
  stool: 'stool',
  brushTeeth: 'stool',
  brushTeeth2min: 'stool',
};

function stage(o: StageOpts): Subject {
  const scene = new THREE.Scene();
  lights(scene);
  const rig = makeCritter(o.who ?? 'bunny', !!o.eco);
  rig.setOutfit(o.outfit ?? 'jour', o.extras);
  scene.add(rig.root);
  const anim = new Animator(rig, { seed: 7 });
  const key = o.clip ?? o.pose ?? 'stand';
  const posture = POSTURE_OF[key] ?? 'stand';
  const k = rig.params.scale;
  const center = new THREE.Vector3(0, 0.8 * k, 0);
  let height = 1.85 * k;
  let width = 1.1 * k;
  let pitch = o.pitch ?? 6;

  // Décor et placement selon la posture (convention core/nav/layout.ts).
  if (posture === 'sit') {
    scene.add(chair(0.55));
    placeAtAnchor(rig, { pos: [0, 0.55, 0], rotY: 0 });
    if (key === 'eatSpoon') {
      scene.add(table(0.72, 0.67));
      const b = createFallbackProps().get('bol');
      if (b) {
        b.position.set(-0.1, 0.735, 0.42);
        scene.add(b);
      }
    }
    center.set(0, 0.95, 0.05);
    height = 1.75;
  } else if (posture === 'stool') {
    scene.add(stool(0.25));
    placeAtAnchor(rig, { pos: [0, 0.25, 0], rotY: 0 });
    center.set(0, 1.0, 0);
    height = 1.85;
  } else if (posture === 'lieBack' || posture === 'sitBed') {
    scene.add(bed());
    if (posture === 'lieBack') {
      const head: V3 = [0, 0.9, -0.55];
      placeAtAnchor(rig, { pos: lyingRoot(head, -1.0), rotY: 0, rotX: -1.0 });
    } else {
      placeAtAnchor(rig, { pos: [0, 0.55, -0.45], rotY: 0, rotX: -0.15 });
    }
    scene.add(duvet());
    center.set(0, 0.85, -0.15);
    height = 1.45;
    width = 1.5;
    pitch = o.pitch ?? 22;
  } else if (posture === 'sitFloor') {
    center.set(0, 0.62, 0.1);
    height = 1.5;
  }
  if (o.zoom === 'face') {
    center.set(0, 0.84 * k + (posture === 'sit' ? 0.55 : 0), 0.1);
    height = 0.62 * k;
    width = 0.8 * k;
    pitch = o.pitch ?? 2;
  }

  const clip = o.clip ? getClip(o.clip) : null;
  if (clip) {
    anim.play(clip, { fade: 0 });
    anim.setClipTime(o.clipTime ?? 0);
  } else {
    anim.play(poseClip(POSES[o.pose ?? 'stand'] ?? {}), { fade: 0 });
    anim.setClipTime(0);
  }
  if (o.eyes) rig.setEyes(o.eyes);
  if (o.mouth) rig.setMouth(o.mouth);
  return { scene, rig, anim, center, height, width, yaw: o.yaw ?? 20, pitch, label: o.label ?? '' };
}

/** Caméra qui cadre (largeur w, hauteur h) autour de `center`, vue sous yaw/pitch (degrés). */
function frameCamera(cam: THREE.PerspectiveCamera, s: { center: THREE.Vector3; width: number; height: number; yaw: number; pitch: number }, aspect: number): void {
  const fov = 30;
  cam.fov = fov;
  cam.aspect = aspect;
  const t = Math.tan(THREE.MathUtils.degToRad(fov / 2));
  const d = 1.12 * Math.max(s.height / 2 / t, s.width / 2 / (t * aspect));
  const yaw = THREE.MathUtils.degToRad(s.yaw);
  const pitch = THREE.MathUtils.degToRad(s.pitch);
  cam.position.set(
    s.center.x + Math.sin(yaw) * Math.cos(pitch) * d,
    s.center.y + Math.sin(pitch) * d,
    s.center.z + Math.cos(yaw) * Math.cos(pitch) * d,
  );
  cam.near = Math.max(0.05, d - 6);
  cam.far = d + 6;
  cam.lookAt(s.center);
  cam.updateProjectionMatrix();
}

// ───────────────────────────── Distribution ─────────────────────────────

function castScene(eco: boolean): Subject {
  const scene = new THREE.Scene();
  lights(scene);
  const who: [Who, OutfitId, number][] = [
    ['maitresse', 'jour', -2.75],
    ['maman', 'jour', -1.55],
    ['bunny', 'jour', -0.4],
    ['papa', 'jour', 0.75],
    ['souris', 'jour', 1.85],
    ['renard', 'jour', 2.85],
  ];
  let first: { rig: CritterRig; anim: Animator } | null = null;
  for (const [w, outfit, x] of who) {
    const rig = makeCritter(w, eco);
    rig.setOutfit(outfit);
    rig.root.position.set(x, 0, w === 'bunny' ? 0.25 : 0);
    rig.root.rotation.y = -x * 0.08;
    scene.add(rig.root);
    const anim = new Animator(rig, { seed: 3 });
    anim.play(w === 'bunny' ? CLIPS.wave : poseClip({}), { fade: 0 });
    anim.setClipTime(w === 'bunny' ? 0.55 : 0);
    first ??= { rig, anim };
  }
  const f = first as { rig: CritterRig; anim: Animator };
  return { scene, rig: f.rig, anim: f.anim, center: new THREE.Vector3(0.05, 0.95, 0), height: 2.1, width: 6.5, yaw: 0, pitch: 8, label: 'La famille et les copains' };
}

// ───────────────────────────── Rendu ─────────────────────────────

interface Cell {
  x: number;
  y: number;
  w: number;
  h: number;
  subject: Subject;
  /** Hauteur de la bande d'étiquette sous l'image (px). */
  band?: number;
}

const bandOf = (c: Cell): number => c.band ?? 0;

function addLabel(root: HTMLElement, c: Cell, text: string): void {
  if (!text) return;
  const el = document.createElement('div');
  el.textContent = text;
  Object.assign(el.style, {
    position: 'absolute',
    left: `${c.x}px`,
    top: `${c.y + c.h - bandOf(c) + (bandOf(c) - 22) / 2}px`,
    width: `${c.w}px`,
    textAlign: 'center',
    font: '600 17px Fredoka, "Trebuchet MS", sans-serif',
    color: '#5A4652',
    pointerEvents: 'none',
  } satisfies Partial<CSSStyleDeclaration>);
  root.appendChild(el);
}

function overlayRoot(): HTMLElement {
  const el = document.createElement('div');
  Object.assign(el.style, { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: '5' });
  document.body.appendChild(el);
  return el;
}

function contactSheet(W: number, H: number, eco: boolean): Cell[] {
  const cells: Cell[] = [];
  const row = (y: number, h: number, subjects: Subject[], x0 = 0, w0 = W): void => {
    const w = w0 / subjects.length;
    subjects.forEach((s, i) => cells.push({ x: x0 + i * w, y, w, h, subject: s, band: 30 }));
  };
  const h1 = Math.round(H * 0.355);
  const h2 = Math.round(H * 0.355);
  const h3 = H - h1 - h2;
  row(0, h1, [
    stage({ yaw: 0, label: 'Face', eco }),
    stage({ yaw: 35, label: 'Trois-quarts', eco }),
    stage({ yaw: 90, label: 'Profil', eco }),
    stage({ yaw: 180, label: 'Dos', eco }),
    stage({ outfit: 'pyjama', yaw: 18, label: 'Pyjama', eco }),
    stage({ outfit: 'dimanche', yaw: -18, label: 'Dimanche', eco, pose: 'happy' }),
    stage({ outfit: 'jour', extras: { backpack: true, winter: true }, yaw: -140, label: 'Cartable · hiver', eco }),
  ]);
  row(h1, h2, [
    stage({ clip: 'idle_sit', clipTime: 1.2, yaw: 18, label: 'Assis', eco }),
    stage({ clip: 'idle_sitFloor', clipTime: 0.5, yaw: 18, label: 'Assis par terre', eco }),
    stage({ clip: 'sleep', clipTime: 1, outfit: 'pyjama', yaw: 0, label: 'Dodo', eco }),
    stage({ clip: 'wave', clipTime: 0.6, yaw: 12, label: 'Coucou', eco }),
    stage({ clip: 'brushTeeth', clipTime: 1.6, outfit: 'pyjama', yaw: 30, label: 'Les dents', eco }),
    stage({ clip: 'eatSpoon', clipTime: 2.3, yaw: 15, label: 'Petit-déjeuner', eco }),
    stage({ clip: 'stretch', clipTime: 1.4, extras: { summerHat: true }, yaw: 10, label: 'Étirement · été', eco }),
  ]);
  // Expressions : 4 × 2 têtes en gros plan.
  const ex: [EyeMode, MouthMode, string][] = [
    ['open', 'smile', 'Content'],
    ['happy', 'open', 'Joyeux'],
    ['closed', 'smile', 'Endormi'],
    ['half', 'o', 'Fatigué'],
    ['wide', 'o', 'Surpris'],
    ['open', 'chew', 'Miam'],
    ['happy', 'teeth', 'Les dents'],
    ['closed', 'yawn', 'Bâille'],
  ];
  const exW = Math.round(W * 0.5);
  const cw = exW / 4;
  const ch = h3 / 2;
  ex.forEach(([eyes, mouth, label], i) => {
    const s = stage({ eyes, mouth, zoom: 'face', yaw: 10, label, eco });
    cells.push({ x: (i % 4) * cw, y: h1 + h2 + Math.floor(i / 4) * ch, w: cw, h: ch, subject: s, band: 26 });
  });
  cells.push({ x: exW, y: h1 + h2, w: W - exW, h: h3, subject: castScene(eco), band: 30 });
  return cells;
}

export function run(canvas: HTMLCanvasElement, _params: DebugParams): void {
  const q = new URLSearchParams(location.search);
  if (q.get('editor') === '1') {
    void import('./RigEditor').then((m) => m.runEditor(canvas));
    return;
  }
  const renderer = createRenderer(canvas, { quality: 'belle' });
  renderer.autoClear = false;
  const W = window.innerWidth;
  const H = window.innerHeight;
  renderer.setSize(W, H, false);
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  document.body.style.background = BG;
  const eco = q.get('eco') === '1';
  const overlay = overlayRoot();

  let cells: Cell[];
  const single = q.get('pose') || q.get('clip') || q.get('view') || q.get('who') || q.get('outfit') || q.get('eyes');
  if (q.get('cast') === '1') {
    cells = [{ x: 0, y: 0, w: W, h: H, subject: castScene(eco) }];
  } else if (single) {
    const outfitQ = q.get('outfit');
    const outfit = (OUTFIT_IDS as readonly string[]).includes(outfitQ ?? '') ? (outfitQ as OutfitId) : 'jour';
    const poseQ = q.get('pose');
    const eyesQ = q.get('eyes');
    const mouthQ = q.get('mouth');
    const clipTime = q.get('clipTime');
    const view = q.get('view') ?? 'three';
    const yawQ = q.get('yaw');
    const s = stage({
      who: (q.get('who') as Who | null) ?? 'bunny',
      outfit,
      extras: { backpack: q.get('backpack') === '1', winter: q.get('winter') === '1', summerHat: q.get('summer') === '1' },
      ...(poseQ && poseQ in POSES ? { pose: poseQ as PoseName } : {}),
      ...(q.get('clip') ? { clip: q.get('clip') as string } : {}),
      ...(clipTime !== null ? { clipTime: Number(clipTime) } : {}),
      ...(eyesQ && (EYE_MODES as readonly string[]).includes(eyesQ) ? { eyes: eyesQ as EyeMode } : {}),
      ...(mouthQ && (MOUTH_MODES as readonly string[]).includes(mouthQ) ? { mouth: mouthQ as MouthMode } : {}),
      yaw: yawQ !== null ? Number(yawQ) : (VIEW_YAW[view] ?? 35),
      eco,
      ...(q.get('zoom') === 'face' ? { zoom: 'face' as const } : {}),
    });
    cells = [{ x: 0, y: 0, w: W, h: H, subject: s }];
  } else {
    cells = contactSheet(W, H, eco);
  }
  for (const c of cells) addLabel(overlay, c, c.subject.label);

  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const draw = (): void => {
    renderer.setScissorTest(true);
    cells.forEach((c, i) => {
      const yGl = H - c.y - c.h;
      renderer.setScissor(c.x, yGl, c.w, c.h);
      renderer.setViewport(c.x, yGl, c.w, c.h);
      renderer.setClearColor(cells.length > 1 ? (CELL_BG[(i + Math.floor(c.y / 10)) % 2] as string) : BG);
      renderer.clear();
      const b = bandOf(c);
      renderer.setViewport(c.x, yGl + b, c.w, c.h - b);
      frameCamera(cam, c.subject, c.w / (c.h - b));
      renderer.render(c.subject.scene, cam);
    });
  };

  const animate = q.get('anim') === '1' || (q.get('clip') !== null && q.get('clipTime') === null);
  if (animate) {
    let last = performance.now();
    const tick = (): void => {
      const now = performance.now();
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      for (const c of cells) c.subject.anim.update(dt);
      draw();
      window.__ready = true;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  } else {
    draw();
    window.__ready = true;
  }
}
