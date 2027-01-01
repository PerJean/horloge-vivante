import * as THREE from 'three';
import { MeshBuilder } from '../MeshBuilder';
import { LowBuilder } from '../house/build';
import { vertexToon } from '../materials';

/**
 * Modèles des objets (déjà agrandis ×1,5 à ×1,8 pour rester lisibles à 3 m).
 * Convention : l'ORIGINE de chaque objet est son point de saisie (voir PROP_GRIPS) ; +y = « haut » de l'objet.
 * Chaque objet simple = 1 maillage coloré par sommets (matériau partagé « objets »).
 */

export const PC = {
  rouge: '#E86A5A',
  rougeFonce: '#C8433A',
  moutarde: '#F2B84B',
  jaune: '#FFD25A',
  sarcelle: '#5FB3A9',
  sarcelleClair: '#7FD0C8',
  bleu: '#7FA7E0',
  rose: '#F4A7B9',
  violet: '#B07FD6',
  vert: '#9ED07F',
  blanc: '#FFFFFF',
  creme: '#FFF3DC',
  encre: '#3E3A48',
  bois: '#B9825A',
  boisFonce: '#8C5A3C',
  carotte: '#F28C38',
  fane: '#5DAE4E',
  pain: '#E8C48C',
  croute: '#C98B5B',
  confiture: '#D94B5A',
  chocolat: '#8B5A3C',
  orange: '#F2A65A',
} as const;

export function propMaterial(): THREE.MeshToonMaterial {
  return vertexToon('objets');
}

function mesh(mb: MeshBuilder, name: string): THREE.Mesh {
  const m = mb.mesh(propMaterial(), name);
  return m;
}

function group(name: string, ...children: THREE.Object3D[]): THREE.Group {
  const g = new THREE.Group();
  g.name = name;
  for (const c of children) g.add(c);
  return g;
}

// ───────────────────────────── Salle de bain ─────────────────────────────

/** Brosse à dents : origine au milieu du manche, poils vers +z en haut (+y). */
export function brosseADents(): THREE.Object3D {
  const mb = new LowBuilder();
  mb.capsule(0.018, 0.2, PC.rouge, { pos: [0, 0.02, 0] }, 3, 8);
  mb.roundedBox(0.045, 0.075, 0.03, 0.012, PC.blanc, { pos: [0, 0.16, 0] });
  mb.roundedBox(0.04, 0.06, 0.035, 0.01, PC.blanc, { pos: [0, 0.16, 0.025] });
  mb.roundedBox(0.042, 0.03, 0.02, 0.008, PC.sarcelleClair, { pos: [0, 0.16, 0.048] });
  mb.sphere(0.02, PC.blanc, { pos: [0, -0.09, 0], scale: [1, 0.6, 1] }, 8, 6);
  return mesh(mb, 'brosse_a_dents');
}

/** Tube de dentifrice couché selon x : origine au milieu, bouchon vers +x. */
export function dentifrice(): THREE.Object3D {
  const mb = new LowBuilder();
  mb.cylinder(0.04, 0.045, 0.2, PC.blanc, { rot: [0, 0, Math.PI / 2], scale: [1, 1, 0.75] }, 12);
  mb.cylinder(0.046, 0.046, 0.05, PC.sarcelle, { pos: [0.01, 0, 0], rot: [0, 0, Math.PI / 2], scale: [1, 1, 0.78] }, 12);
  mb.box(0.012, 0.02, 0.075, PC.blanc, { pos: [-0.105, 0, 0] });
  mb.cylinder(0.022, 0.026, 0.04, PC.rouge, { pos: [0.12, 0, 0], rot: [0, 0, Math.PI / 2] }, 10);
  return mesh(mb, 'dentifrice');
}

/** Gobelet : origine au centre du fond. */
export function verreDents(): THREE.Object3D {
  const mb = new LowBuilder();
  mb.cylinder(0.065, 0.055, 0.14, PC.sarcelleClair, { pos: [0, 0.07, 0] }, 14);
  mb.cylinder(0.055, 0.055, 0.005, '#5FAFA6', { pos: [0, 0.137, 0] }, 14);
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1;
    mb.sphere(0.012, PC.blanc, { pos: [Math.cos(a) * 0.066, 0.06 + i * 0.025, Math.sin(a) * 0.056], scale: [0.5, 1, 1] }, 6, 4);
  }
  return mesh(mb, 'verre_dents');
}

/** Serviette rose pendue : origine en haut au centre (crochet). */
export function serviette(): THREE.Object3D {
  const mb = new LowBuilder();
  mb.roundedBox(0.36, 0.5, 0.04, 0.02, PC.rose, { pos: [0, -0.27, 0.02] });
  mb.roundedBox(0.36, 0.04, 0.045, 0.015, PC.blanc, { pos: [0, -0.44, 0.022] });
  mb.roundedBox(0.36, 0.025, 0.045, 0.01, PC.blanc, { pos: [0, -0.39, 0.022] });
  mb.torus(0.03, 0.008, PC.blanc, { pos: [0, -0.01, 0.02] }, Math.PI * 2, 4, 8);
  return mesh(mb, 'serviette');
}

/** Éponge turquoise à gros trous, un peu de mousse sur un coin : origine au centre, à plat. */
export function eponge(): THREE.Object3D {
  const mb = new LowBuilder();
  mb.roundedBox(0.18, 0.085, 0.125, 0.032, '#35B8C9', {}, 2);
  const trous: [number, number, number, number][] = [
    [-0.055, 0.042, 0.025, 0.015], [0.0, 0.042, -0.03, 0.018], [0.05, 0.042, 0.02, 0.013], [-0.045, 0.042, -0.035, 0.011], [0.06, 0.042, -0.035, 0.01],
    [-0.045, 0.0, 0.062, 0.014], [0.01, 0.014, 0.062, 0.016], [0.058, -0.008, 0.062, 0.012], [-0.015, -0.022, 0.062, 0.01],
    [-0.05, -0.042, 0.0, 0.016], [0.02, -0.042, 0.03, 0.014], [0.045, -0.042, -0.03, 0.016],
  ];
  for (const [x, y, z, r] of trous) mb.sphere(r, '#1F8FA3', { pos: [x, y, z], scale: Math.abs(y) > 0.04 ? [1, 0.25, 1] : [1, 1, 0.25] }, 8, 5);
  return mesh(mb, 'eponge');
}

/** Douchette bleue à grosse pomme : origine au milieu du manche (vers +y la pomme, jet vers +z). */
export function douchette(): THREE.Object3D {
  const mb = new LowBuilder();
  const tete: [number, number, number] = [Math.PI / 2 - 0.25, 0, 0];
  mb.capsule(0.024, 0.15, '#3E8FD0', { pos: [0, 0, 0] }, 3, 10);
  mb.cylinder(0.03, 0.03, 0.03, PC.blanc, { pos: [0, 0.05, 0] }, 10);
  mb.cylinder(0.085, 0.04, 0.06, '#3E8FD0', { pos: [0, 0.145, 0.018], rot: tete }, 18);
  mb.cylinder(0.09, 0.09, 0.018, '#2F78B8', { pos: [0, 0.136, 0.052], rot: tete }, 18);
  mb.cylinder(0.07, 0.07, 0.006, PC.blanc, { pos: [0, 0.133, 0.063], rot: tete }, 16);
  return mesh(mb, 'douchette');
}

// ───────────────────────────── Cuisine ─────────────────────────────

/** Bol de chocolat : origine au centre du fond. */
export function bol(): THREE.Object3D {
  const mb = new LowBuilder();
  mb.lathe([[0.0, 0.0], [0.07, 0.0], [0.08, 0.01], [0.12, 0.06], [0.135, 0.12], [0.125, 0.125], [0.11, 0.07], [0.0, 0.065]], PC.sarcelle, {}, 20);
  mb.cylinder(0.118, 0.118, 0.01, PC.chocolat, { pos: [0, 0.1, 0] }, 20);
  mb.torus(0.13, 0.008, PC.blanc, { pos: [0, 0.122, 0], rot: [Math.PI / 2, 0, 0] }, Math.PI * 2, 4, 24);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    mb.sphere(0.014, PC.blanc, { pos: [Math.cos(a) * 0.118, 0.07, Math.sin(a) * 0.118], scale: [0.5, 1, 1] }, 6, 4);
  }
  return mesh(mb, 'bol');
}

/** Cuillère : origine sur le manche (prise), cuilleron vers +y. */
export function cuillere(): THREE.Object3D {
  const mb = new LowBuilder();
  mb.capsule(0.012, 0.18, '#D9E3EA', { pos: [0, 0.03, 0] }, 2, 6);
  mb.sphere(0.04, '#D9E3EA', { pos: [0, 0.17, 0.008], scale: [1, 1.35, 0.35] }, 10, 8);
  mb.sphere(0.016, PC.rouge, { pos: [0, -0.075, 0] }, 6, 4);
  return mesh(mb, 'cuillere');
}

/** Fourchette : origine sur le manche, dents vers +y. */
export function fourchette(): THREE.Object3D {
  const mb = new LowBuilder();
  mb.capsule(0.012, 0.16, '#D9E3EA', { pos: [0, 0.02, 0] }, 2, 6);
  mb.roundedBox(0.06, 0.035, 0.012, 0.005, '#D9E3EA', { pos: [0, 0.135, 0] });
  for (const x of [-0.022, -0.007, 0.007, 0.022]) mb.box(0.008, 0.07, 0.01, '#D9E3EA', { pos: [x, 0.185, 0] });
  mb.sphere(0.016, PC.sarcelle, { pos: [0, -0.07, 0] }, 6, 4);
  return mesh(mb, 'fourchette');
}

/** Tartine à la confiture en 4 morceaux (enfants m0…m3, cacher un morceau = une bouchée). Origine au centre. */
export function tartine(): THREE.Object3D {
  const g = group('tartine');
  const W = 0.2;
  const D = 0.13;
  for (let i = 0; i < 4; i++) {
    const mb = new LowBuilder();
    const x = -W / 2 + W / 8 + (i * W) / 4;
    mb.roundedBox(W / 4 - 0.002, 0.03, D, 0.01, PC.croute, { pos: [x, 0, 0] });
    mb.roundedBox(W / 4 - 0.012, 0.012, D - 0.02, 0.005, PC.pain, { pos: [x, 0.012, 0] });
    mb.roundedBox(W / 4 - 0.016, 0.01, D - 0.03, 0.004, PC.confiture, { pos: [x, 0.02, 0] });
    const m = mesh(mb, `m${i}`);
    g.add(m);
  }
  return g;
}

/** Verre de lait : origine au centre du fond. */
export function verreLait(): THREE.Object3D {
  const mb = new LowBuilder();
  mb.cylinder(0.06, 0.05, 0.16, '#E3F1F6', { pos: [0, 0.08, 0] }, 14);
  mb.cylinder(0.055, 0.047, 0.13, PC.blanc, { pos: [0, 0.07, 0] }, 14);
  mb.cylinder(0.054, 0.054, 0.004, '#FFFDF8', { pos: [0, 0.137, 0] }, 14);
  mb.box(0.012, 0.09, 0.004, PC.blanc, { pos: [-0.035, 0.09, 0.052], rot: [0, -0.5, 0] });
  return mesh(mb, 'verre_lait');
}

/** Assiette avec purée, petits pois et carottes (enfant « repas » à réduire au fil du repas). Origine au fond. */
export function assiette(): THREE.Object3D {
  const plate = new LowBuilder();
  plate.lathe([[0.0, 0.0], [0.11, 0.0], [0.12, 0.012], [0.19, 0.03], [0.2, 0.036], [0.185, 0.036], [0.12, 0.02], [0.0, 0.016]], PC.blanc, {}, 28);
  plate.torus(0.175, 0.006, PC.bleu, { pos: [0, 0.032, 0], rot: [Math.PI / 2, 0, 0] }, Math.PI * 2, 4, 28);
  const food = new LowBuilder();
  food.dome(0.08, '#F5E2A8', { pos: [-0.03, 0.0, 0], scale: [1.2, 0.6, 1] }, 14, 6);
  food.sphere(0.012, '#FFF3B0', { pos: [-0.03, 0.05, 0] }, 6, 4);
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9;
    food.sphere(0.018, '#7DBA62', { pos: [0.075 + Math.cos(a) * 0.03, 0.012, 0.03 + Math.sin(a) * 0.035] }, 6, 4);
  }
  for (let i = 0; i < 4; i++) food.cylinder(0.025, 0.025, 0.012, PC.carotte, { pos: [0.04 + i * 0.02, 0.01, -0.07 + (i % 2) * 0.015] }, 10);
  const repas = mesh(food, 'repas');
  repas.position.y = 0.018;
  return group('assiette', mesh(plate, 'assiette_porcelaine'), repas);
}

/** Pain au chocolat en 3 morceaux (m0…m2). Origine au centre. */
export function painChocolat(): THREE.Object3D {
  const g = group('pain_chocolat');
  for (let i = 0; i < 3; i++) {
    const mb = new LowBuilder();
    const x = -0.075 + i * 0.075;
    mb.roundedBox(0.074, 0.06, 0.12, 0.022, '#E3A857', { pos: [x, 0, 0] });
    mb.roundedBox(0.07, 0.01, 0.1, 0.004, '#F0C27A', { pos: [x, 0.028, 0] });
    if (i > 0) mb.cylinder(0.012, 0.012, 0.125, '#6A3E2A', { pos: [x - 0.037, 0.0, 0], rot: [Math.PI / 2, 0, 0] }, 6);
    g.add(mesh(mb, `m${i}`));
  }
  return g;
}

/** Pot de compote : origine au fond. */
export function compote(): THREE.Object3D {
  const mb = new LowBuilder();
  mb.cylinder(0.055, 0.045, 0.1, PC.blanc, { pos: [0, 0.05, 0] }, 14);
  mb.cylinder(0.056, 0.056, 0.04, PC.vert, { pos: [0, 0.05, 0] }, 14);
  mb.sphere(0.018, PC.rouge, { pos: [0, 0.05, 0.054], scale: [1, 1, 0.3] }, 6, 4);
  mb.cylinder(0.05, 0.05, 0.004, '#F2D27A', { pos: [0, 0.098, 0] }, 14);
  return mesh(mb, 'compote');
}

/** Bol de soupe orange avec croûtons : origine au fond. */
export function soupe(): THREE.Object3D {
  const mb = new LowBuilder();
  mb.lathe([[0.0, 0.0], [0.07, 0.0], [0.08, 0.01], [0.13, 0.06], [0.145, 0.11], [0.135, 0.115], [0.12, 0.065], [0.0, 0.06]], PC.blanc, {}, 20);
  mb.torus(0.14, 0.008, PC.rouge, { pos: [0, 0.11, 0], rot: [Math.PI / 2, 0, 0] }, Math.PI * 2, 4, 24);
  mb.cylinder(0.128, 0.128, 0.01, PC.orange, { pos: [0, 0.095, 0] }, 20);
  for (const [x, z] of [[0.03, 0.02], [-0.04, 0.03], [0.01, -0.05], [-0.05, -0.02]] as const) {
    mb.box(0.025, 0.018, 0.025, '#E3A857', { pos: [x, 0.104, z], rot: [0, x * 20, 0] });
  }
  return mesh(mb, 'soupe');
}

/** Pot de yaourt : origine au fond. */
export function yaourt(): THREE.Object3D {
  const mb = new LowBuilder();
  mb.cylinder(0.05, 0.04, 0.1, PC.blanc, { pos: [0, 0.05, 0] }, 14);
  mb.cylinder(0.051, 0.045, 0.045, PC.rose, { pos: [0, 0.055, 0] }, 14);
  mb.cylinder(0.056, 0.056, 0.008, '#D9E3EA', { pos: [0, 0.102, 0] }, 14);
  mb.sphere(0.014, PC.rouge, { pos: [0, 0.055, 0.047], scale: [1, 1, 0.3] }, 6, 4);
  return mesh(mb, 'yaourt');
}

// ───────────────────────────── Salon ─────────────────────────────

const CUBE_COLS = ['#E8574B', '#F2B84B', '#5FB3A9', '#7FA7E0', '#B07FD6', '#9ED07F'];

/** Six cubes de 0,16 (enfants cube0…cube5, posés en petit tas). Origine : centre du tas, au sol. */
export function cubes(): THREE.Object3D {
  const g = group('cubes');
  const s = 0.16;
  const layout: [number, number, number][] = [[-0.2, 0, 0.02], [0.0, 0, -0.04], [0.2, 0, 0.03], [-0.1, s, 0.0], [0.1, s, -0.02], [0.0, 2 * s, -0.01]];
  CUBE_COLS.forEach((c, i) => {
    const mb = new LowBuilder();
    mb.roundedBox(s, s, s, 0.025, c, {});
    // une petite étoile claire sur la face avant
    mb.cylinder(0.035, 0.035, 0.006, '#FFFFFF', { pos: [0, 0, s / 2], rot: [Math.PI / 2, 0, 0] }, 5);
    const m = mesh(mb, `cube${i}`);
    m.geometry.translate(0, s / 2, 0);
    const p = layout[i] as [number, number, number];
    m.position.set(p[0], p[1], p[2]);
    m.rotation.y = (i * 0.37) % 0.4 - 0.2;
    g.add(m);
  });
  return g;
}

/**
 * Petit train sur rail circulaire r 0,75 (enfants rail, loco, wagon1, wagon2). Origine : centre du cercle.
 * Faire tourner le groupe autour de y fait rouler le train (le rail est symétrique).
 */
export function train(): THREE.Object3D {
  const R = 0.75;
  const rail = new LowBuilder();
  rail.torus(R - 0.035, 0.012, '#B9825A', { rot: [Math.PI / 2, 0, 0], pos: [0, 0.012, 0] }, Math.PI * 2, 4, 48);
  rail.torus(R + 0.035, 0.012, '#B9825A', { rot: [Math.PI / 2, 0, 0], pos: [0, 0.012, 0] }, Math.PI * 2, 4, 48);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    rail.box(0.03, 0.012, 0.12, '#8C5A3C', { pos: [Math.cos(a) * R, 0.004, Math.sin(a) * R], rot: [0, -a, 0] });
  }
  const g = group('train', mesh(rail, 'rail'));
  const car = (name: string, build: (mb: MeshBuilder) => void, a: number) => {
    const mb = new LowBuilder();
    build(mb);
    // roues
    for (const sx of [-0.06, 0.06]) for (const sz of [-0.055, 0.055]) {
      mb.cylinder(0.03, 0.03, 0.02, PC.encre, { pos: [sx, 0.03, sz], rot: [Math.PI / 2, 0, 0] }, 10);
    }
    const m = mesh(mb, name);
    // le wagon roule vers +x local ; on le place sur le cercle, tangent
    m.position.set(Math.cos(a) * R, 0.02, Math.sin(a) * R);
    m.rotation.y = -a - Math.PI / 2;
    g.add(m);
  };
  car('loco', (mb) => {
    mb.roundedBox(0.2, 0.08, 0.12, 0.02, PC.rouge, { pos: [0, 0.07, 0] });
    mb.roundedBox(0.09, 0.1, 0.12, 0.02, PC.rouge, { pos: [-0.06, 0.15, 0] });
    mb.roundedBox(0.11, 0.02, 0.14, 0.01, PC.encre, { pos: [-0.06, 0.205, 0] });
    mb.cylinder(0.04, 0.04, 0.11, PC.moutarde, { pos: [0.05, 0.13, 0], rot: [0, 0, Math.PI / 2] }, 12);
    mb.cylinder(0.02, 0.028, 0.07, PC.encre, { pos: [0.07, 0.19, 0] }, 8);
    mb.sphere(0.018, PC.jaune, { pos: [0.11, 0.13, 0] }, 6, 4);
  }, 0);
  car('wagon1', (mb) => {
    mb.roundedBox(0.18, 0.08, 0.12, 0.02, PC.sarcelle, { pos: [0, 0.07, 0] });
    mb.sphere(0.04, PC.jaune, { pos: [-0.03, 0.13, 0] }, 8, 6);
    mb.roundedBox(0.05, 0.05, 0.05, 0.01, PC.violet, { pos: [0.04, 0.13, 0] });
  }, -0.32);
  car('wagon2', (mb) => {
    mb.roundedBox(0.18, 0.08, 0.12, 0.02, PC.bleu, { pos: [0, 0.07, 0] });
    mb.cone(0.05, 0.08, PC.carotte, { pos: [0, 0.14, 0], rot: [0, 0, Math.PI / 2] }, 8);
  }, -0.62);
  return g;
}

/** Xylophone (5 lames colorées) : origine au centre, au sol. */
export function xylophone(): THREE.Object3D {
  const mb = new LowBuilder();
  for (const sz of [-0.08, 0.08]) mb.roundedBox(0.5, 0.04, 0.04, 0.012, PC.bois, { pos: [0, 0.03, sz], rot: [0, sz > 0 ? -0.12 : 0.12, 0] });
  const cols = ['#E8574B', '#F2B84B', '#9ED07F', '#7FA7E0', '#B07FD6'];
  cols.forEach((c, i) => {
    const x = -0.18 + i * 0.09;
    const len = 0.26 - i * 0.025;
    mb.roundedBox(0.07, 0.025, len, 0.01, c, { pos: [x, 0.065, 0] });
    for (const sz of [-0.08, 0.08]) mb.sphere(0.008, '#D9E3EA', { pos: [x, 0.08, sz * (len / 0.26)] }, 4, 3);
  });
  return mesh(mb, 'xylophone');
}

/** Baguette de xylophone : origine au bout du manche, boule vers +y. */
export function baguette(name = 'baguette', ball: THREE.ColorRepresentation = PC.rouge): THREE.Object3D {
  const mb = new LowBuilder();
  mb.cylinder(0.01, 0.01, 0.22, PC.boisFonce, { pos: [0, 0.1, 0] }, 6);
  mb.sphere(0.03, ball, { pos: [0, 0.22, 0] }, 10, 8);
  return mesh(mb, name);
}

// ───────────────────────────── Chambre / entrée ─────────────────────────────

/** Doudou carotte en peluche (avec un petit visage) : origine au milieu (là où on le serre). */
export function doudou(): THREE.Object3D {
  const mb = new LowBuilder();
  mb.capsule(0.07, 0.16, PC.carotte, { pos: [0, 0.0, 0], scale: [1, 1, 0.85] }, 4, 10);
  mb.cone(0.07, 0.1, PC.carotte, { pos: [0, -0.16, 0], rot: [Math.PI, 0, 0], scale: [1, 1, 0.85] }, 10);
  for (let i = 0; i < 3; i++) {
    const a = (i - 1) * 0.45;
    mb.capsule(0.03, 0.1, PC.fane, { pos: [Math.sin(a) * 0.05, 0.19, 0], rot: [0, 0, -a], scale: [1, 1, 0.6] }, 3, 6);
  }
  for (let i = 0; i < 3; i++) mb.box(0.08, 0.008, 0.01, '#D9772C', { pos: [0, -0.05 - i * 0.05, 0.058], rot: [0, 0, 0.15 * (i - 1)] });
  for (const x of [-0.028, 0.028]) mb.sphere(0.013, PC.encre, { pos: [x, 0.06, 0.058] }, 6, 4);
  for (const x of [-0.045, 0.045]) mb.sphere(0.014, PC.rose, { pos: [x, 0.035, 0.054], scale: [1, 0.6, 0.4] }, 6, 4);
  mb.torus(0.012, 0.004, PC.encre, { pos: [0, 0.035, 0.06], rot: [0, 0, Math.PI] }, Math.PI, 3, 6);
  return mesh(mb, 'doudou');
}

/** Cartable rouge : origine à la poignée du haut (pendu à la patère). */
export function cartable(): THREE.Object3D {
  const mb = new LowBuilder();
  mb.roundedBox(0.34, 0.38, 0.16, 0.05, '#E8574B', { pos: [0, -0.24, 0] });
  mb.roundedBox(0.35, 0.2, 0.04, 0.03, '#C8433A', { pos: [0, -0.15, 0.075] });
  mb.roundedBox(0.07, 0.06, 0.02, 0.01, PC.jaune, { pos: [0, -0.24, 0.1] });
  mb.torus(0.05, 0.014, '#C8433A', { pos: [0, -0.04, 0] }, Math.PI, 4, 8);
  for (const sx of [-0.1, 0.1]) mb.box(0.04, 0.34, 0.012, '#A8372F', { pos: [sx, -0.24, -0.085] });
  mb.cylinder(0.035, 0.035, 0.01, '#FFFFFF', { pos: [0.1, -0.32, 0.085], rot: [Math.PI / 2, 0, 0] }, 5);
  return mesh(mb, 'cartable');
}

/** Réveil rouge à cloches : origine au centre du dessous. */
export function reveil(): THREE.Object3D {
  const mb = new LowBuilder();
  mb.cylinder(0.09, 0.09, 0.07, PC.rouge, { pos: [0, 0.11, 0], rot: [Math.PI / 2, 0, 0] }, 18);
  mb.cylinder(0.075, 0.075, 0.012, PC.creme, { pos: [0, 0.11, 0.035], rot: [Math.PI / 2, 0, 0] }, 18);
  mb.box(0.01, 0.05, 0.006, PC.encre, { pos: [0, 0.13, 0.044] });
  mb.box(0.04, 0.01, 0.006, PC.encre, { pos: [0.015, 0.11, 0.044] });
  for (const sx of [-1, 1]) {
    mb.dome(0.045, PC.jaune, { pos: [sx * 0.06, 0.19, 0], rot: [0, 0, -sx * 0.5] }, 10, 5);
    mb.cylinder(0.008, 0.012, 0.04, PC.encre, { pos: [sx * 0.06, 0.025, 0], rot: [0, 0, sx * 0.4] }, 5);
  }
  mb.cylinder(0.006, 0.006, 0.06, PC.encre, { pos: [0, 0.215, 0] }, 4);
  mb.sphere(0.012, PC.encre, { pos: [0, 0.245, 0] }, 6, 4);
  return mesh(mb, 'reveil');
}

// ───────────────────────────── Jardin ─────────────────────────────

/** Arrosoir : origine à la poignée du haut, bec vers +x. */
export function arrosoir(): THREE.Object3D {
  const mb = new LowBuilder();
  mb.cylinder(0.11, 0.12, 0.2, PC.sarcelle, { pos: [0, -0.2, 0] }, 16);
  mb.cylinder(0.112, 0.112, 0.03, '#4E9C93', { pos: [0, -0.11, 0] }, 16);
  mb.cylinder(0.018, 0.03, 0.28, PC.sarcelle, { pos: [0.18, -0.16, 0], rot: [0, 0, -0.9] }, 8);
  mb.cylinder(0.045, 0.025, 0.04, PC.jaune, { pos: [0.29, -0.08, 0], rot: [0, 0, -0.9] }, 10);
  mb.torus(0.08, 0.015, '#4E9C93', { pos: [-0.02, -0.06, 0], rot: [0, 0, 0] }, Math.PI, 4, 10);
  mb.sphere(0.035, PC.jaune, { pos: [-0.05, -0.2, 0.11], scale: [1, 1, 0.3] }, 8, 6);
  return mesh(mb, 'arrosoir');
}

/** Carotte : origine à la base des fanes (on la tire par là), racine vers −y. */
export function carotte(): THREE.Object3D {
  const mb = new LowBuilder();
  mb.cone(0.06, 0.26, PC.carotte, { pos: [0, -0.13, 0], rot: [Math.PI, 0, 0] }, 10);
  mb.sphere(0.06, PC.carotte, { pos: [0, -0.005, 0], scale: [1, 0.4, 1] }, 10, 6);
  for (let i = 0; i < 3; i++) mb.box(0.06, 0.006, 0.006, '#D9772C', { pos: [0, -0.06 - i * 0.05, 0.045 - i * 0.008] });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    mb.cone(0.03, 0.2, PC.fane, { pos: [Math.cos(a) * 0.02, 0.1, Math.sin(a) * 0.02], rot: [Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3] }, 5);
  }
  return mesh(mb, 'carotte');
}

/** Baguette à bulles : origine au bout du manche, anneau vers +y. */
export function baguetteBulles(): THREE.Object3D {
  const mb = new LowBuilder();
  mb.cylinder(0.012, 0.012, 0.24, PC.rose, { pos: [0, 0.12, 0] }, 6);
  mb.torus(0.055, 0.012, PC.jaune, { pos: [0, 0.3, 0] }, Math.PI * 2, 6, 16);
  return mesh(mb, 'baguette_bulles');
}

/** Points de saisie (documentation pour l'animation). */
export const PROP_GRIPS: Readonly<Record<string, string>> = {
  brosse_a_dents: 'milieu du manche ; tête et poils en haut (+y), poils vers +z',
  dentifrice: 'milieu du tube couché selon x, bouchon vers +x',
  verre_dents: 'centre du fond',
  serviette: 'haut au centre (crochet), pend vers −y',
  eponge: 'centre, à plat',
  douchette: 'milieu du manche, pommeau vers +y, jet vers +z',
  bol: 'centre du fond',
  cuillere: 'manche, cuilleron vers +y',
  fourchette: 'manche, dents vers +y',
  tartine: 'centre ; enfants m0…m3 = 4 bouchées (de −x à +x)',
  verre_lait: 'centre du fond',
  assiette: 'centre du fond ; enfant « repas » à réduire (scale) pendant le repas',
  pain_chocolat: 'centre ; enfants m0…m2 = 3 bouchées',
  compote: 'centre du fond',
  soupe: 'centre du fond',
  yaourt: 'centre du fond',
  livre: 'bas de la reliure ; pages tournées vers +z, voir BookControl',
  cubes: 'centre du tas, au sol ; enfants cube0…cube5 (origine = dessous du cube)',
  train: 'centre du rail (r 0,75) ; tourner le groupe autour de y fait rouler le train',
  xylophone: 'centre, au sol',
  baguette: 'bout du manche, boule vers +y',
  baguette2: 'bout du manche, boule vers +y',
  doudou: 'milieu (on le serre), fanes vers +y, visage vers +z',
  cartable: 'poignée du haut ; dos (bretelles) vers −z',
  reveil: 'centre du dessous, cadran vers +z',
  arrosoir: 'poignée du haut, bec vers +x',
  carotte: 'base des fanes, racine vers −y',
  baguette_bulles: 'bout du manche, anneau vers +y',
};
