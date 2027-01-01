import * as THREE from 'three';
import type { OutfitId } from '../core/activities/types';
import type { JointName, OutfitExtras } from '../scene/contracts';
import { MeshBuilder } from '../scene/MeshBuilder';
import { outlineMaterial, toon, vertexToon } from '../scene/materials';
import { dotFabric, inflate, revolve, starFabric, stripeFabric } from './geom';
import { CLOTHES, OUTLINE_COLOR, OUTLINE_WIDTH, type CritterParams } from './palette';
import { bodyProfile, bodyRadiusAt, bodyT, type Dims } from './dims';

/**
 * Tenues par « coques » partagées (docs/conception.md §5) : chaque coque est construite UNE fois.
 * Changer de tenue = échanger le matériau des coques et basculer `visible`. Aucune géométrie n'est
 * créée après la construction (un test vérifie que les `geometry.uuid` restent stables).
 *
 * Coques : corps (haut + bas, 2 groupes de matériaux), manches (bras), poignets longs (avant-bras,
 * pyjama), chaussons (pieds), tablier (Maman).
 * Accessoires : bonnet de nuit, nœud papillon, cartable, bonnet d'hiver, écharpe, chapeau de paille.
 */

export interface Outfits {
  meshes: THREE.Mesh[];
  outlines: THREE.Mesh[];
  setOutfit(o: OutfitId, extras?: OutfitExtras): void;
  getOutfit(): OutfitId;
  getExtras(): Required<OutfitExtras>;
}

type Joints = Record<JointName, THREE.Group>;
interface Sockets {
  handL: THREE.Object3D;
  handR: THREE.Object3D;
  back: THREE.Object3D;
  hat: THREE.Object3D;
  mouth: THREE.Object3D;
}

/** Décalage des coques par rapport à la fourrure. */
const SHELL = 0.014;
/** Taille d'une tuile de tissu (motifs réguliers sur toutes les coques). */
const TILE = 0.14;

// ───────────────────────────── Tissus (matériaux en cache) ─────────────────────────────

function solid(color: string): THREE.Material {
  return toon(color, `tissu:uni:${color}`);
}
function stripes(bg: string, st: string): THREE.Material {
  return toon('#FFFFFF', `tissu:rayures:${bg}:${st}`, { map: stripeFabric(bg, st, 2, 0.44) });
}
function stars(bg: string, st: string): THREE.Material {
  return toon('#FFFFFF', `tissu:etoiles:${bg}:${st}`, { map: starFabric(bg, st) });
}
function dots(bg: string, dt: string): THREE.Material {
  return toon('#FFFFFF', `tissu:pois:${bg}:${dt}`, { map: dotFabric(bg, dt) });
}

interface Look {
  /** Faux : sans habits (bain), on voit la fourrure. */
  shell: boolean;
  top: THREE.Material;
  bottom: THREE.Material;
  sleeves: THREE.Material | null;
  cuffs: THREE.Material | null;
  slippers: boolean;
  nightcap: boolean;
  bowtie: boolean;
  apron: boolean;
}

function looksFor(p: CritterParams): Record<OutfitId, Look> {
  const cl = p.clothes;
  const topMat = cl.topStripe ? stripes(cl.top, cl.topStripe) : cl.topDots ? dots(cl.top, cl.topDots) : solid(cl.top);
  const bottomMat = cl.bottom ? solid(cl.bottom) : topMat;
  const jour: Look = {
    shell: true,
    top: topMat,
    bottom: bottomMat,
    sleeves: cl.sleeves ? topMat : null,
    cuffs: null,
    slippers: false,
    nightcap: false,
    bowtie: false,
    apron: !!cl.apron,
  };
  const pj = p.adult ? stars('#D8CCEC', '#FFF8EE') : stars(CLOTHES.pyjama, CLOTHES.pyjamaEtoile);
  return {
    jour,
    // Le dimanche : la même tenue, avec un nœud papillon (sauf pour les dames, sans tablier).
    dimanche: { ...jour, bowtie: !p.lashes, apron: false },
    // Au bain : sans habits.
    bain: { ...jour, shell: false, sleeves: null, apron: false },
    pyjama: {
      shell: true,
      top: pj,
      bottom: pj,
      sleeves: pj,
      cuffs: pj,
      slippers: true,
      nightcap: !p.adult,
      bowtie: false,
      apron: false,
    },
  };
}

// ───────────────────────────── Construction ─────────────────────────────

function finishAcc(
  parent: THREE.Object3D,
  name: string,
  mb: MeshBuilder,
  withOutline: boolean,
  meshes: THREE.Mesh[],
  outlines: THREE.Mesh[],
): THREE.Mesh {
  const g = mb.geometry();
  const m = new THREE.Mesh(g, vertexToon('critter'));
  m.name = name;
  parent.add(m);
  meshes.push(m);
  if (withOutline) {
    const o = new THREE.Mesh(inflate(g.clone(), OUTLINE_WIDTH), outlineMaterial(OUTLINE_COLOR));
    o.name = `contour:${name}`;
    o.userData.outline = true;
    m.add(o);
    outlines.push(o);
  }
  return m;
}

export function buildOutfits(
  p: CritterParams,
  d: Dims,
  joints: Joints,
  sockets: Sockets,
  opts: { outline: boolean },
): Outfits {
  const meshes: THREE.Mesh[] = [];
  const outlines: THREE.Mesh[] = [];
  const looks = looksFor(p);
  const b = d.body;
  const prof = bodyProfile(d);
  const bottomY = b.cy - b.ry;
  const waistY = b.cy - (p.adult ? 0.07 : 0.055);
  const neckY = b.cy + b.ry * 0.86;
  const skirt = !!p.clothes.skirt;
  const hemY = bottomY + (p.adult ? 0.1 : 0.07);

  // ── Coque du corps : haut (groupe 0) et bas (groupe 1).
  const flare = (y: number): number => {
    if (!skirt || y >= waistY) return 0;
    const f = (waistY - y) / (waistY - hemY);
    return 0.11 * Math.pow(Math.min(1, f), 0.9);
  };
  const rWaist = bodyRadiusAt(d, waistY);
  const shellProfile = (t: number): [number, number] => {
    const [r, y] = prof(t);
    if (!skirt || y >= waistY) return [r, y];
    return [Math.max(r, rWaist * 0.98) + flare(y), y];
  };
  const bodyShell = new THREE.Mesh(
    revolve({
      profile: shellProfile,
      t0: skirt ? bodyT(d, hemY) : 0,
      t1: bodyT(d, neckY),
      split: bodyT(d, waistY),
      rows: 14,
      seg: 20,
      sz: b.sz,
      offset: SHELL,
      tile: TILE,
    }),
    [looks.jour.top, looks.jour.bottom],
  );
  bodyShell.name = 'tenue:corps';
  joints.body.add(bodyShell);
  meshes.push(bodyShell);

  // ── Poitrail clair, visible seulement sans habits (au bain).
  let bib: THREE.Mesh | null = null;
  if (!p.adult) {
    const mb = new MeshBuilder();
    mb.sphere(1, p.colors.furLight, { pos: [0, 0.03, 0.105], scale: [0.185, 0.225, 0.172] }, 18, 12);
    bib = new THREE.Mesh(mb.geometry(), vertexToon('critter'));
    bib.name = 'tenue:poitrail';
    joints.body.add(bib);
    meshes.push(bib);
  }

  // ── Tablier (devant seulement), par-dessus la robe.
  let apron: THREE.Mesh | null = null;
  if (p.clothes.apron) {
    const a = p.clothes.apron;
    apron = new THREE.Mesh(
      revolve({
        profile: (t) => {
          const [r, y] = shellProfile(t);
          return [r, y];
        },
        t0: bodyT(d, hemY + 0.03),
        t1: bodyT(d, b.cy + b.ry * 0.45),
        rows: 10,
        seg: 12,
        sz: b.sz,
        offset: SHELL + 0.012,
        tile: TILE,
        phiStart: -1.0,
        phiLength: 2.0,
      }),
      dots(a.color, a.dots),
    );
    apron.name = 'tenue:tablier';
    joints.body.add(apron);
    meshes.push(apron);
  }

  // ── Manches (haut du bras) et poignets longs (avant-bras, pyjama).
  const sleeves: THREE.Mesh[] = [];
  const cuffs: THREE.Mesh[] = [];
  {
    const R = d.armR + 0.016;
    const yBot = -d.armLen * 0.75;
    const yTop = 0.02;
    const sleeveGeo = revolve({
      profile: (t) => {
        if (t <= 1) return [R + 0.01 * (1 - t) * (1 - t), yBot + (yTop - yBot) * t];
        const a = ((t - 1) * Math.PI) / 2;
        return [R * Math.cos(a), yTop + R * 0.85 * Math.sin(a)];
      },
      t0: 0,
      t1: 1.98,
      rows: 7,
      seg: 12,
      tile: TILE,
    });
    const Rc = d.foreR + 0.015;
    const cuffGeo = revolve({
      profile: (t) => [Rc + 0.008 * (1 - t) * (1 - t), -d.foreLen * 0.55 + d.foreLen * 1.0 * t],
      t0: 0,
      t1: 1,
      rows: 3,
      seg: 12,
      tile: TILE,
    });
    for (const [arm, fore, nm] of [[joints.armL, joints.forearmL, 'G'], [joints.armR, joints.forearmR, 'D']] as const) {
      // La géométrie est partagée entre les deux côtés (symétrie de révolution).
      const s = new THREE.Mesh(sleeveGeo, looks.jour.sleeves ?? solid('#FFFFFF'));
      s.name = `tenue:manche${nm}`;
      arm.add(s);
      sleeves.push(s);
      meshes.push(s);
      const cf = new THREE.Mesh(cuffGeo, looks.pyjama.cuffs ?? solid('#FFFFFF'));
      cf.name = `tenue:poignet${nm}`;
      fore.add(cf);
      cuffs.push(cf);
      meshes.push(cf);
    }
  }

  // ── Chaussons (dessus du pied seulement : les coussinets restent visibles).
  const slippers: THREE.Mesh[] = [];
  {
    const fc: [number, number, number] = [0, -0.012, 0.075];
    const fr: [number, number, number] = [d.footR * 0.86 + 0.014, d.footR * 0.55 + 0.014, d.footR * 1.5 + 0.014];
    const mb = new MeshBuilder();
    mb.add(new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI * 0.58), CLOTHES.chaussons, { pos: fc, scale: fr });
    mb.sphere(0.034, CLOTHES.chaussonsPompon, { pos: [0, fc[1] + fr[1] * 0.8, fc[2] + fr[2] * 0.62] }, 8, 6);
    const g = mb.geometry();
    for (const [foot, nm] of [[joints.footL, 'G'], [joints.footR, 'D']] as const) {
      const m = new THREE.Mesh(g, vertexToon('critter'));
      m.name = `tenue:chausson${nm}`;
      foot.add(m);
      slippers.push(m);
      meshes.push(m);
    }
  }

  // ── Accessoires de tête (repère de la tête).
  const hx = d.head.r * d.head.sx;
  const hy = d.head.r * d.head.sy;
  const hz = d.head.r * d.head.sz;
  const nightcap = (() => {
    const mb = new MeshBuilder();
    const col = CLOTHES.bonnetNuit;
    // Repère local : base du bonnet en y = 0, axe +y ; le bout retombe vers +x.
    mb.cone(0.25, 0.34, col, { pos: [0, 0.17, 0] }, 16);
    mb.cone(0.1, 0.26, col, { pos: [0.12, 0.36, 0], rot: [0, 0, -1.5] }, 10);
    mb.sphere(0.062, CLOTHES.pompon, { pos: [0.27, 0.33, 0] }, 10, 8);
    mb.torus(0.25, 0.042, '#B9CDEE', { pos: [0, 0.01, 0], rot: [Math.PI / 2, 0, 0] }, Math.PI * 2, 6, 22);
    const m = finishAcc(joints.head, 'tenue:bonnetNuit', mb, opts.outline, meshes, outlines);
    // Posé du côté de l'oreille pliée (gauche = +x) : l'axe suit la normale du crâne, base un peu enfoncée.
    const tau = 0.5;
    const phi = Math.atan((Math.tan(tau) * hx) / hy);
    const sx = hx * Math.sin(phi);
    const sy = hy * Math.cos(phi);
    m.position.set(sx - Math.sin(tau) * 0.07, sy - Math.cos(tau) * 0.07, -0.02);
    m.rotation.set(-0.12, 0, -tau);
    return m;
  })();
  // Sous le bonnet de nuit, l'oreille pliée est rentrée (cachée).
  const leftEar: THREE.Mesh[] = [];
  for (const j of [joints.earL1, joints.earL2]) {
    for (const ch of j.children) if (ch instanceof THREE.Mesh) leftEar.push(ch);
  }

  const beanie = (() => {
    const mb = new MeshBuilder();
    const th = Math.PI * 0.36;
    const e = 0.022;
    mb.add(new THREE.SphereGeometry(1, 18, 6, 0, Math.PI * 2, 0, th), CLOTHES.bonnetHiver, { scale: [hx + e, hy + e, hz + e] });
    const ry = Math.cos(th) * (hy + e);
    const rr = Math.sin(th);
    mb.torus(1, 0.035, CLOTHES.bonnetHiverBord, { pos: [0, ry, 0], rot: [Math.PI / 2, 0, 0], scale: [rr * (hx + e) + 0.005, rr * (hz + e) + 0.005, 1] }, Math.PI * 2, 5, 18);
    mb.sphere(0.065, CLOTHES.bonnetHiverBord, { pos: [0, hy + e + 0.045, 0] }, 8, 6);
    const m = finishAcc(joints.head, 'tenue:bonnetHiver', mb, opts.outline, meshes, outlines);
    m.rotation.set(-0.12, 0, 0);
    return m;
  })();

  const strawHat = (() => {
    const mb = new MeshBuilder();
    mb.cylinder(0.42, 0.42, 0.018, CLOTHES.paille, {}, 24);
    mb.cylinder(0.2, 0.225, 0.14, CLOTHES.paille, { pos: [0, 0.07, 0] }, 18);
    mb.cylinder(0.228, 0.228, 0.045, CLOTHES.pailleRuban, { pos: [0, 0.03, 0] }, 18);
    const m = finishAcc(joints.head, 'tenue:chapeauPaille', mb, opts.outline, meshes, outlines);
    m.position.set(0, hy * 0.8, -0.02);
    m.rotation.set(-0.14, 0, 0.06);
    return m;
  })();

  // ── Écharpe (cou) : hiver, ou permanente (renardeau).
  const scarf = (() => {
    const mb = new MeshBuilder();
    const main = p.scarf ?? CLOTHES.echarpe;
    const alt = p.scarf ? '#FFFFFF' : CLOTHES.echarpeRayure;
    const yW = d.hipsY + d.chestY + d.neckY;
    // Hauteur de l'écharpe : juste sous le menton.
    const yS = p.adult ? -0.05 : -0.045;
    const R = bodyRadiusAt(d, yW + yS - d.hipsY) + 0.02;
    const n = 10;
    for (let i = 0; i < n; i++) {
      mb.torus(R, 0.055, i % 2 ? alt : main, { pos: [0, yS, 0], rot: [Math.PI / 2, 0, (i / n) * Math.PI * 2], scale: [1, b.sz + 0.04, 1] }, (Math.PI * 2) / n + 0.02, 6, 3);
    }
    mb.roundedBox(0.09, 0.2, 0.035, 0.015, main, { pos: [0.11, yS - 0.11, R * b.sz + 0.03], rot: [0.12, 0, 0.18] }, 1);
    mb.box(0.092, 0.03, 0.037, alt, { pos: [0.124, yS - 0.17, R * b.sz + 0.038], rot: [0.12, 0, 0.18] });
    const m = finishAcc(joints.neck, 'tenue:echarpe', mb, opts.outline, meshes, outlines);
    return m;
  })();

  // ── Nœud papillon (poitrine, sous le menton).
  const bowtie = (() => {
    const mb = new MeshBuilder();
    const col = CLOTHES.noeudPapillon;
    const yC = p.adult ? 0.1 : 0.068;
    const z = bodyRadiusAt(d, d.chestY + yC) * b.sz + SHELL + 0.012;
    mb.cone(0.05, 0.1, col, { pos: [0.052, yC, z], rot: [0, 0, Math.PI / 2], scale: [1, 1, 0.55] }, 10);
    mb.cone(0.05, 0.1, col, { pos: [-0.052, yC, z], rot: [0, 0, -Math.PI / 2], scale: [1, 1, 0.55] }, 10);
    mb.sphere(0.027, '#B23E5C', { pos: [0, yC, z + 0.008] }, 8, 6);
    const m = new THREE.Mesh(mb.geometry(), vertexToon('critter'));
    m.name = 'tenue:noeudPapillon';
    joints.chest.add(m);
    meshes.push(m);
    return m;
  })();

  // ── Cartable (prise du dos) : boîte arrondie, rabat, boucle, bretelles visibles devant.
  const backpack = (() => {
    const mb = new MeshBuilder();
    mb.roundedBox(0.34, 0.36, 0.15, 0.05, CLOTHES.cartable, { pos: [0, 0.02, -0.075] }, 1);
    mb.roundedBox(0.35, 0.19, 0.035, 0.015, CLOTHES.cartableRabat, { pos: [0, 0.11, -0.155], rot: [0.06, 0, 0] }, 1);
    mb.box(0.075, 0.055, 0.02, CLOTHES.cartableBoucle, { pos: [0, 0.025, -0.175] });
    // Bretelles : sur le devant de la poitrine (repère de la prise du dos).
    const sp = sockets.back.position;
    for (const s of [1, -1]) {
      const yc = 0.06;
      const zf = bodyRadiusAt(d, d.chestY + sp.y + yc) * b.sz + SHELL + 0.008;
      mb.capsule(0.02, 0.15, CLOTHES.cartableRabat, { pos: [s * 0.12, yc, zf - sp.z], rot: [-0.35, 0, s * 0.12], scale: [1, 1, 0.55] }, 2, 6);
    }
    return finishAcc(sockets.back, 'tenue:cartable', mb, opts.outline, meshes, outlines);
  })();

  let current: OutfitId = 'jour';
  const extras: Required<OutfitExtras> = { backpack: false, winter: false, summerHat: false };

  const apply = (): void => {
    const lk = looks[current];
    bodyShell.visible = lk.shell;
    if (bib) bib.visible = !lk.shell;
    (bodyShell.material as THREE.Material[])[0] = lk.top;
    (bodyShell.material as THREE.Material[])[1] = lk.bottom;
    for (const s of sleeves) {
      s.visible = lk.sleeves !== null;
      if (lk.sleeves) s.material = lk.sleeves;
    }
    for (const c of cuffs) {
      c.visible = lk.cuffs !== null;
      if (lk.cuffs) c.material = lk.cuffs;
    }
    for (const s of slippers) s.visible = lk.slippers;
    if (apron) apron.visible = lk.apron;
    bowtie.visible = lk.bowtie && !extras.winter;
    // Un seul couvre-chef à la fois : hiver > été > bonnet de nuit.
    beanie.visible = extras.winter;
    strawHat.visible = extras.summerHat && !extras.winter;
    nightcap.visible = lk.nightcap && !extras.winter && !extras.summerHat;
    for (const e of leftEar) e.visible = !nightcap.visible;
    scarf.visible = extras.winter || !!p.scarf;
    backpack.visible = extras.backpack;
  };
  apply();

  return {
    meshes,
    outlines,
    setOutfit(o, ex) {
      current = o;
      extras.backpack = !!ex?.backpack;
      extras.winter = !!ex?.winter;
      extras.summerHat = !!ex?.summerHat;
      apply();
    },
    getOutfit: () => current,
    getExtras: () => extras,
  };
}
