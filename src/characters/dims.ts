import type { CritterParams } from './palette';

/** Dimensions du squelette (repère local de chaque parent, échelle 1). */
export interface Dims {
  hipsY: number;
  body: { rx: number; ry: number; cy: number; sz: number; k: number };
  chestY: number;
  shoulder: [number, number, number];
  armR: number;
  armLen: number;
  foreR: number;
  foreLen: number;
  pawR: number;
  neckY: number;
  headY: number;
  head: { r: number; sx: number; sy: number; sz: number };
  leg: [number, number, number];
  thighR: number;
  foot: [number, number, number];
  footR: number;
  tail: [number, number, number];
}

const CHILD: Dims = {
  hipsY: 0.3,
  body: { rx: 0.29, ry: 0.33, cy: 0.035, sz: 0.9, k: 0.08 },
  chestY: 0.17,
  shoulder: [0.24, 0.05, 0.02],
  armR: 0.062,
  armLen: 0.135,
  foreR: 0.056,
  foreLen: 0.115,
  pawR: 0.07,
  neckY: 0.13,
  headY: 0.24,
  head: { r: 0.34, sx: 1.1, sy: 0.93, sz: 1 },
  leg: [0.12, -0.15, 0.03],
  thighR: 0.1,
  foot: [0, -0.09, 0.02],
  footR: 0.095,
  tail: [0, -0.09, -0.255],
};

const ADULT: Dims = {
  hipsY: 0.36,
  body: { rx: 0.27, ry: 0.38, cy: 0.06, sz: 0.88, k: 0.06 },
  chestY: 0.24,
  shoulder: [0.215, 0.05, 0.02],
  armR: 0.052,
  armLen: 0.15,
  foreR: 0.048,
  foreLen: 0.13,
  pawR: 0.058,
  neckY: 0.17,
  headY: 0.24,
  head: { r: 0.29, sx: 1.08, sy: 0.95, sz: 1 },
  leg: [0.11, -0.17, 0.03],
  thighR: 0.1,
  foot: [0, -0.13, 0.02],
  footR: 0.09,
  tail: [0, -0.1, -0.235],
};

export function dimsFor(p: CritterParams): Dims {
  return p.adult ? ADULT : CHILD;
}

/** Profil du corps en poire (t ∈ [0, π], du bas vers le haut), repère des hanches. */
export function bodyProfile(d: Dims): (t: number) => [number, number] {
  const b = d.body;
  return (t) => [b.rx * Math.sin(t) * (1 + b.k * Math.cos(t)), b.cy - b.ry * Math.cos(t)];
}

/** Paramètre t du profil du corps à la hauteur y (repère des hanches). */
export function bodyT(d: Dims, y: number): number {
  const c = (d.body.cy - y) / d.body.ry;
  return Math.acos(Math.max(-1, Math.min(1, c)));
}

/** Rayon du corps (sans aplatissement) à la hauteur y (repère des hanches). */
export function bodyRadiusAt(d: Dims, y: number): number {
  return bodyProfile(d)(bodyT(d, y))[0];
}

