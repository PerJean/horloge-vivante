import * as THREE from 'three';
import { toon, toonGradient } from '../materials';
import { makeCanvas } from '../env/textures';

/**
 * Le livre illustré du lapin : 2 couvertures à charnière, 2 pages, 1 feuille qui tourne.
 * Pages = atlas CanvasTexture 1024 × 512 dessiné UNE fois (4 doubles pages : soleil et maison,
 * poisson et vagues, lune et étoiles, carotte et lapin). 4 couleurs de couverture.
 *
 * Repère local : origine = bas de la reliure ; reliure selon +y ; livre ouvert à plat dans le plan XY,
 * pages tournées vers +z (page gauche en −x, page droite en +x). Fermé : les deux moitiés se replient vers +z.
 */

export const BOOK_COVERS = ['#E86A5A', '#5FB3A9', '#7FA7E0', '#B07FD6'] as const;
export const BOOK_W = 0.27;
export const BOOK_H = 0.33;

export interface BookControl {
  readonly object: THREE.Group;
  /** Couleur de couverture (0…3). */
  setCover(i: number): void;
  /** Double page affichée (0…3). */
  setSpread(i: number): void;
  /** 0 = fermé, 1 = ouvert à plat (0,8 ≈ ouvert en V). */
  setOpen(open: number): void;
  /**
   * Tourne la page vers la double page suivante : t de 0 à 1 (texture échangée à mi-course).
   * t ≥ 1 valide le changement (setSpread(suivante)) et cache la feuille ; t ≤ 0 annule.
   */
  setTurn(t: number): void;
  readonly spread: number;
}

let atlas: THREE.CanvasTexture | null | undefined;

function drawAtlas(): THREE.CanvasTexture | null {
  if (atlas !== undefined) return atlas;
  const c = makeCanvas(1024, 512);
  const g = c?.getContext('2d') ?? null;
  if (!c || !g) return (atlas = null);
  const cell = (i: number) => ({ x: (i % 2) * 512, y: Math.floor(i / 2) * 256 });
  const circle = (x: number, y: number, r: number, col: string) => {
    g.fillStyle = col;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  };
  const page = (x: number, y: number, bg: string) => {
    g.fillStyle = bg;
    g.fillRect(x, y, 256, 256);
    g.strokeStyle = 'rgba(120, 90, 60, 0.25)';
    g.lineWidth = 6;
    g.strokeRect(x + 10, y + 10, 236, 236);
  };
  // 0 : soleil et maison
  {
    const { x, y } = cell(0);
    page(x, y, '#D8EEFB');
    circle(x + 128, y + 118, 52, '#FFC94A');
    g.strokeStyle = '#FFC94A';
    g.lineWidth = 10;
    g.lineCap = 'round';
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      g.beginPath();
      g.moveTo(x + 128 + Math.cos(a) * 66, y + 118 + Math.sin(a) * 66);
      g.lineTo(x + 128 + Math.cos(a) * 92, y + 118 + Math.sin(a) * 92);
      g.stroke();
    }
    page(x + 256, y, '#D8EEFB');
    circle(x + 384, y + 330, 190, '#9ED07F');
    g.fillStyle = '#F7C9B0';
    g.fillRect(x + 330, y + 120, 108, 84);
    g.fillStyle = '#E86A5A';
    g.beginPath();
    g.moveTo(x + 316, y + 124);
    g.lineTo(x + 384, y + 62);
    g.lineTo(x + 452, y + 124);
    g.fill();
    g.fillStyle = '#5FB3A9';
    g.fillRect(x + 372, y + 160, 26, 44);
    g.fillStyle = '#FFF8EE';
    g.fillRect(x + 344, y + 140, 20, 20);
  }
  // 1 : poisson et vagues
  {
    const { x, y } = cell(1);
    page(x, y, '#9FD6EA');
    g.fillStyle = '#F28C38';
    g.beginPath();
    g.ellipse(x + 120, y + 130, 62, 40, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(x + 176, y + 130);
    g.lineTo(x + 222, y + 96);
    g.lineTo(x + 222, y + 164);
    g.fill();
    circle(x + 92, y + 120, 9, '#3E3A48');
    for (const [bx, by, br] of [[60, 70, 10], [80, 44, 7], [52, 30, 5]] as const) {
      g.strokeStyle = '#FFFFFF';
      g.lineWidth = 4;
      g.beginPath();
      g.arc(x + bx, y + by, br, 0, Math.PI * 2);
      g.stroke();
    }
    page(x + 256, y, '#D8EEFB');
    g.fillStyle = '#7FA7E0';
    g.fillRect(x + 266, y + 160, 236, 86);
    g.strokeStyle = '#FFFFFF';
    g.lineWidth = 8;
    for (let k = 0; k < 4; k++) {
      g.beginPath();
      g.arc(x + 290 + k * 58, y + 166, 26, Math.PI, 0);
      g.stroke();
    }
    g.fillStyle = '#E86A5A';
    g.beginPath();
    g.moveTo(x + 330, y + 150);
    g.lineTo(x + 440, y + 150);
    g.lineTo(x + 420, y + 176);
    g.lineTo(x + 350, y + 176);
    g.fill();
    g.fillStyle = '#FFF8EE';
    g.beginPath();
    g.moveTo(x + 384, y + 60);
    g.lineTo(x + 384, y + 144);
    g.lineTo(x + 440, y + 144);
    g.fill();
  }
  // 2 : lune et étoiles
  {
    const { x, y } = cell(2);
    page(x, y, '#2E3A78');
    circle(x + 128, y + 128, 64, '#FBE7A6');
    circle(x + 158, y + 108, 58, '#2E3A78');
    page(x + 256, y, '#2E3A78');
    const star = (sx: number, sy: number, r: number) => {
      g.fillStyle = '#FFD25A';
      g.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        const rr = k % 2 ? r * 0.45 : r;
        g.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr);
      }
      g.fill();
    };
    star(x + 340, y + 80, 34);
    star(x + 430, y + 140, 26);
    star(x + 330, y + 190, 20);
    star(x + 450, y + 60, 14);
    star(x + 60, y + 60, 16);
    star(x + 70, y + 200, 12);
  }
  // 3 : carotte et lapin
  {
    const { x, y } = cell(3);
    page(x, y, '#FFF3DC');
    g.fillStyle = '#F28C38';
    g.beginPath();
    g.moveTo(x + 96, y + 92);
    g.lineTo(x + 160, y + 92);
    g.lineTo(x + 128, y + 222);
    g.fill();
    g.fillStyle = '#5DAE4E';
    for (const dx of [-22, 0, 22]) {
      g.beginPath();
      g.ellipse(x + 128 + dx, y + 66, 12, 30, dx * 0.02, 0, Math.PI * 2);
      g.fill();
    }
    page(x + 256, y, '#FFF3DC');
    g.fillStyle = '#A8A4AE';
    g.beginPath();
    g.ellipse(x + 356, y + 70, 18, 52, -0.2, 0, Math.PI * 2);
    g.ellipse(x + 412, y + 70, 18, 52, 0.2, 0, Math.PI * 2);
    g.fill();
    circle(x + 384, y + 150, 64, '#A8A4AE');
    circle(x + 360, y + 140, 9, '#2B2633');
    circle(x + 408, y + 140, 9, '#2B2633');
    circle(x + 384, y + 162, 8, '#E98AA0');
    g.fillStyle = 'rgba(244, 166, 185, 0.8)';
    g.beginPath();
    g.ellipse(x + 340, y + 170, 12, 7, 0, 0, Math.PI * 2);
    g.ellipse(x + 428, y + 170, 12, 7, 0, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.name = 'livre_pages';
  t.needsUpdate = true;
  return (atlas = t);
}

let pageMat: THREE.MeshToonMaterial | undefined;

function pagesMaterial(): THREE.MeshToonMaterial {
  if (pageMat) return pageMat;
  const map = drawAtlas();
  pageMat = new THREE.MeshToonMaterial({
    map,
    color: map ? 0xffffff : 0xfff3dc,
    gradientMap: toonGradient(),
    side: THREE.DoubleSide,
  });
  pageMat.name = 'livre_pages';
  return pageMat;
}

/** Écrit dans l'attribut uv d'un plan (1 segment) le sous-rectangle [u0,u1]×[v0,v1] (sans allocation). */
function setPlaneUV(g: THREE.BufferGeometry, u0: number, u1: number, v0: number, v1: number): void {
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  // sommets de PlaneGeometry : haut-gauche, haut-droite, bas-gauche, bas-droite
  uv.setXY(0, u0, v1);
  uv.setXY(1, u1, v1);
  uv.setXY(2, u0, v0);
  uv.setXY(3, u1, v0);
  uv.needsUpdate = true;
}

function halfUV(spread: number, right: boolean): [number, number, number, number] {
  const col = spread % 2;
  const row = Math.floor(spread / 2);
  const u0 = col * 0.5 + (right ? 0.25 : 0);
  const v0 = 1 - (row + 1) * 0.5;
  return [u0, u0 + 0.25, v0, v0 + 0.5];
}

export function createBook(): BookControl {
  const W = BOOK_W;
  const H = BOOK_H;
  const coverMat = toon(BOOK_COVERS[0], 'livre_couverture');
  const pmat = pagesMaterial();

  const root = new THREE.Group();
  root.name = 'livre';

  const makeHalf = (sign: -1 | 1, name: string) => {
    const pivot = new THREE.Group();
    pivot.name = name;
    const cover = new THREE.Mesh(new THREE.BoxGeometry(W + 0.02, H + 0.02, 0.016), coverMat);
    cover.position.set((sign * (W + 0.006)) / 2, H / 2, -0.008);
    cover.name = `${name}_couverture`;
    const pg = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.012, H - 0.014), pmat);
    pg.position.set((sign * W) / 2, H / 2, 0.0055);
    pg.name = `${name}_page`;
    pivot.add(cover, pg);
    root.add(pivot);
    return { pivot, page: pg };
  };
  const L = makeHalf(-1, 'livreG');
  const R = makeHalf(1, 'livreD');

  const leafPivot = new THREE.Group();
  leafPivot.name = 'livre_feuille';
  const leaf = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.014, H - 0.016), pmat);
  leaf.position.set(W / 2, H / 2, 0.009);
  leafPivot.add(leaf);
  leafPivot.visible = false;
  root.add(leafPivot);

  let spread = 0;
  let open = 0;
  let turning = false;
  let leafBack = false;

  const showSpread = (s: number) => {
    const l = halfUV(s, false);
    const r = halfUV(s, true);
    setPlaneUV(L.page.geometry, l[0], l[1], l[2], l[3]);
    setPlaneUV(R.page.geometry, r[0], r[1], r[2], r[3]);
  };
  const applyOpen = () => {
    const a = (Math.PI / 2) * (1 - open);
    L.pivot.rotation.y = a;
    R.pivot.rotation.y = -a;
    // fermé : les pages sont cachées entre les couvertures (2 appels de dessin en moins)
    L.page.visible = open > 0.02;
    R.page.visible = open > 0.02;
  };
  showSpread(0);
  applyOpen();

  const ctl: BookControl = {
    object: root,
    get spread() {
      return spread;
    },
    setCover(i: number): void {
      coverMat.color.set(BOOK_COVERS[((i % 4) + 4) % 4] ?? BOOK_COVERS[0]);
    },
    setSpread(i: number): void {
      spread = ((i % 4) + 4) % 4;
      showSpread(spread);
    },
    setOpen(o: number): void {
      open = Math.min(1, Math.max(0, o));
      applyOpen();
    },
    setTurn(t: number): void {
      const next = (spread + 1) % 4;
      if (t <= 0) {
        if (turning) showSpread(spread);
        turning = false;
        leafPivot.visible = false;
        return;
      }
      if (t >= 1) {
        turning = false;
        leafPivot.visible = false;
        ctl.setSpread(next);
        return;
      }
      if (!turning) {
        turning = true;
        leafBack = false;
        // sous la feuille qui se soulève, on découvre déjà la page droite suivante
        const r = halfUV(next, true);
        setPlaneUV(R.page.geometry, r[0], r[1], r[2], r[3]);
        const cur = halfUV(spread, true);
        setPlaneUV(leaf.geometry, cur[0], cur[1], cur[2], cur[3]);
      }
      const back = t >= 0.5;
      if (back !== leafBack) {
        leafBack = back;
        if (back) {
          // vue de dos : on inverse u pour que l'image de la page gauche suivante soit à l'endroit
          const l = halfUV(next, false);
          setPlaneUV(leaf.geometry, l[1], l[0], l[2], l[3]);
        } else {
          const cur = halfUV(spread, true);
          setPlaneUV(leaf.geometry, cur[0], cur[1], cur[2], cur[3]);
        }
      }
      const a = (Math.PI / 2) * (1 - open);
      const start = -a;
      const end = a - Math.PI;
      leafPivot.rotation.y = start + (end - start) * t;
      leafPivot.scale.x = 1 - 0.2 * Math.sin(Math.PI * t);
      leafPivot.visible = true;
    },
  };
  return ctl;
}

/** Libère l'atlas et le matériau des pages (redémarrage doux). */
export function disposeBookAssets(): void {
  atlas?.dispose();
  atlas = undefined;
  pageMat?.dispose();
  pageMat = undefined;
}
