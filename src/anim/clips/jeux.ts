import type { ClipDef } from '../types';

/**
 * Clips de du salon et du jardin (jouer, lire, temps libre, jouer dehors).
 * Importer les clips génériques depuis './generic' (pas depuis './index' : import circulaire).
 */
export const CLIPS_JEUX: Record<string, ClipDef> = {};
