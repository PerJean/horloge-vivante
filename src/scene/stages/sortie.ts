import { CLIPS } from '../../anim/clips';
import { conduire, conduire_coucou, dormir_voiture, montrer_pancarte } from '../../anim/clips/sortie';
import { eco_sautille } from '../../anim/clips/dehors';
import type { Stage, StageTable } from './types';

/**
 * SORTIE : une seule mise en scène pour tous les lieux, c'est la pancarte qui dit où il va. Il roule au
 * début et à la fin, s'arrête entre les deux, et dort dans la voiture à l'heure du dodo.
 */

/** Vitesse du paysage (u/s). */
const VITESSE = 2.2;

const VOLANT: Stage = {
  program: [
    { clip: conduire, secs: 12 },
    { clip: conduire_coucou },
  ],
  enter(rt) {
    rt.route?.setSpeed(VITESSE, true);
  },
  exit(rt) {
    rt.route?.setSpeed(0, true);
  },
};

const ARRET: Stage = {
  program: [
    { clip: montrer_pancarte },
    { clip: CLIPS.idle_stand, secs: 9 },
    { clip: CLIPS.wave },
    { clip: CLIPS.look_around, secs: 7 },
    { clip: eco_sautille },
    { clip: CLIPS.idle_stand, secs: 6 },
  ],
};

const DODO: Stage = {
  program: [{ clip: dormir_voiture, secs: 1e5 }],
  fx: [{ kind: 'zzz', every: 3.4, at: 'tete' }],
};

export const SORTIE_STAGES = { VOLANT, ARRET, DODO } as const;

export const STAGES_SORTIE: StageTable = {
  sortie: ({ target }) => (target.anchor === 'rte.volant' ? VOLANT : target.anchor === 'rte.dodo' ? DODO : ARRET),
};
