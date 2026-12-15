import { afterAll, describe, expect, it } from 'vitest';
import type { V3 } from '../../src/scene/contracts';
import { slabLayout, villagePaths } from '../../src/scene/village/Paths';
import { createVillage } from '../../src/scene/village/Village';
import {
  CHURCH,
  CHURCH_SITE,
  GATE,
  HOUSE_DOOR,
  PORTILLON,
  SCHOOL,
  SCHOOL_SITE,
  YARD,
  toLocal,
} from '../../src/scene/village/layout';

const village = createVillage({ textures: () => null });
afterAll(() => village.dispose());
const { ecole, eglise } = village.paths;

const dist = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
const dist2 = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0]! - b[0]!, a[2]! - b[2]!);
const closest = (path: readonly V3[], p: readonly number[]): number => Math.min(...path.map((q) => dist2(q, p)));

/** Dans le bâtiment de l'église (nef ou clocher), en repère local, avec une marge. */
function inChurch(l: V3, m = 0): boolean {
  const nave = l[0] > CHURCH.x0 - m && l[0] < CHURCH.x1 + m && l[2] > CHURCH.zBack - m && l[2] < CHURCH.zFront + m;
  const t = CHURCH.tower;
  const tower = l[0] > t.x0 - m && l[0] < t.x1 + m && l[2] > t.z0 - m && l[2] < t.z1 + m;
  return nave || tower;
}

describe('village : chemins', () => {
  it('sont les chemins exportés par Paths (mêmes points)', () => {
    expect(village.paths.ecole).toEqual(villagePaths().ecole);
    expect(village.paths.eglise).toEqual(villagePaths().eglise);
  });

  it.each([
    ['ecole', ecole],
    ['eglise', eglise],
  ] as const)('%s : continu, pas régulier d’≈ 0,5 u, aucun saut > 0,8 u', (_n, path) => {
    expect(path.length).toBeGreaterThan(20);
    for (let i = 1; i < path.length; i++) {
      const d = dist(path[i - 1]!, path[i]!);
      expect(d, `segment ${i}`).toBeLessThan(0.8);
      expect(d, `segment ${i}`).toBeGreaterThan(0.3);
    }
  });

  it.each([
    ['ecole', ecole],
    ['eglise', eglise],
  ] as const)('%s : au sol (y ≈ 0, jusqu’au plancher de 0,15 u)', (_n, path) => {
    for (const p of path) {
      expect(p[1]).toBeGreaterThanOrEqual(-0.01);
      expect(p[1]).toBeLessThanOrEqual(0.2);
    }
  });

  it('école : part de l’entrée de la maison et franchit la porte d’entrée', () => {
    const start = ecole[0]!;
    // dans la maison (x −6 → 6), juste derrière la porte d'entrée
    expect(start[0]).toBeGreaterThan(-6);
    expect(start[0]).toBeLessThan(-4.5);
    expect(dist2(start, HOUSE_DOOR)).toBeLessThan(1.0);
    expect(closest(ecole, HOUSE_DOOR)).toBeLessThan(0.3);
  });

  it('église : part du portillon du jardin, côté jardin', () => {
    const start = eglise[0]!;
    expect(dist2(start, PORTILLON)).toBeLessThan(0.6);
    expect(start[0]).toBeLessThan(PORTILLON[0]);
    expect(start[0]).toBeGreaterThan(6.3);
    expect(closest(eglise, PORTILLON)).toBeLessThan(0.3);
  });

  it('arrivent exactement aux ancres eco.portail et egl.porte', () => {
    expect(dist(ecole[ecole.length - 1]!, village.anchors['eco.portail']!.pos)).toBeLessThan(0.01);
    expect(dist(eglise[eglise.length - 1]!, village.anchors['egl.porte']!.pos)).toBeLessThan(0.01);
  });

  it('école : ne traverse ni le bâtiment ni le muret ; n’entre dans la cour que par le portail', () => {
    for (const p of ecole) {
      const l = toLocal(SCHOOL_SITE, p);
      const inBuilding = l[0] > SCHOOL.x0 && l[0] < SCHOOL.x1 && l[2] > SCHOOL.zBack && l[2] < SCHOOL.zFront;
      expect(inBuilding, `${p}`).toBe(false);
      const inYard = l[0] > YARD.x0 && l[0] < YARD.x1 && l[2] > YARD.zFrontWall && l[2] < YARD.z1 && l[0] + l[2] < YARD.chamferA[0] + YARD.chamferA[1];
      if (inYard) expect(dist2(l, GATE.center), `${p}`).toBeLessThan(1.0);
    }
  });

  it('église : ne traverse ni la nef ni le clocher ; n’entre que par la porte', () => {
    for (const p of eglise) {
      const l = toLocal(CHURCH_SITE, p);
      if (!inChurch(l, 0.05)) continue;
      // seuls les derniers points (seuil → ancre egl.porte) sont dans l'église, dans l'axe de la porte
      expect(Math.abs(l[2] - CHURCH.door.z), `${p}`).toBeLessThan(CHURCH.door.w / 2);
      expect(l[0], `${p}`).toBeGreaterThan(CHURCH.x1 - 0.8);
    }
  });

  it('les dalles bordent les chemins, hors des bâtiments', () => {
    const slabs = slabLayout();
    expect(slabs.length).toBeGreaterThan(20);
    for (const s of slabs) {
      const p: V3 = [s.x, 0, s.z];
      expect(Math.min(closest(ecole, p), closest(eglise, p)), `${s.x}, ${s.z}`).toBeLessThan(0.35);
      expect(inChurch(toLocal(CHURCH_SITE, p), 0.3), `${s.x}, ${s.z}`).toBe(false);
      const l = toLocal(SCHOOL_SITE, p);
      expect(l[0] > YARD.x0 - 0.3 && l[0] < YARD.x1 + 0.3 && l[2] > SCHOOL.zBack && l[2] < YARD.z1 + 0.3 && l[0] + l[2] < 10.1 + 0.3, `${s.x}, ${s.z}`).toBe(false);
    }
  });
});
