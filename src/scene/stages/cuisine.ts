import { CLIPS } from '../../anim/clips';
import { idle, type Stage, type StageTable } from './types';

/** Repas : cuillère, bol ; la vapeur monte du bol. */
const meal = (table: string[], steam: string | null): Stage => ({
  program: [{ clip: CLIPS.eatSpoon, secs: 24 }, idle('sit', 5)],
  table,
  fx: steam ? [{ kind: 'vapeur', every: 1.6, at: { prop: steam }, count: 2, scale: 0.7 }] : [],
});

/** Cuisine et salle de bain : repas, goûter, dents. */
export const STAGES_CUISINE: StageTable = {
  petit_dej: meal(['bol', 'tartine', 'verre_lait'], 'bol'),
  gouter: meal(['pain_chocolat', 'compote'], null),
  dejeuner: meal(['bol', 'verre_lait'], 'bol'),
  diner: meal(['soupe', 'verre_lait'], 'soupe'),
  dents: { program: [{ clip: CLIPS.brushTeeth, secs: 48 }, idle('stool', 4)] },
};
