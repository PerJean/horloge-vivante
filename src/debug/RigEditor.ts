import * as THREE from 'three';
import GUI from 'lil-gui';
import { OUTFIT_IDS, type OutfitId } from '../core/activities/types';
import { JOINT_NAMES, type EyeMode, type JointName, type MouthMode } from '../scene/contracts';
import { createRenderer } from '../scene/createRenderer';
import { createBunny } from '../characters/rig';
import { EYE_MODES, MOUTH_MODES } from '../characters/face';
import { Animator } from '../anim/Animator';
import { CLIPS } from '../anim/clips';
import { POSES, pose, type PoseName } from '../anim/poses';
import type { ClipDef, Pose } from '../anim/types';

/**
 * Éditeur de poses (?dev=rig&editor=1) : curseurs lil-gui par articulation (rotation et position
 * ajoutées), posture de base, tenue, expression, clip et instant dans le clip, et bouton
 * « copier la pose » (code TypeScript prêt à coller dans anim/poses.ts ou un clip).
 */

interface JointState {
  rx: number;
  ry: number;
  rz: number;
  px: number;
  py: number;
  pz: number;
}

const round = (x: number): number => Math.round(x * 1000) / 1000;

export function runEditor(canvas: HTMLCanvasElement): void {
  const renderer = createRenderer(canvas, { quality: 'belle' });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#F6EEE3');
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb8a898, 1.5));
  const sun = new THREE.DirectionalLight(0xfff6e6, 2.4);
  sun.position.set(5, 8, 6);
  scene.add(sun);
  const rig = createBunny();
  scene.add(rig.root);
  const anim = new Animator(rig, { seed: 1 });
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 50);

  const joints = Object.fromEntries(JOINT_NAMES.map((n) => [n, { rx: 0, ry: 0, rz: 0, px: 0, py: 0, pz: 0 }])) as Record<JointName, JointState>;
  const st = {
    base: 'stand' as PoseName,
    outfit: 'jour' as OutfitId,
    eyes: 'open' as EyeMode,
    mouth: 'smile' as MouthMode,
    clip: '(aucun)',
    time: 0,
    yaw: 30,
    pitch: 8,
    vivant: false,
    copier: () => copy(),
    remettre: () => {
      for (const j of JOINT_NAMES) Object.assign(joints[j], { rx: 0, ry: 0, rz: 0, px: 0, py: 0, pz: 0 });
      gui.controllersRecursive().forEach((c) => c.updateDisplay());
      rebuild();
    },
  };

  const userPose = (): Pose => {
    const out: Record<string, { r?: [number, number, number]; p?: [number, number, number] }> = {};
    for (const j of JOINT_NAMES) {
      const s = joints[j];
      const e: { r?: [number, number, number]; p?: [number, number, number] } = {};
      if (s.rx || s.ry || s.rz) e.r = [round(s.rx), round(s.ry), round(s.rz)];
      if (s.px || s.py || s.pz) e.p = [round(s.px), round(s.py), round(s.pz)];
      if (e.r || e.p) out[j] = e;
    }
    return out as Pose;
  };

  const rebuild = (): void => {
    rig.setOutfit(st.outfit);
    anim.livingLayers = st.vivant;
    const extra = userPose();
    const src = st.clip !== '(aucun)' ? (CLIPS as Record<string, ClipDef>)[st.clip] : undefined;
    let clip: ClipDef;
    if (src) {
      // Le clip, avec les curseurs AJOUTÉS à toutes les clés.
      clip = { ...src, name: `${src.name}+édition`, keys: src.keys.map((k) => ({ ...k, pose: pose(k.pose, extra) })) };
    } else {
      clip = { name: 'édition', duration: 1, loop: true, keys: [{ t: 0, pose: pose(POSES[st.base], extra, { face: { eyes: st.eyes, mouth: st.mouth } }) }] };
    }
    anim.play(clip, { fade: 0 });
    anim.setClipTime(Math.min(st.time, clip.duration));
  };

  const copy = (): void => {
    const p = userPose();
    const body = JSON.stringify(p, null, 2).replace(/"(\w+)":/g, '$1:');
    const text = `const maPose: Pose = pose(POSES.${st.base}, ${body});`;
    console.log(text);
    void navigator.clipboard?.writeText(text).catch(() => undefined);
    out.textContent = text;
  };

  const gui = new GUI({ title: 'Éditeur de poses' });
  gui.add(st, 'base', Object.keys(POSES)).name('posture').onChange(rebuild);
  gui.add(st, 'outfit', [...OUTFIT_IDS]).name('tenue').onChange(rebuild);
  gui.add(st, 'eyes', [...EYE_MODES]).name('yeux').onChange(rebuild);
  gui.add(st, 'mouth', [...MOUTH_MODES]).name('bouche').onChange(rebuild);
  gui.add(st, 'clip', ['(aucun)', ...Object.keys(CLIPS)]).name('clip').onChange(rebuild);
  gui.add(st, 'time', 0, 20, 0.01).name('instant (s)').onChange(rebuild);
  gui.add(st, 'vivant').name('couches vivantes').onChange(rebuild);
  gui.add(st, 'yaw', -180, 180, 1).name('caméra (°)');
  gui.add(st, 'pitch', -20, 60, 1).name('plongée (°)');
  gui.add(st, 'copier').name('copier la pose');
  gui.add(st, 'remettre').name('remettre à zéro');
  for (const j of JOINT_NAMES) {
    const f = gui.addFolder(j).close();
    for (const k of ['rx', 'ry', 'rz'] as const) f.add(joints[j], k, -3.2, 3.2, 0.01).onChange(rebuild);
    for (const k of ['px', 'py', 'pz'] as const) f.add(joints[j], k, -0.3, 0.3, 0.005).onChange(rebuild);
  }

  const out = document.createElement('pre');
  Object.assign(out.style, {
    position: 'fixed', left: '8px', bottom: '8px', maxWidth: '60vw', maxHeight: '35vh', overflow: 'auto',
    background: 'rgba(255,255,255,0.85)', padding: '8px', font: '12px monospace', borderRadius: '6px', margin: '0',
  } satisfies Partial<CSSStyleDeclaration>);
  document.body.appendChild(out);

  rebuild();
  let last = performance.now();
  const tick = (): void => {
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const W = window.innerWidth;
    const H = window.innerHeight;
    renderer.setSize(W, H, false);
    if (st.vivant) anim.update(dt);
    const yaw = THREE.MathUtils.degToRad(st.yaw);
    const pitch = THREE.MathUtils.degToRad(st.pitch);
    const d = 4.2;
    camera.aspect = W / H;
    camera.position.set(Math.sin(yaw) * Math.cos(pitch) * d, 0.8 + Math.sin(pitch) * d, Math.cos(yaw) * Math.cos(pitch) * d);
    camera.lookAt(0, 0.8, 0);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    window.__ready = true;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
