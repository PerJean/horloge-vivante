import type { ClipDef } from '../types';

/**
 * Clips de la chambre (réveil, habits, pyjama, histoire, dodo).
 * Importer les clips génériques depuis './generic' (pas depuis './index' : import circulaire).
 */
export const CLIPS_CHAMBRE: Record<string, ClipDef> = {};
