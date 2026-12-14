import type { ClipDef } from '../types';

/**
 * Clips de de l'école et de l'église (et des autres personnages).
 * Importer les clips génériques depuis './generic' (pas depuis './index' : import circulaire).
 */
export const CLIPS_DEHORS: Record<string, ClipDef> = {};
