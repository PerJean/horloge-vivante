import * as THREE from 'three';
import type { PropLibrary, V3 } from '../contracts';
import { createBook, type BookControl } from './book';
import * as M from './models';

/**
 * Bibliothèque d'objets : chaque objet est construit UNE fois au démarrage, a une place d'origine
 * (un emplacement nommé du décor + un décalage) et une visibilité d'origine (les objets « rangés »
 * — vaisselle, jouets du coffre — sont cachés à la maison et apparaissent quand on les attache).
 *
 *   props.attach('brosse_a_dents', rig.sockets.handR, { pos: [0, 0.02, 0], rot: [0, 0, 0] });
 *   props.returnHome('brosse_a_dents');
 *   props.get('livre');            // Object3D (ou null)
 *   props.book.setOpen(0.85);      // commandes du livre
 */

export interface PropHome {
  /** Nom de l'emplacement (parts['place_…'] de la maison). */
  place: string;
  pos?: V3;
  rot?: V3;
  /** Visible quand il est à sa place (false = rangé hors champ). */
  visible: boolean;
}

interface Entry {
  obj: THREE.Object3D;
  home: PropHome;
  homeParent: THREE.Object3D;
}

export interface PropLibraryImpl extends PropLibrary {
  /** Commandes du livre (couverture, double page, ouverture, page qui tourne). */
  readonly book: BookControl;
  /** Remet tous les objets à leur place. */
  returnAll(): void;
  /** Place d'origine (lecture seule) : utile au metteur en scène pour aller chercher un objet. */
  homeOf(name: string): PropHome | null;
  /** Position monde actuelle de la place d'origine d'un objet (écrite dans `out`). */
  homeWorldPos(name: string, out: THREE.Vector3): THREE.Vector3 | null;
  dispose(): void;
}

/** Places d'origine (emplacements créés par les pièces et le jardin). */
export const PROP_HOMES: Readonly<Record<string, PropHome>> = {
  // Salle de bain : tablette sous le miroir (gobelet + brosse à z −1,15, tube à z −0,65), crochet
  verre_dents: { place: 'place_tablette', pos: [0.0, 0.0, -0.25], visible: true },
  brosse_a_dents: { place: 'place_tablette', pos: [0.012, 0.15, -0.255], rot: [0.0, 0, 0.18], visible: true },
  dentifrice: { place: 'place_tablette', pos: [0.0, 0.035, 0.2], rot: [0, Math.PI / 2, 0], visible: true },
  serviette: { place: 'place_crochet', pos: [0, 0.0, 0.0], visible: true },
  eponge: { place: 'place_eponge', rot: [0, 0.25, 0], visible: true },
  douchette: { place: 'place_douchette', rot: [0.5, 0, -Math.PI / 2 - 0.12], visible: true },
  // Cuisine : posés sur la table devant la chaise du lapin, mais rangés (cachés) tant qu'on ne mange pas
  bol: { place: 'place_table', pos: [0, 0, 0.02], visible: false },
  cuillere: { place: 'place_table', pos: [0.22, 0.012, 0.06], rot: [-Math.PI / 2, 0, -0.3], visible: false },
  tartine: { place: 'place_table', pos: [-0.25, 0.02, 0.06], rot: [0, 0.3, 0], visible: false },
  verre_lait: { place: 'place_table', pos: [0.28, 0, -0.06], visible: false },
  assiette: { place: 'place_table', pos: [0, 0, 0.02], visible: false },
  fourchette: { place: 'place_table', pos: [0.25, 0.012, 0.07], rot: [-Math.PI / 2, 0, -0.2], visible: false },
  pain_chocolat: { place: 'place_table', pos: [-0.22, 0.03, 0.05], rot: [0, -0.3, 0], visible: false },
  compote: { place: 'place_table', pos: [0.22, 0, -0.04], visible: false },
  soupe: { place: 'place_table', pos: [0, 0, 0.02], visible: false },
  yaourt: { place: 'place_table', pos: [0.24, 0, -0.05], visible: false },
  // Salon : le livre fermé sur le guéridon ; les jouets rangés dans le coffre
  livre: { place: 'place_gueridon', pos: [-0.12, 0.02, 0.1], rot: [0, -0.6, Math.PI / 2], visible: true },
  cubes: { place: 'place_coffre', pos: [0, 0, 0], visible: false },
  train: { place: 'place_coffre', pos: [0, 0, 0], visible: false },
  xylophone: { place: 'place_coffre', pos: [0, 0, 0], visible: false },
  baguette: { place: 'place_coffre', pos: [0, 0, 0], visible: false },
  baguette2: { place: 'place_coffre', pos: [0, 0, 0], visible: false },
  // Chambre : doudou sur la couette, réveil sur la table de chevet
  doudou: { place: 'place_lit', pos: [0, 0.07, 0], rot: [-1.35, 0.5, 0.2], visible: true },
  reveil: { place: 'place_chevet', pos: [0, 0, 0], rot: [0, -0.25, 0], visible: true },
  // Entrée : cartable sur la patère du milieu
  cartable: { place: 'place_patere', pos: [0, 0.04, 0.06], visible: true },
  // Jardin
  arrosoir: { place: 'place_arrosoir', pos: [0, 0.34, 0], rot: [0, 0.5, 0], visible: true },
  carotte: { place: 'place_carotte', pos: [0, 0, 0], visible: true },
  baguette_bulles: { place: 'place_terrasse', pos: [0, 0, 0], rot: [0, 0, Math.PI / 2], visible: false },
};

const BUILDERS: Readonly<Record<string, () => THREE.Object3D>> = {
  brosse_a_dents: M.brosseADents,
  dentifrice: M.dentifrice,
  verre_dents: M.verreDents,
  serviette: M.serviette,
  eponge: M.eponge,
  douchette: M.douchette,
  bol: M.bol,
  cuillere: M.cuillere,
  tartine: M.tartine,
  verre_lait: M.verreLait,
  assiette: M.assiette,
  fourchette: M.fourchette,
  pain_chocolat: M.painChocolat,
  compote: M.compote,
  soupe: M.soupe,
  yaourt: M.yaourt,
  cubes: M.cubes,
  train: M.train,
  xylophone: M.xylophone,
  baguette: () => M.baguette('baguette', '#E86A5A'),
  baguette2: () => M.baguette('baguette2', '#7FA7E0'),
  doudou: M.doudou,
  cartable: M.cartable,
  reveil: M.reveil,
  arrosoir: M.arrosoir,
  carotte: M.carotte,
  baguette_bulles: M.baguetteBulles,
};

function applyTransform(o: THREE.Object3D, pos?: V3, rot?: V3): void {
  if (pos) o.position.set(pos[0], pos[1], pos[2]);
  else o.position.set(0, 0, 0);
  if (rot) o.rotation.set(rot[0], rot[1], rot[2]);
  else o.rotation.set(0, 0, 0);
  o.scale.set(1, 1, 1);
}

/**
 * Crée tous les objets et les pose à leur place. `places` : emplacements nommés du décor ;
 * un objet dont la place est absente est rangé dans `fallback` (caché).
 */
export function createPropLibrary(places: Readonly<Record<string, THREE.Object3D>>, fallback: THREE.Object3D): PropLibraryImpl {
  const entries = new Map<string, Entry>();
  const book = createBook();

  const register = (name: string, obj: THREE.Object3D) => {
    const home = PROP_HOMES[name] ?? { place: '', visible: false };
    const homeParent = places[home.place] ?? fallback;
    obj.name = name;
    entries.set(name, { obj, home, homeParent });
  };
  for (const [name, build] of Object.entries(BUILDERS)) register(name, build());
  register('livre', book.object);

  const lib: PropLibraryImpl = {
    book,
    get(name: string): THREE.Object3D | null {
      return entries.get(name)?.obj ?? null;
    },
    attach(name: string, socket: THREE.Object3D, offset?: { pos?: V3; rot?: V3 }): void {
      const e = entries.get(name);
      if (!e) return;
      socket.add(e.obj);
      applyTransform(e.obj, offset?.pos, offset?.rot);
      e.obj.visible = true;
    },
    returnHome(name: string): void {
      const e = entries.get(name);
      if (!e) return;
      e.homeParent.add(e.obj);
      applyTransform(e.obj, e.home.pos, e.home.rot);
      e.obj.visible = e.home.visible;
      if (name === 'livre') {
        book.setTurn(0);
        book.setOpen(0);
      }
    },
    names(): string[] {
      return [...entries.keys()];
    },
    returnAll(): void {
      for (const n of entries.keys()) lib.returnHome(n);
    },
    homeOf(name: string): PropHome | null {
      return entries.get(name)?.home ?? null;
    },
    homeWorldPos(name: string, out: THREE.Vector3): THREE.Vector3 | null {
      const e = entries.get(name);
      if (!e) return null;
      const p = e.home.pos ?? [0, 0, 0];
      out.set(p[0], p[1], p[2]);
      e.homeParent.updateWorldMatrix(true, false);
      return out.applyMatrix4(e.homeParent.matrixWorld);
    },
    dispose(): void {
      for (const e of entries.values()) {
        e.obj.removeFromParent();
        e.obj.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose();
        });
      }
      entries.clear();
    },
  };
  lib.returnAll();
  return lib;
}
