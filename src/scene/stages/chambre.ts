import { CLIPS } from '../../anim/clips';
import { idle, once, type StageTable } from './types';

/** Chambre : réveil, s'habiller, pyjama, histoire, dodo. */
export const STAGES_CHAMBRE: StageTable = {
  reveil: { program: [once(CLIPS.stretch, 'sitBed'), idle('sitBed', 6), once(CLIPS.yawn, 'sitBed'), idle('sitBed', 10)] },
  habiller: { program: [once(CLIPS.look_around, 'stand'), idle('stand', 6)] },
  pyjama: { program: [once(CLIPS.yawn, 'stand'), idle('stand', 8)] },
  histoire: { program: [{ clip: CLIPS.drowsy_sitBed, secs: 40 }] },
  dormir: {
    program: [{ clip: CLIPS.sleep, secs: 60 }],
    fx: [{ kind: 'zzz', every: 3.2, at: 'tete', count: 1 }],
  },
};
