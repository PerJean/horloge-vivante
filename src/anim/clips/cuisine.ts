import type { ClipDef } from '../types';

/**
 * Clips de la cuisine et de la salle de bain (repas, goûter, dents).
 * Importer les clips génériques depuis './generic' (pas depuis './index' : import circulaire).
 */
export const CLIPS_CUISINE: Record<string, ClipDef> = {};
