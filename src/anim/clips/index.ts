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
import { CLIPS_BAIN } from './bain';
import { CLIPS_CHAMBRE } from './chambre';
import { CLIPS_CUISINE } from './cuisine';
import { CLIPS_DEHORS } from './dehors';
import { CLIPS_JEUX } from './jeux';
import { CLIPS_SORTIE } from './sortie';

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

/** Tous les clips, génériques et par groupe d'activités. */
export const ALL_CLIPS: Readonly<Record<string, ClipDef>> = {
  ...CLIPS,
  ...CLIPS_CHAMBRE,
  ...CLIPS_BAIN,
  ...CLIPS_CUISINE,
  ...CLIPS_JEUX,
  ...CLIPS_DEHORS,
  ...CLIPS_SORTIE,
};

export function getClip(name: string): ClipDef | null {
  return ALL_CLIPS[name] ?? null;
}

export { makeBrushTeeth };
