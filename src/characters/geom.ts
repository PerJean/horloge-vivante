import * as THREE from 'three';

/**
 * Petites fabriques de géométrie propres aux personnages, en complément de MeshBuilder :
 *  - `revolve` : surface de révolution (corps, coques de vêtements) avec normales exactes,
 *    UV « en tuiles » (motifs de tissu réguliers partout) et groupes haut / bas (2 matériaux) ;
 *  - `inflate` : gonfle une géométrie le long de ses normales (contour par coque inversée) ;
 *  - textures de tissu (étoiles, pois, rayures) en DataTexture, créées une seule fois ;
 *  - comptage de triangles (tests de budget).
 * Tout est construit une seule fois à la création du personnage.
 */

/** Profil d'une surface de révolution : t → [rayon, hauteur]. */
export type Profile = (t: number) => [number, number];

export interface RevolveOpts {
  profile: Profile;
  /** Paramètres de début (bas) et de fin (haut) : la hauteur doit croître de t0 vers t1. */
  t0: number;
  t1: number;
  rows: number;
  seg: number;
  /** Décalage ajouté au rayon (coques de vêtements, contour). */
  offset?: number;
  /** Aplatissement avant-arrière (z). */
  sz?: number;
  /** Taille d'une tuile de tissu (u) : un motif tous les `tile` u, sans couture. */
  tile?: number;
  /** Arc partiel (tablier) : début et longueur en radians, 0 = face +z. */
  phiStart?: number;
  phiLength?: number;
  /** Paramètre de coupure : rangées sous `split` → groupe 1 (bas), au-dessus → groupe 0 (haut). */
  split?: number;
  /** Décalage final. */
  pos?: [number, number, number];
}

/**
 * Surface de révolution autour de y, indexée, avec position / normal / uv.
 * Ordre des sommets identique à THREE.LatheGeometry (faces vers l'extérieur quand le profil monte).
 */
export function revolve(o: RevolveOpts): THREE.BufferGeometry {
  const off = o.offset ?? 0;
  const sz = o.sz ?? 1;
  const tile = o.tile ?? 0.16;
  // Paramètres des rangées (la coupure tombe exactement sur une rangée).
  const ts: number[] = [];
  if (o.split !== undefined && o.split > o.t0 && o.split < o.t1) {
    const f = (o.split - o.t0) / (o.t1 - o.t0);
    const lo = Math.max(1, Math.round(o.rows * f));
    const hi = Math.max(1, o.rows - lo);
    for (let i = 0; i <= lo; i++) ts.push(o.t0 + ((o.split - o.t0) * i) / lo);
    for (let i = 1; i <= hi; i++) ts.push(o.split + ((o.t1 - o.split) * i) / hi);
  } else {
    for (let i = 0; i <= o.rows; i++) ts.push(o.t0 + ((o.t1 - o.t0) * i) / o.rows);
  }
  const nRows = ts.length;
  const eps = 1e-4 * (o.t1 - o.t0);
  // Rayon moyen → nombre entier de tuiles autour (pas de couture visible).
  let rAvg = 0;
  for (const t of ts) rAvg += Math.max(0, o.profile(t)[0] + off);
  rAvg /= nRows;
  const phi0 = o.phiStart ?? 0;
  const phiLen = o.phiLength ?? Math.PI * 2;
  const full = phiLen >= Math.PI * 2 - 1e-6;
  const arcLen = phiLen * rAvg * (1 + sz) * 0.5;
  const uTiles = full ? Math.max(1, Math.round(arcLen / tile)) : arcLen / tile;

  const count = (o.seg + 1) * nRows;
  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const [px, py, pz] = o.pos ?? [0, 0, 0];
  let k = 0;
  for (let i = 0; i <= o.seg; i++) {
    const phi = phi0 + (i / o.seg) * phiLen;
    const s = Math.sin(phi);
    const c = Math.cos(phi);
    for (let j = 0; j < nRows; j++) {
      const t = ts[j] as number;
      const [r0, y] = o.profile(t);
      const r = Math.max(0, r0 + off);
      // Tangente du profil par différences finies → normale 2D (vers l'extérieur).
      const ta = Math.max(o.t0, t - eps);
      const tb = Math.min(o.t1, t + eps);
      const [ra, ya] = o.profile(ta);
      const [rb, yb] = o.profile(tb);
      let nr = yb - ya;
      let ny = -(rb - ra);
      const nl = Math.hypot(nr, ny) || 1;
      nr /= nl;
      ny /= nl;
      pos[k * 3] = r * s + px;
      pos[k * 3 + 1] = y + py;
      pos[k * 3 + 2] = r * c * sz + pz;
      // Normale corrigée de l'aplatissement en z.
      let nx = nr * s;
      let nz = (nr * c) / sz;
      const l2 = Math.hypot(nx, ny, nz) || 1;
      nx /= l2;
      nz /= l2;
      nor[k * 3] = nx;
      nor[k * 3 + 1] = ny / l2;
      nor[k * 3 + 2] = nz;
      uv[k * 2] = (i / o.seg) * uTiles;
      uv[k * 2 + 1] = y / tile;
      k++;
    }
  }
  const idx: number[] = [];
  const splitRow = o.split !== undefined ? ts.indexOf(o.split) : -1;
  const lower: number[] = [];
  const upper: number[] = [];
  for (let i = 0; i < o.seg; i++) {
    for (let j = 0; j < nRows - 1; j++) {
      const a = j + i * nRows;
      const b = a + nRows;
      const c = a + nRows + 1;
      const d = a + 1;
      const target = splitRow >= 0 && j < splitRow ? lower : upper;
      target.push(a, b, d, c, d, b);
    }
  }
  idx.push(...upper, ...lower);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  // Groupe 0 = haut, groupe 1 = bas (même si la coque n'a qu'un matériau).
  g.addGroup(0, upper.length, 0);
  if (lower.length) g.addGroup(upper.length, lower.length, 1);
  g.computeBoundingSphere();
  return g;
}

/** Gonfle une géométrie le long de ses normales (en place) : contour par coque inversée. */
export function inflate(g: THREE.BufferGeometry, w: number): THREE.BufferGeometry {
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const n = g.getAttribute('normal') as THREE.BufferAttribute | undefined;
  if (!n) return g;
  for (let i = 0; i < p.count; i++) {
    p.setXYZ(i, p.getX(i) + n.getX(i) * w, p.getY(i) + n.getY(i) * w, p.getZ(i) + n.getZ(i) * w);
  }
  p.needsUpdate = true;
  g.computeBoundingSphere();
  return g;
}

/** Nombre de triangles d'une géométrie. */
export function triangleCount(g: THREE.BufferGeometry): number {
  return Math.round(g.index ? g.index.count / 3 : g.getAttribute('position').count / 3);
}

// ───────────────────────────── Textures de tissu ─────────────────────────────

const textures = new Map<string, THREE.DataTexture>();

/** Octets sRGB d'une couleur « #RRGGBB » (les DataTexture sont déclarées en sRGB). */
function srgbBytes(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** Distance signée approximative à une étoile à 5 branches (rayon extérieur 1). */
function starField(x: number, y: number): number {
  const a = Math.atan2(x, y);
  const r = Math.hypot(x, y);
  const k = (Math.PI * 2) / 5;
  const m = (((a % k) + k) % k) - k / 2;
  const inner = 0.5;
  const f = Math.abs(m) / (k / 2);
  const edge = 1 * f + inner * (1 - f);
  return r - edge;
}

function makeTexture(key: string, size: number, paint: (u: number, v: number) => [number, number, number]): THREE.DataTexture {
  const found = textures.get(key);
  if (found) return found;
  const data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const [r, g, b] = paint((i + 0.5) / size, (j + 0.5) / size);
      const o = (j * size + i) * 4;
      data[o] = r;
      data[o + 1] = g;
      data[o + 2] = b;
      data[o + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  t.name = key;
  textures.set(key, t);
  return t;
}

function mix(a: [number, number, number], b: [number, number, number], w: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, a[2] + (b[2] - a[2]) * w];
}

/** Tissu à étoiles (pyjama) : une grande étoile et une petite par tuile, en quinconce. */
export function starFabric(bg: string, star: string): THREE.DataTexture {
  const B = srgbBytes(bg);
  const S = srgbBytes(star);
  return makeTexture(`etoiles:${bg}:${star}`, 64, (u, v) => {
    const d1 = starField((u - 0.28) / 0.17, (v - 0.3) / 0.17) * 0.17;
    const d2 = starField((u - 0.76) / 0.1, (v - 0.78) / 0.1) * 0.1;
    const d = Math.min(d1, d2);
    return mix(B, S, Math.min(1, Math.max(0, 0.5 - d * 64)));
  });
}

/** Tissu à pois (tablier de Maman). */
export function dotFabric(bg: string, dot: string): THREE.DataTexture {
  const B = srgbBytes(bg);
  const D = srgbBytes(dot);
  return makeTexture(`pois:${bg}:${dot}`, 64, (u, v) => {
    const d1 = Math.hypot(u - 0.25, v - 0.25);
    const d2 = Math.hypot(u - 0.75, v - 0.75);
    const d = Math.min(d1, d2) - 0.12;
    return mix(B, D, Math.min(1, Math.max(0, 0.5 - d * 64)));
  });
}

/** Rayures horizontales (marinière) : `n` rayures par tuile, épaisseur relative `w`. */
export function stripeFabric(bg: string, stripe: string, n = 2, w = 0.42): THREE.DataTexture {
  const B = srgbBytes(bg);
  const S = srgbBytes(stripe);
  return makeTexture(`rayures:${bg}:${stripe}:${n}:${w}`, 64, (_u, v) => {
    const f = (v * n) % 1;
    // Bords adoucis (1,5 texel) pour éviter le crénelage.
    const e = 1.5 / (64 / n);
    const inside = Math.min(1, Math.max(0, Math.min((f - 0) / e, (w - f) / e) + 0.5));
    return mix(B, S, inside);
  });
}

export function allFabrics(): THREE.DataTexture[] {
  return [...textures.values()];
}

export function disposeFabrics(): void {
  for (const t of textures.values()) t.dispose();
  textures.clear();
}
