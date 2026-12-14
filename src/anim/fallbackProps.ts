import * as THREE from 'three';
import type { PropLibrary, V3 } from '../scene/contracts';
import { MeshBuilder } from '../scene/MeshBuilder';
import { vertexToon } from '../scene/materials';

/**
 * Objets FACTICES tenus en main, pour jouer les clips sans la maison (vitrine ?dev=rig, tests) ou
 * quand la PropLibrary de la maison ne connaît pas un nom. Échelle ×1,6 (lisibles à 3 m).
 * L'origine de chaque objet = point de saisie (contrat PropLibrary).
 *
 *   brosse     brosse à dents (manche #E86A5A, poils blancs à pointes #7FD0C8), poils vers +z
 *   dentifrice tube blanc à bande sarcelle
 *   cuillere   cuillère (cuilleron vers +z)
 *   bol        bol de chocolat (posé sur la table, pas dans la main)
 *   doudou     carotte en peluche
 */

type Factory = () => THREE.Object3D;

function brosse(): THREE.Object3D {
  const mb = new MeshBuilder();
  // Manche le long de y (prise en main au milieu), tête en haut, poils vers l'avant (+z).
  mb.capsule(0.018, 0.2, '#E86A5A', { pos: [0, 0.06, 0] }, 2, 8);
  mb.roundedBox(0.045, 0.075, 0.03, 0.01, '#E86A5A', { pos: [0, 0.2, 0.005] }, 1);
  mb.roundedBox(0.05, 0.07, 0.035, 0.012, '#FFFFFF', { pos: [0, 0.2, 0.034] }, 1);
  mb.box(0.052, 0.068, 0.012, '#7FD0C8', { pos: [0, 0.2, 0.056] });
  const m = mb.mesh(vertexToon('critter'), 'brosse');
  const g = new THREE.Group();
  g.name = 'brosse';
  g.add(m);
  return g;
}

function dentifrice(): THREE.Object3D {
  const mb = new MeshBuilder();
  mb.cylinder(0.035, 0.04, 0.16, '#FFFFFF', { pos: [0, 0.02, 0] }, 12);
  mb.cylinder(0.041, 0.041, 0.04, '#5FB3A9', { pos: [0, 0.03, 0] }, 12);
  mb.cylinder(0.02, 0.02, 0.035, '#E86A5A', { pos: [0, 0.115, 0] }, 10);
  mb.box(0.085, 0.015, 0.03, '#EDEDED', { pos: [0, -0.065, 0] });
  const g = new THREE.Group();
  g.name = 'dentifrice';
  g.add(mb.mesh(vertexToon('critter'), 'dentifrice'));
  return g;
}

function cuillere(): THREE.Object3D {
  const mb = new MeshBuilder();
  // Manche le long de y vers le haut ; cuilleron au bout, creux vers +z.
  mb.capsule(0.014, 0.17, '#F2B84B', { pos: [0, 0.07, 0] }, 2, 8);
  mb.sphere(0.045, '#E9EEF2', { pos: [0, 0.2, 0.01], scale: [1, 1.3, 0.45] }, 12, 8);
  mb.sphere(0.036, '#8B5A3C', { pos: [0, 0.2, 0.022], scale: [1, 1.25, 0.25] }, 10, 6);
  const g = new THREE.Group();
  g.name = 'cuillere';
  g.add(mb.mesh(vertexToon('critter'), 'cuillere'));
  return g;
}

function bol(): THREE.Object3D {
  const mb = new MeshBuilder();
  mb.lathe([[0.001, 0], [0.09, 0.005], [0.15, 0.05], [0.17, 0.13], [0.155, 0.13], [0.135, 0.06], [0.001, 0.035]], '#5FB3A9', {}, 22);
  mb.cylinder(0.148, 0.148, 0.01, '#8B5A3C', { pos: [0, 0.11, 0] }, 22);
  mb.torus(0.16, 0.012, '#FFF8EE', { pos: [0, 0.09, 0], rot: [Math.PI / 2, 0, 0] }, Math.PI * 2, 4, 24);
  const g = new THREE.Group();
  g.name = 'bol';
  g.add(mb.mesh(vertexToon('critter'), 'bol'));
  return g;
}

function doudou(): THREE.Object3D {
  const mb = new MeshBuilder();
  mb.cone(0.07, 0.3, '#F28C38', { pos: [0, -0.06, 0], rot: [Math.PI, 0, 0] }, 10);
  for (const a of [-0.4, 0, 0.4]) mb.capsule(0.018, 0.07, '#5DAE4E', { pos: [Math.sin(a) * 0.04, 0.13, 0], rot: [0, 0, -a] }, 2, 6);
  mb.sphere(0.012, '#2B2633', { pos: [0.025, 0.05, 0.062] }, 6, 4);
  mb.sphere(0.012, '#2B2633', { pos: [-0.025, 0.05, 0.062] }, 6, 4);
  const g = new THREE.Group();
  g.name = 'doudou';
  g.add(mb.mesh(vertexToon('critter'), 'doudou'));
  return g;
}

const FACTORIES: Readonly<Record<string, Factory>> = { brosse, dentifrice, cuillere, bol, doudou };

/** Noms des objets factices disponibles. */
export const FALLBACK_PROP_NAMES = Object.keys(FACTORIES);

/**
 * PropLibrary factice : les objets sont créés à la première demande puis réutilisés.
 * `returnHome` retire simplement l'objet de la scène. `home` (facultatif) : parent pour les objets
 * posés (le bol de la vitrine, par exemple).
 */
export function createFallbackProps(): PropLibrary & { dispose(): void } {
  const made = new Map<string, THREE.Object3D>();
  const get = (name: string): THREE.Object3D | null => {
    let o = made.get(name);
    if (!o) {
      const f = FACTORIES[name];
      if (!f) return null;
      o = f();
      made.set(name, o);
    }
    return o;
  };
  return {
    get,
    attach(name: string, socket: THREE.Object3D, offset?: { pos?: V3; rot?: V3 }) {
      const o = get(name);
      if (!o) return;
      socket.add(o);
      const p = offset?.pos;
      const r = offset?.rot;
      o.position.set(p ? p[0] : 0, p ? p[1] : 0, p ? p[2] : 0);
      o.rotation.set(r ? r[0] : 0, r ? r[1] : 0, r ? r[2] : 0);
      o.visible = true;
    },
    returnHome(name: string) {
      made.get(name)?.removeFromParent();
    },
    names: () => Object.keys(FACTORIES),
    dispose() {
      for (const o of made.values()) {
        o.removeFromParent();
        o.traverse((x) => {
          if (x instanceof THREE.Mesh) x.geometry.dispose();
        });
      }
      made.clear();
    },
  };
}
