import * as THREE from 'three';

/**
 * Textures dessinées une seule fois sur un canvas (lune endormie, pages du livre).
 * Sous Node (tests), il n'y a pas de canvas : les fabriques renvoient null et les appelants
 * se replient sur des couleurs simples.
 */

export type CanvasFactory = (w: number, h: number) => HTMLCanvasElement | null;

let factory: CanvasFactory = (w, h) => {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

/** Remplace la fabrique de canvas (tests). */
export function setCanvasFactory(f: CanvasFactory): void {
  factory = f;
}

export function makeCanvas(w: number, h: number): HTMLCanvasElement | null {
  return factory(w, h);
}

function finish(c: HTMLCanvasElement, name: string): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 2;
  t.name = name;
  t.needsUpdate = true;
  return t;
}

let moonTex: THREE.CanvasTexture | null | undefined;

/** Lune ronde au visage endormi (yeux fermés en ∪, petit sourire, joues roses), halo doux. */
export function moonTexture(): THREE.CanvasTexture | null {
  if (moonTex !== undefined) return moonTex;
  const c = makeCanvas(256, 256);
  if (!c) return (moonTex = null);
  const g = c.getContext('2d');
  if (!g) return (moonTex = null);
  const cx = 128;
  const cy = 128;
  // halo
  const halo = g.createRadialGradient(cx, cy, 60, cx, cy, 126);
  halo.addColorStop(0, 'rgba(255, 244, 200, 0.55)');
  halo.addColorStop(1, 'rgba(255, 244, 200, 0)');
  g.fillStyle = halo;
  g.fillRect(0, 0, 256, 256);
  // disque
  const body = g.createRadialGradient(cx - 18, cy - 20, 10, cx, cy, 76);
  body.addColorStop(0, '#FFFBE6');
  body.addColorStop(1, '#FBE7A6');
  g.fillStyle = body;
  g.beginPath();
  g.arc(cx, cy, 72, 0, Math.PI * 2);
  g.fill();
  // cratères doux
  g.fillStyle = 'rgba(232, 205, 140, 0.55)';
  for (const [x, y, r] of [[92, 92, 11], [170, 104, 8], [158, 168, 13], [100, 172, 7], [130, 76, 6]] as const) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  // joues
  g.fillStyle = 'rgba(244, 166, 185, 0.75)';
  for (const x of [88, 168]) {
    g.beginPath();
    g.ellipse(x, 146, 13, 8, 0, 0, Math.PI * 2);
    g.fill();
  }
  // yeux fermés (∪) et sourire
  g.strokeStyle = '#6B5A4A';
  g.lineWidth = 6;
  g.lineCap = 'round';
  for (const x of [100, 156]) {
    g.beginPath();
    g.arc(x, 122, 13, 0.15 * Math.PI, 0.85 * Math.PI);
    g.stroke();
  }
  g.lineWidth = 5;
  g.beginPath();
  g.arc(128, 146, 11, 0.2 * Math.PI, 0.8 * Math.PI);
  g.stroke();
  return (moonTex = finish(c, 'lune'));
}

let moonMat: THREE.MeshBasicMaterial | undefined;

/** Matériau de la lune (partagé par le ciel et la fenêtre de la chambre). Son opacité suit la nuit. */
export function moonMaterial(): THREE.MeshBasicMaterial {
  if (moonMat) return moonMat;
  const map = moonTexture();
  moonMat = new THREE.MeshBasicMaterial({
    map,
    color: map ? 0xffffff : 0xfff2b8,
    transparent: true,
    depthWrite: false,
    fog: false,
  });
  moonMat.name = 'lune';
  return moonMat;
}

/** Libère les textures et matériaux de ce module (redémarrage doux). */
export function disposeEnvTextures(): void {
  moonTex?.dispose();
  moonTex = undefined;
  moonMat?.dispose();
  moonMat = undefined;
}
