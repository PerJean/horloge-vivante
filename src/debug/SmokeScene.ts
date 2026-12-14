import * as THREE from 'three';
import { createRenderer } from '../scene/createRenderer';
import { MeshBuilder, contactShadow } from '../scene/MeshBuilder';

/** Scène minimale pour vérifier que WebGL et les matériaux toon fonctionnent (?dev=smoke). */
export function runSmoke(canvas: HTMLCanvasElement): void {
  const renderer = createRenderer(canvas, { quality: 'auto' });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xd2ecfb);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  camera.position.set(0, 1.4, 4);
  camera.lookAt(0, 0.6, 0);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb0a090, 1.5));
  const sun = new THREE.DirectionalLight(0xfff6e6, 2.4);
  sun.position.set(5, 8, 6);
  scene.add(sun);
  const mb = new MeshBuilder();
  mb.sphere(0.4, '#A8A4AE', { pos: [0, 0.5, 0] });
  mb.sphere(0.34, '#A8A4AE', { pos: [0, 1.1, 0] });
  mb.roundedBox(2, 0.1, 2, 0.04, '#F7C9B0', { pos: [0, 0, 0] });
  scene.add(mb.mesh());
  scene.add(contactShadow(0.5));
  const resize = () => {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);
  resize();
  renderer.render(scene, camera);
  window.__ready = true;
}
