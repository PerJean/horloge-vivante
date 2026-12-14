import type { ClipDef } from '../types';
import { brushTeeth, brushTeeth2min, makeBrushTeeth } from './dents';
import {
  drowsy_sitBed,
  hop,
  idle_sit,
  idle_sitFloor,
  idle_stand,
  laugh,
  look_around,
  sleep,
  stretch,
  wave,
  yawn,
} from './generic';
import { eatSpoon } from './repas';

/** Tous les clips connus, par nom (vitrine, tests, Director). */
export const CLIPS = {
  idle_stand,
  idle_sit,
  idle_sitFloor,
  sleep,
  wave,
  laugh,
  yawn,
  stretch,
  look_around,
  hop,
  drowsy_sitBed,
  brushTeeth,
  brushTeeth2min,
  eatSpoon,
} as const satisfies Record<string, ClipDef>;

export type ClipName = keyof typeof CLIPS;

export function getClip(name: string): ClipDef | null {
  return (CLIPS as Record<string, ClipDef>)[name] ?? null;
}

export { makeBrushTeeth };
