import * as THREE from 'three';

/**
 * Matériaux partagés : un dégradé « toon » à 3 tons, des matériaux colorés par sommets.
 * Règle : réutiliser ces matériaux (peu de programmes de shader), ne jamais en créer à chaque image.
 */

let gradient: THREE.DataTexture | null = null;

/** Dégradé à 3 marches pour MeshToonMaterial (ombre douce, mi-teinte, lumière). */
export function toonGradient(): THREE.DataTexture {
  if (gradient) return gradient;
  const data = new Uint8Array([140, 140, 140, 255, 205, 205, 205, 255, 255, 255, 255, 255]);
  gradient = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  gradient.minFilter = THREE.NearestFilter;
  gradient.magFilter = THREE.NearestFilter;
  gradient.generateMipmaps = false;
  gradient.needsUpdate = true;
  return gradient;
}

const cache = new Map<string, THREE.Material>();

/** Matériau toon coloré par sommets (le cas général : mobilier fusionné, personnages). */
export function vertexToon(key = 'default', opts: THREE.MeshToonMaterialParameters = {}): THREE.MeshToonMaterial {
  const k = `vtoon:${key}`;
  let m = cache.get(k) as THREE.MeshToonMaterial | undefined;
  if (!m) {
    m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonGradient(), ...opts });
    m.name = k;
    cache.set(k, m);
  }
  return m;
}

/**
 * Matériau toon coloré par sommets propre à une pièce : son `emissive` sert à simuler
 * les lampes allumées le soir (sans ajouter de vraies lumières).
 */
export function roomToon(roomId: string): THREE.MeshToonMaterial {
  return vertexToon(`room:${roomId}`);
}

/** Matériau non éclairé (reflets, flammes, abat-jour, Zzz, étoiles). */
export function basic(color: THREE.ColorRepresentation, opts: THREE.MeshBasicMaterialParameters = {}): THREE.MeshBasicMaterial {
  const k = `basic:${new THREE.Color(color).getHexString()}:${JSON.stringify(opts)}`;
  let m = cache.get(k) as THREE.MeshBasicMaterial | undefined;
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color, ...opts });
    m.name = k;
    cache.set(k, m);
  }
  return m;
}

/** Matériau non éclairé coloré par sommets. */
export function vertexBasic(key = 'default', opts: THREE.MeshBasicMaterialParameters = {}): THREE.MeshBasicMaterial {
  const k = `vbasic:${key}`;
  let m = cache.get(k) as THREE.MeshBasicMaterial | undefined;
  if (!m) {
    m = new THREE.MeshBasicMaterial({ vertexColors: true, ...opts });
    m.name = k;
    cache.set(k, m);
  }
  return m;
}

/** Toon uni (pour un objet dont on change la couleur, ex. tenues). */
export function toon(color: THREE.ColorRepresentation, key?: string, opts: THREE.MeshToonMaterialParameters = {}): THREE.MeshToonMaterial {
  const k = `toon:${key ?? new THREE.Color(color).getHexString()}`;
  let m = cache.get(k) as THREE.MeshToonMaterial | undefined;
  if (!m) {
    m = new THREE.MeshToonMaterial({ color, gradientMap: toonGradient(), ...opts });
    m.name = k;
    cache.set(k, m);
  }
  return m;
}

/** Contour « coque inversée » (héros seulement). */
export function outlineMaterial(color: THREE.ColorRepresentation = 0x4a4352): THREE.MeshBasicMaterial {
  return basic(color, { side: THREE.BackSide });
}

export function allCachedMaterials(): THREE.Material[] {
  return [...cache.values()];
}

/** Libère tout (redémarrage doux). */
export function disposeMaterials(): void {
  for (const m of cache.values()) m.dispose();
  cache.clear();
  gradient?.dispose();
  gradient = null;
}
