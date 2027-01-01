import * as THREE from 'three';
import { pictoSortie, ficheSortie, type GenreSortie } from '../../core/activities/sorties';
import type { SkyState } from '../../core/sky';
import { pictoSvg } from '../../ui/icons';
import type { V3 } from '../contracts';
import { blob, LowBuilder } from '../house/build';
import { C } from '../house/palette';
import { basic, vertexToon } from '../materials';
import { budgetOf, disposeGeometries, type BudgetStats } from '../village/common';
import { defaultTextureFactory, type TextureFactory } from '../village/geo';
import { ALLEE, ROUTE_SITE } from './layout';

/**
 * LA SORTIE : la petite voiture de Lapinou (garée devant la maison), sa pancarte qui montre le dessin du
 * lieu, et le bout de route. Un seul décor pour toutes les sorties. update() ne fait aucune allocation.
 */
export interface RouteControls {
  /** Dessin de la pancarte ; null = pas de pancarte (voiture garée à la maison). */
  setDestination(genre: GenreSortie | null): void;
  /** Gare la voiture à la maison, ou la pose sur la route. */
  place(ou: 'maison' | 'route'): void;
  /** Avance sur l'allée de la maison : u de 0 à 1. */
  drive(sens: 'aller' | 'retour', u: number): void;
  /** Vitesse visée du paysage (u/s) quand la voiture est sur la route ; `net` = sans accélération. */
  setSpeed(v: number, net?: boolean): void;
}

export interface RouteSet extends RouteControls {
  readonly group: THREE.Group;
  /** `voiture` : la caisse, à laquelle s'attache le conducteur. */
  readonly parts: Readonly<Record<string, THREE.Object3D>>;
  /** Lampe du soir et veilleuse, sur la route. */
  readonly focus: { lampPos: V3; nightLightPos: V3 };
  applySky(sky: SkyState): void;
  update(dt: number): void;
  stats(): BudgetStats;
  dispose(): void;
}

const ROUE_R = 0.27;
/** Le paysage se répète tous les 16 u : il recule, puis saute d'une période sans que cela se voie. */
const PERIODE = 16;
const COPIES = 4;

function buildCaisse(): THREE.BufferGeometry {
  const mb = new LowBuilder();
  const rouge = C.rouge;
  // plancher, avant, arrière et flancs : l'habitacle reste ouvert
  mb.box(1.0, 0.1, 2.1, '#B9483B', { pos: [0, 0.3, 0] });
  mb.roundedBox(1.16, 0.5, 0.88, 0.14, rouge, { pos: [0, 0.54, 0.74] });
  mb.roundedBox(1.16, 0.52, 0.66, 0.14, rouge, { pos: [0, 0.55, -0.82] });
  for (const s of [-1, 1]) {
    mb.roundedBox(0.15, 0.42, 1.1, 0.06, rouge, { pos: [s * 0.5, 0.5, -0.05] });
    // garde-boue et baguette crème
    for (const z of [0.68, -0.72]) {
      mb.cylinder(0.34, 0.34, 0.2, '#CF5546', { pos: [s * 0.53, 0.36, z], rot: [0, 0, Math.PI / 2] }, 14);
    }
    mb.box(0.02, 0.06, 0.9, C.creme, { pos: [s * 0.585, 0.56, -0.02] });
    // phares
    mb.cylinder(0.13, 0.13, 0.1, C.creme, { pos: [s * 0.36, 0.62, 1.18], rot: [Math.PI / 2, 0, 0] }, 12);
  }
  // siège, dossier
  mb.roundedBox(0.72, 0.12, 0.5, 0.05, C.creme, { pos: [0, 0.36, -0.1] });
  mb.roundedBox(0.72, 0.5, 0.14, 0.06, C.creme, { pos: [0, 0.68, -0.44] });
  // pare-chocs, calandre
  mb.roundedBox(1.2, 0.11, 0.12, 0.05, '#E9E2D6', { pos: [0, 0.32, 1.2] });
  mb.roundedBox(1.2, 0.11, 0.12, 0.05, '#E9E2D6', { pos: [0, 0.32, -1.18] });
  mb.roundedBox(0.36, 0.14, 0.05, 0.02, '#8E3A30', { pos: [0, 0.52, 1.19] });
  // volant et sa colonne
  mb.cylinder(0.025, 0.025, 0.3, C.encre, { pos: [0, 0.78, 0.42], rot: [-1.0, 0, 0] }, 6);
  mb.torus(0.15, 0.025, C.encre, { pos: [0, 0.86, 0.3], rot: [-0.5, 0, 0] });
  return mb.geometry();
}

function buildRoue(): THREE.BufferGeometry {
  const mb = new LowBuilder();
  const rot: V3 = [0, 0, Math.PI / 2];
  mb.cylinder(ROUE_R, ROUE_R, 0.17, '#4A4352', { rot }, 16);
  mb.cylinder(0.15, 0.15, 0.19, C.creme, { rot }, 12);
  // rayons : on voit la roue tourner
  for (let i = 0; i < 3; i++) mb.box(0.2, 0.05, 0.27, C.moutarde, { rot: [(i * Math.PI) / 3, 0, 0] });
  return mb.geometry();
}

function buildPancarte(): THREE.BufferGeometry {
  const mb = new LowBuilder();
  for (const s of [-1, 1]) mb.cylinder(0.035, 0.035, 1.25, C.boisFonce, { pos: [s * 0.3, 1.38, 0] }, 7);
  mb.roundedBox(1.2, 1.12, 0.08, 0.05, C.bois, { pos: [0, 2.4, 0] });
  return mb.geometry();
}

function buildValise(): THREE.BufferGeometry {
  const mb = new LowBuilder();
  mb.roundedBox(0.72, 0.42, 0.24, 0.06, C.moutarde, { pos: [0, 1.0, -1.02] });
  for (const s of [-1, 1]) mb.box(0.06, 0.44, 0.26, C.boisFonce, { pos: [s * 0.2, 1.0, -1.02] });
  mb.torus(0.09, 0.02, C.boisFonce, { pos: [0, 1.21, -1.02] }, Math.PI);
  return mb.geometry();
}

/** Le sol : une bande d'herbe dans la mer, et la route au milieu. */
function buildSol(): THREE.BufferGeometry {
  const mb = new LowBuilder();
  const long = 62;
  const z = -7;
  mb.box(23, 0.4, long, C.sable, { pos: [-2, -0.3, z] });
  mb.box(21.5, 0.1, long, C.herbe, { pos: [-2, -0.05, z] });
  mb.box(2.5, 0.04, long, '#CFC6BC', { pos: [0, 0.01, z] });
  for (const s of [-1, 1]) mb.box(0.1, 0.04, long, C.creme, { pos: [s * 1.2, 0.03, z] });
  return mb.geometry();
}

/** Ce qui défile : pointillés, arbres, buissons, fleurs, touffes claires. */
function buildPaysage(): THREE.BufferGeometry {
  const mb = new LowBuilder();
  const arbres: [number, number, number][] = [[-4.6, 1.5, 0.85], [-7.4, 5.2, 1.1], [-5.2, 9.3, 1.0], [-9.2, 12.4, 1.2], [-4.2, 13.6, 0.75]];
  const buissons: [number, number, number][] = [[-2.9, 4.0, 0.3], [-3.4, 11.3, 0.36], [-6.2, 2.9, 0.42], [-2.6, 15.2, 0.26]];
  const fleurs = [C.fleurRose, C.fleurJaune, C.fleurBlanche, C.fleurViolette];
  for (let k = 0; k < COPIES; k++) {
    const z0 = -2.4 * PERIODE + k * PERIODE;
    for (let i = 0; i < PERIODE / 2; i++) mb.box(0.12, 0.02, 0.9, C.blanc, { pos: [0, 0.055, z0 + i * 2 + 0.5] });
    for (const [x, z, s] of arbres) {
      mb.cylinder(0.13 * s, 0.19 * s, 1.5 * s, C.tronc, { pos: [x, 0.75 * s, z0 + z] }, 6);
      blob(mb, 1.0 * s, x < -6 ? C.feuillage2 : C.feuillage, { pos: [x, 2.0 * s, z0 + z], scale: [1, 0.95, 1] }, 1);
    }
    for (const [x, z, s] of buissons) blob(mb, s, C.feuillage3, { pos: [x, s * 0.6, z0 + z], scale: [1.3, 0.9, 1.2] }, 1);
    for (let i = 0; i < 12; i++) {
      const x = i % 3 === 2 ? 2.2 + (i % 4) * 0.7 : -1.9 - (i % 5) * 0.8;
      mb.sphere(0.08, fleurs[i % 4]!, { pos: [x, 0.07, z0 + (i * 1.37 + 0.4) % PERIODE], scale: [1, 0.7, 1] }, 6, 4);
    }
  }
  return mb.geometry();
}

const TAILLE = 256;

export function createRoute(textures: TextureFactory = defaultTextureFactory): RouteSet {
  const toon = vertexToon('route');
  const group = new THREE.Group();
  group.name = 'sortie';

  const decor = new THREE.Group();
  decor.name = 'route';
  decor.position.set(...ROUTE_SITE.pos);
  decor.rotation.y = ROUTE_SITE.rotY;
  const sol = new THREE.Mesh(buildSol(), toon);
  sol.name = 'route:sol';
  const paysage = new THREE.Mesh(buildPaysage(), toon);
  paysage.name = 'route:paysage';
  decor.add(sol, paysage);

  // La voiture : `auto` se déplace, `caisse` (et son conducteur) tressaute.
  const auto = new THREE.Group();
  auto.name = 'auto';
  const caisse = new THREE.Group();
  caisse.name = 'voiture';
  const carrosserie = new THREE.Mesh(buildCaisse(), toon);
  carrosserie.name = 'voiture:caisse';
  caisse.add(carrosserie);
  const phare = new THREE.MeshBasicMaterial({ color: '#FFF6DC' });
  const verre = new LowBuilder();
  for (const s of [-1, 1]) verre.cylinder(0.1, 0.1, 0.04, '#FFFFFF', { pos: [s * 0.36, 0.62, 1.235], rot: [Math.PI / 2, 0, 0] }, 12);
  const phares = new THREE.Mesh(verre.geometry(), phare);
  phares.name = 'voiture:phares';
  caisse.add(phares);

  const pancarte = new THREE.Group();
  pancarte.name = 'pancarte';
  // Tournée vers la caméra, pas vers la route.
  pancarte.position.set(0, 0, -0.74);
  pancarte.rotation.y = 0.62;
  pancarte.add(new THREE.Mesh(buildPancarte(), toon));
  let ctx: CanvasRenderingContext2D | null = null;
  const tex = textures(TAILLE, TAILLE, (c) => {
    ctx = c;
  });
  const affiche = new THREE.MeshBasicMaterial({ color: tex ? '#FFFFFF' : '#FFF9F0', map: tex });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 0.98), affiche);
  face.name = 'pancarte:dessin';
  face.position.set(0, 2.4, 0.062);
  pancarte.add(face);
  caisse.add(pancarte);

  const valise = new THREE.Mesh(buildValise(), toon);
  valise.name = 'valise';
  caisse.add(valise);
  auto.add(caisse);

  const roueG = buildRoue();
  const roues: THREE.Mesh[] = [];
  for (const x of [-0.58, 0.58]) {
    for (const z of [0.68, -0.72]) {
      const r = new THREE.Mesh(roueG, toon);
      r.position.set(x, ROUE_R, z);
      roues.push(r);
      auto.add(r);
    }
  }
  const ombre = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.6).rotateX(-Math.PI / 2), basic('#2B2633', { transparent: true, opacity: 0.16, depthWrite: false }));
  ombre.position.y = 0.075;
  auto.add(ombre);
  group.add(decor, auto);

  let genreAffiche: GenreSortie | null = null;
  let surRoute = false;
  let vitesse = 0;
  let voulue = 0;
  let defile = 0;
  let angle = 0;
  let t = 0;
  let uPrec = 0;
  let libere = false;

  const tourner = (d: number): void => {
    angle = (angle + d / ROUE_R) % (Math.PI * 2);
    for (const r of roues) r.rotation.x = angle;
  };

  const dessiner = (genre: GenreSortie): void => {
    if (!ctx || !tex) return;
    const c = ctx;
    const bord = ficheSortie(genre).couleur;
    c.fillStyle = bord;
    c.fillRect(0, 0, TAILLE, TAILLE);
    c.fillStyle = '#FFFBF3';
    c.fillRect(14, 14, TAILLE - 28, TAILLE - 28);
    tex.needsUpdate = true;
    // Le même dessin que dans la bulle et le badge.
    const img = new Image();
    img.onload = () => {
      if (libere || genreAffiche !== genre) return;
      c.drawImage(img, 32, 32, TAILLE - 64, TAILLE - 64);
      tex.needsUpdate = true;
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(pictoSvg(pictoSortie(genre), { size: TAILLE }))}`;
  };

  const route: RouteSet = {
    group,
    parts: { voiture: caisse, pancarte, valise, paysage },
    focus: {
      lampPos: [ROUTE_SITE.pos[0] + 0.9, 2.3, ROUTE_SITE.pos[2] + 2.6],
      nightLightPos: [ROUTE_SITE.pos[0] + 0.7, 1.9, ROUTE_SITE.pos[2] + 1.9],
    },
    setDestination(genre) {
      pancarte.visible = genre !== null;
      valise.visible = genre === 'vacances';
      if (genre === genreAffiche) return;
      genreAffiche = genre;
      if (genre) dessiner(genre);
    },
    place(ou) {
      surRoute = ou === 'route';
      decor.visible = surRoute;
      if (surRoute) {
        auto.position.set(...ROUTE_SITE.pos);
        auto.rotation.y = ROUTE_SITE.rotY;
      } else {
        auto.position.set(ALLEE.x, 0, ALLEE.place);
        auto.rotation.y = 0;
        vitesse = voulue = 0;
      }
      caisse.position.y = 0;
      auto.updateMatrixWorld(true);
    },
    drive(sens, u) {
      if (surRoute) route.place('maison');
      if (u <= 0) uPrec = 0;
      const [z0, z1] = sens === 'aller' ? [ALLEE.place, ALLEE.depart] : [ALLEE.arrivee, ALLEE.place];
      auto.position.z = z0 + (z1 - z0) * u;
      tourner((z1 - z0) * (u - uPrec));
      uPrec = u;
    },
    setSpeed(v, net) {
      voulue = v;
      if (net) vitesse = v;
    },
    applySky(sky) {
      // La pancarte n'est pas éclairée : on l'assombrit un peu la nuit, mais elle reste lisible.
      affiche.color.set('#FFFFFF').multiplyScalar(1 - 0.45 * sky.night);
      phare.color.set(sky.lamps > 0.3 ? '#FFE08A' : '#FFF6DC');
    },
    update(dt) {
      if (!surRoute) return;
      t += dt;
      const pas = 1.6 * dt;
      vitesse = voulue > vitesse ? Math.min(voulue, vitesse + pas) : Math.max(voulue, vitesse - pas);
      if (vitesse <= 0) {
        caisse.position.y = 0;
        return;
      }
      defile = (defile + vitesse * dt) % PERIODE;
      paysage.position.z = -defile;
      tourner(vitesse * dt);
      caisse.position.y = 0.012 * Math.sin(t * 11) * Math.min(1, vitesse);
    },
    stats: () => budgetOf(group),
    dispose() {
      libere = true;
      disposeGeometries(group);
      tex?.dispose();
      affiche.dispose();
      phare.dispose();
      group.removeFromParent();
    },
  };
  route.setDestination(null);
  route.place('maison');
  return route;
}
