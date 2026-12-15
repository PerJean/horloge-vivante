import * as THREE from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import { type FreeRect, shotDistance, shotPosition } from '../../src/scene/CameraRig';
import type { Anchor, Shot } from '../../src/scene/contracts';
import { computeFreeRect } from '../../src/ui/hudModel';
import { createVillage } from '../../src/scene/village/Village';
import { CHURCH, CHURCH_SITE, SCHOOL, SCHOOL_SITE, toLocal } from '../../src/scene/village/layout';

// Village construit une fois, sans DOM (textures dessinées désactivées).
const village = createVillage({ textures: () => null });
afterAll(() => village.dispose());

/** Ancres exigées par le directeur et les activités, avec leur pièce. */
const REQUIRED: Record<string, Anchor['room']> = {
  'eco.pupitre': 'ecole_classe',
  'eco.maitresse': 'ecole_classe',
  'eco.copain1': 'ecole_classe',
  'eco.copain2': 'ecole_classe',
  'eco.copain3': 'ecole_classe',
  'eco.copain4': 'ecole_classe',
  'eco.cantine': 'ecole_cantine',
  'eco.cantine_copain1': 'ecole_cantine',
  'eco.cantine_copain2': 'ecole_cantine',
  'eco.cantine_copain3': 'ecole_cantine',
  'eco.cour': 'ecole_cour',
  'eco.cour_copain1': 'ecole_cour',
  'eco.cour_copain2': 'ecole_cour',
  'eco.portail': 'ecole_cour',
  'egl.banc': 'eglise',
  'egl.papa': 'eglise',
  'egl.maman': 'eglise',
  'egl.cierges': 'eglise',
  'egl.porte': 'eglise',
  'egl.parvis': 'eglise',
};

const SHOTS = [
  'ECOLE_CLASSE',
  'ECOLE_CANTINE',
  'ECOLE_COUR',
  'ECOLE_DEHORS',
  'EGLISE',
  'EGLISE_DEHORS',
  'CHEMIN_ECOLE',
  'CHEMIN_EGLISE',
] as const;

const finite = (v: readonly number[]): boolean => v.every((n) => Number.isFinite(n));

describe('village : ancres', () => {
  it.each(Object.entries(REQUIRED))('%s existe dans la pièce %s', (name, room) => {
    const a = village.anchors[name];
    expect(a, name).toBeDefined();
    expect(a!.room).toBe(room);
    expect(finite(a!.pos)).toBe(true);
    expect(Number.isFinite(a!.rotY)).toBe(true);
  });

  it('toutes les ancres sont dans une pièce du village, à une posture connue', () => {
    const rooms = new Set(['ecole_classe', 'ecole_cantine', 'ecole_cour', 'eglise']);
    for (const [k, a] of Object.entries(village.anchors)) {
      expect(rooms.has(a.room), k).toBe(true);
      expect(['stand', 'sit', 'stool', 'lie', 'kneel', 'bath'].includes(a.posture), k).toBe(true);
      expect(k.startsWith(a.room === 'eglise' ? 'egl.' : 'eco.'), k).toBe(true);
    }
  });

  it('les ancres sont en coordonnées MONDE : école à gauche de la maison, église à droite', () => {
    for (const [k, a] of Object.entries(village.anchors)) {
      if (k.startsWith('eco.')) expect(a.pos[0], k).toBeLessThan(-15);
      else expect(a.pos[0], k).toBeGreaterThan(17);
    }
  });

  it('élèves et fidèles sont de ¾ vers la caméra (le nez ne tourne pas le dos à +z local)', () => {
    for (const [k, a] of Object.entries(village.anchors)) {
      if (!/^(eco\.(pupitre|copain\d|cantine|cour)|egl\.(banc|papa|maman|cierges))/.test(k)) continue;
      const site = k.startsWith('eco.') ? SCHOOL_SITE : CHURCH_SITE;
      const local = a.rotY - site.rotY;
      // composante « vers la caméra » du regard : cos(cap local) ; 0,3 ≈ moins de 72° de la caméra
      expect(Math.cos(local), k).toBeGreaterThan(0.3);
    }
  });

  it('les parents encadrent le lapin sur le même banc, assez écartés pour ne pas le masquer', () => {
    const b = village.anchors['egl.banc']!.pos;
    for (const p of ['egl.papa', 'egl.maman']) {
      const q = village.anchors[p]!.pos;
      expect(Math.hypot(q[0] - b[0], q[2] - b[2]), p).toBeGreaterThan(0.85);
      expect(Math.hypot(q[0] - b[0], q[2] - b[2]), p).toBeLessThan(1.3);
    }
  });
});

describe('village : plans de caméra', () => {
  it.each(SHOTS)('%s est défini et sain', (name) => {
    const s = village.shots[name];
    expect(s, name).toBeDefined();
    expect(finite(s!.center)).toBe(true);
    expect(s!.w).toBeGreaterThan(0);
    expect(s!.h).toBeGreaterThan(0);
    expect(s!.pitch).toBeGreaterThanOrEqual(0);
    expect(s!.pitch).toBeLessThan(45);
    expect(Number.isFinite(s!.yaw)).toBe(true);
  });

  // Cadrage exactement comme CameraRig sur une tablette en paysage (1180 × 820) : plein écran, puis avec le HUD
  // réel (horloge en bas à gauche, bulle en bas à droite, badge en haut : mêmes widgets que ui-hudModel.test).
  const W = 1180;
  const H = 820;
  const FULL: FreeRect = { x: 0, y: 0, w: W, h: H };
  const HUD: FreeRect = computeFreeRect(
    { w: W, h: H },
    { clock: { x: 20, y: 472, w: 328, h: 328 }, bubble: { x: 799, y: 616, w: 361, h: 184 }, badge: { x: 465, y: 30, w: 250, h: 90 } },
  );
  const cam = new THREE.PerspectiveCamera(35, W / H, 0.1, 400);
  function place(s: Shot, free: FreeRect = HUD): THREE.Vector3 {
    const pos = shotPosition(s, shotDistance(s, W, H, free), new THREE.Vector3());
    cam.position.copy(pos);
    cam.lookAt(s.center[0], s.center[1], s.center[2]);
    cam.setViewOffset(W, H, W / 2 - (free.x + free.w / 2), H / 2 - (free.y + free.h / 2), W, H);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    return pos;
  }
  /** Lapin de 1,15 u (oreilles comprises) à l'écran : hauteur (fraction de H), bords en pixels. */
  function bunny(a: Anchor): { h: number; x: number; top: number; foot: number } {
    const tall = a.posture === 'sit' ? 1.27 : 1.57;
    const foot = new THREE.Vector3(...a.pos).project(cam);
    const head = new THREE.Vector3(a.pos[0], a.pos[1] + tall, a.pos[2]).project(cam);
    return { h: (head.y - foot.y) / 2, x: ((foot.x + 1) / 2) * W, top: ((1 - head.y) / 2) * H, foot: ((1 - foot.y) / 2) * H };
  }
  const inside = (b: ReturnType<typeof bunny>, r: FreeRect, m = 0): boolean =>
    b.x > r.x + m && b.x < r.x + r.w - m && b.top > r.y - 4 && b.foot < r.y + r.h + 4;

  it('la zone libre du HUD en paysage est bien à droite de l’horloge, au-dessus de la bulle', () => {
    expect(HUD.x).toBeGreaterThanOrEqual(348);
    expect(HUD.y + HUD.h).toBeLessThanOrEqual(616);
  });

  it.each([
    ['ECOLE_CLASSE', 'eco.pupitre'],
    ['ECOLE_CANTINE', 'eco.cantine'],
    ['ECOLE_COUR', 'eco.cour'],
    ['EGLISE', 'egl.banc'],
    ['EGLISE_CIERGES', 'egl.cierges'],
  ])('%s : le lapin (%s) fait ≈ ¼ (HUD) à ⅓ (plein écran) de la hauteur, dans la zone libre', (name, anchor) => {
    const a = village.anchors[anchor]!;
    place(village.shots[name]!, HUD);
    const withHud = bunny(a);
    expect(withHud.h).toBeGreaterThan(0.2);
    expect(withHud.h).toBeLessThan(0.33);
    expect(inside(withHud, HUD, 40), `${JSON.stringify(withHud)}`).toBe(true);
    place(village.shots[name]!, FULL);
    const full = bunny(a);
    expect(full.h).toBeGreaterThan(0.26);
    expect(full.h).toBeLessThan(0.43);
    expect(inside(full, FULL, 60), `${JSON.stringify(full)}`).toBe(true);
  });

  it.each([
    ['ECOLE_DEHORS', 'eco.portail'],
    ['EGLISE_DEHORS', 'egl.parvis'],
  ])('%s : plan large, le lapin (%s) reste visible dans la zone libre', (name, anchor) => {
    place(village.shots[name]!, HUD);
    const b = bunny(village.anchors[anchor]!);
    expect(b.h).toBeGreaterThan(0.08);
    expect(inside(b, HUD, 20), `${JSON.stringify(b)}`).toBe(true);
  });

  it.each([
    ['CHEMIN_ECOLE', 'ecole'],
    ['CHEMIN_EGLISE', 'eglise'],
  ] as const)('%s : tout le trajet tient dans l’image (plein écran)', (name, route) => {
    place(village.shots[name]!, FULL);
    const path = village.paths[route];
    // de l'amorce de l'île au bâtiment : les points au milieu du trajet sont dans l'image
    for (const p of path.slice(Math.floor(path.length * 0.2), Math.floor(path.length * 0.85))) {
      const v = new THREE.Vector3(...p).project(cam);
      expect(Math.abs(v.x), `${p}`).toBeLessThan(1);
      expect(Math.abs(v.y), `${p}`).toBeLessThan(1);
    }
  });

  it.each([
    ['ECOLE_CLASSE', /^eco\.(pupitre|copain\d)$/, SCHOOL_SITE],
    ['EGLISE', /^egl\.(banc|papa|maman)$/, CHURCH_SITE],
  ] as const)('%s : élèves / fidèles de ¾ vers la caméra du plan (entre 15° et 60°)', (name, re, _site) => {
    const cpos = place(village.shots[name]!, HUD);
    for (const [k, a] of Object.entries(village.anchors)) {
      if (!re.test(k)) continue;
      const toCam = Math.atan2(cpos.x - a.pos[0], cpos.z - a.pos[2]);
      let d = Math.abs(toCam - a.rotY) % (2 * Math.PI);
      if (d > Math.PI) d = 2 * Math.PI - d;
      const deg = (d * 180) / Math.PI;
      expect(deg, k).toBeGreaterThan(15);
      expect(deg, k).toBeLessThan(60);
    }
  });

  it('les plans intérieurs filment depuis la façade ouverte, sous le plafond (ni toit, ni mur traversé)', () => {
    const cases: [string, typeof SCHOOL_SITE, number, number][] = [
      ['ECOLE_CLASSE', SCHOOL_SITE, SCHOOL.zFront, SCHOOL.ceilY],
      ['ECOLE_CANTINE', SCHOOL_SITE, SCHOOL.zFront, SCHOOL.ceilY],
      ['EGLISE', CHURCH_SITE, CHURCH.zFront, CHURCH.wallTop],
      ['EGLISE_BANC', CHURCH_SITE, CHURCH.zFront, CHURCH.wallTop],
      ['EGLISE_CIERGES', CHURCH_SITE, CHURCH.zFront, CHURCH.wallTop],
    ];
    for (const [name, site, zFront, ceil] of cases) {
      const p = place(village.shots[name]!);
      const l = toLocal(site, [p.x, p.y, p.z]);
      expect(l[2], name).toBeGreaterThan(zFront);
      expect(l[1], name).toBeLessThan(ceil);
    }
  });
});

describe('village : lampes des pièces', () => {
  it('chaque pièce éclairée a sa lampe, dans le bâtiment et sous le plafond', () => {
    const cases: [string, typeof SCHOOL_SITE, number][] = [
      ['ecole_classe', SCHOOL_SITE, SCHOOL.ceilY],
      ['ecole_cantine', SCHOOL_SITE, SCHOOL.ceilY],
      ['eglise', CHURCH_SITE, CHURCH.wallTop],
    ];
    for (const [room, site, ceil] of cases) {
      const p = village.lampPositions[room as Anchor['room']];
      expect(p, room).toBeDefined();
      const l = toLocal(site, p!);
      expect(l[1], room).toBeLessThan(ceil);
      expect(l[1], room).toBeGreaterThan(1.5);
      const zFront = site === SCHOOL_SITE ? SCHOOL.zFront : CHURCH.zFront;
      expect(l[2], room).toBeLessThan(zFront);
      // la lampe éclaire les ancres intérieures de cette pièce (à moins de 3,5 u de chacune ; le parvis est dehors)
      const x1 = site === SCHOOL_SITE ? SCHOOL.x1 : CHURCH.x1;
      for (const a of Object.values(village.anchors)) {
        if (a.room !== room || toLocal(site, a.pos)[0] > x1) continue;
        expect(Math.hypot(a.pos[0] - p![0], a.pos[2] - p![2]), room).toBeLessThan(3.5);
      }
    }
  });

  it('focus() : la lampe pour les pièces éclairées, rien pour la cour ou la maison', () => {
    expect(village.focus('eglise').lampPos).toEqual(village.lampPositions.eglise);
    expect(village.focus('ecole_classe').lampPos).toEqual(village.lampPositions.ecole_classe);
    expect(village.focus('ecole_cour').lampPos).toBeNull();
    expect(village.focus('cuisine').lampPos).toBeNull();
    expect(village.focus(null)).toEqual({ lampPos: null, nightLightPos: null });
    // même objet à chaque appel : aucune allocation par image
    expect(village.focus('eglise')).toBe(village.focus('eglise'));
  });
});
