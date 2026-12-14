import type { EaseName } from './types';

/** Courbes d'interpolation, indexées pour les tableaux compilés. */
export const EASE_NAMES: readonly EaseName[] = ['linear', 'step', 'inOutSine', 'inOutCubic', 'inQuad', 'outQuad', 'outCubic', 'outBack'];

export function easeIndex(name: EaseName | undefined): number {
  const i = EASE_NAMES.indexOf(name ?? 'inOutSine');
  return i < 0 ? 2 : i;
}

/** Applique la courbe n° `i` à x ∈ [0, 1]. */
export function applyEase(i: number, x: number): number {
  switch (i) {
    case 0:
      return x;
    case 1:
      return x < 1 ? 0 : 1;
    case 2:
      return 0.5 - 0.5 * Math.cos(Math.PI * x);
    case 3:
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    case 4:
      return x * x;
    case 5:
      return 1 - (1 - x) * (1 - x);
    case 6:
      return 1 - Math.pow(1 - x, 3);
    case 7: {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
    }
    default:
      return x;
  }
}

export function smoothstep(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

export function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}
