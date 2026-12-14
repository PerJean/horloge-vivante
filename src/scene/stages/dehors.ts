import { CLIPS } from '../../anim/clips';
import { idle, once, type StageTable } from './types';

/** École (classe, récré, cantine) et église. */
export const STAGES_DEHORS: StageTable = {
  ecole: ({ target }) =>
    target.phase === 'classe'
      ? { program: [idle('sit', 10), once(CLIPS.look_around, 'sit'), idle('sit', 8)] }
      : { program: [idle('stand', 6), once(CLIPS.laugh, 'stand'), idle('stand', 6)] },
  cantine: ({ target }) =>
    target.phase === 'recre'
      ? { program: [idle('stand', 6), once(CLIPS.laugh, 'stand')] }
      : { program: [{ clip: CLIPS.eatSpoon, secs: 30 }, idle('sit', 6)] },
  eglise: { program: [idle('sit', 20), once(CLIPS.look_around, 'sit')] },
};
