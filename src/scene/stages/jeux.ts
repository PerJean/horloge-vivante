import { CLIPS } from '../../anim/clips';
import { idle, once, type StageTable } from './types';

/** Salon et jardin : jouer, lire, temps libre, jouer dehors. */
export const STAGES_JEUX: StageTable = {
  jouer: { program: [idle('sitFloor', 10), once(CLIPS.laugh, 'sitFloor'), idle('sitFloor', 8)] },
  jouer_dehors: { program: [idle('sit', 14), once(CLIPS.laugh, 'sit')] },
  lire: { program: [idle('sit', 16), once(CLIPS.look_around, 'sit')] },
  temps_libre: { program: [idle('sitFloor', 12), once(CLIPS.look_around, 'sitFloor')] },
};
