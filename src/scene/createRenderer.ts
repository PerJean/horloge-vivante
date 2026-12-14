import * as THREE from 'three';
import type { Quality } from '../core/schedule/types';

export interface RendererOptions {
  quality: Quality;
  /** Plafond du pixel ratio (debug : ?dpr=). */
  maxDpr?: number;
}

export function dprFor(quality: Quality, maxDpr?: number): number {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const cap = maxDpr ?? (quality === 'eco' ? 1 : quality === 'belle' ? 2 : 1.5);
  return Math.min(dpr, cap);
}

export function createRenderer(canvas: HTMLCanvasElement, opts: RendererOptions): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: opts.quality !== 'eco',
    powerPreference: 'low-power',
    alpha: false,
    stencil: false,
    preserveDrawingBuffer: false,
  });
  renderer.setPixelRatio(dprFor(opts.quality, opts.maxDpr));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = false;
  renderer.info.autoReset = true;
  return renderer;
}
