import { describe, expect, it } from 'vitest';
import type { ChangeReason } from '../../src/app/Ticker';
import {
  Announcer,
  decide,
  NIGHT_TOUCH_VOLUME,
  SLEEP_VOLUME,
  touchText,
  type AnnouncerEvent,
} from '../../src/audio/announcer';
import type { ChimeKind } from '../../src/audio/chime';
import { reminderText } from '../../src/audio/phrases.fr';
import { defaultConfig } from '../../src/core/schedule/defaults';
import { resolveAt } from '../../src/core/schedule/resolve';
import type { Config, Resolved } from '../../src/core/schedule/types';

// Semaine de référence : lundi 11 janvier 2027 (planning « école »), mercredi 13, dimanche 17.
const at = (d: number, h: number, m: number, s = 0) => new Date(2027, 0, d, h, m, s);
const cfg = (patch: (c: Config) => void = () => {}): Config => {
  const c = defaultConfig();
  patch(c);
  return c;
};

/** Événement « changement d'activité » tel que l'émet le Ticker, vu à l'instant `now`. */
function change(now: Date, reason: ChangeReason = 'tick', config = cfg()): AnnouncerEvent {
  const r = resolveAt(config.planning, now);
  const prev = resolveAt(config.planning, new Date(r.current.start.getTime() - 1)).current;
  return { type: 'activity:change', prev, current: r.current, next: r.next, reason, resolved: r };
}

/** Événement « rappel 5 min avant ». */
function reminder(now: Date, config = cfg()): AnnouncerEvent {
  const r = resolveAt(config.planning, now);
  return { type: 'activity:reminder', next: r.next, resolved: r };
}

describe('decide() : annonces des changements', () => {
  it('lundi 20:00 : carillon puis la phrase des dents', () => {
    const now = at(11, 20, 0, 1);
    const d = decide(change(now), cfg(), now);
    expect(d.chime).toBe('annonce');
    expect(d.text).toBe('C’est l’heure de se brosser les dents. En haut, en bas, partout !');
    expect(d.volume).toBe(1);
  });

  it('le nom du lapin remplace {nom}', () => {
    const now = at(11, 18, 0, 1);
    const d = decide(change(now), cfg((c) => (c.bunnyName = 'Pompon')), now);
    expect(d.text).toBe('C’est l’heure de lire. Pompon a choisi un livre. Et toi ?');
  });

  it('phrase du dodo à 60 % du volume', () => {
    const now = at(11, 20, 30, 1);
    const d = decide(change(now), cfg(), now);
    expect(d.chime).toBe('annonce');
    expect(d.text).toBe('Bonne nuit ! Lapinou fait dodo. Fais de beaux rêves.');
    expect(d.volume).toBe(SLEEP_VOLUME);
    expect(SLEEP_VOLUME).toBeCloseTo(0.6);
  });

  it('nuit silencieuse : à partir de dodo + 1 min', () => {
    const late = at(11, 20, 31, 30);
    expect(decide(change(late), cfg(), late)).toMatchObject({ chime: null, text: null, why: 'nuit' });
    const deep = at(12, 2, 0);
    expect(decide(change(deep, 'resume'), cfg(), deep).chime).toBeNull();
  });

  it('réveil annoncé seulement si « annonce du réveil » est cochée', () => {
    const now = at(12, 7, 0, 2); // mardi 07:00, après la nuit
    const on = decide(change(now), cfg(), now);
    expect(on.chime).toBe('annonce');
    expect(on.text).toBe('Bonjour ! C’est l’heure de se réveiller.');
    const off = decide(change(now), cfg((c) => (c.voice.announceWake = false)), now);
    expect(off).toMatchObject({ chime: null, text: null });
  });

  it('créneau « annonce: false » (cantine) : silence', () => {
    const now = at(11, 12, 0, 1);
    expect(decide(change(now), cfg(), now)).toMatchObject({ chime: null, text: null, why: 'annonce:false' });
  });

  it('annonce coupée par le parent sur un créneau précis', () => {
    const c = cfg((x) => {
      const slot = x.planning.templates.ecole?.slots.find((s) => s.a === 'gouter');
      if (slot) slot.annonce = false;
    });
    const now = at(11, 16, 30, 1);
    expect(decide(change(now, 'tick', c), c, now).chime).toBeNull();
  });

  it('reprise tardive (> 2 min après le changement) : silence ; reprise rapide : annonce', () => {
    const late = at(11, 7, 20); // petit-déj depuis 07:15
    expect(decide(change(late, 'resume'), cfg(), late)).toMatchObject({ chime: null, why: 'changement ancien' });
    const soon = at(11, 7, 16, 30);
    expect(decide(change(soon, 'resume'), cfg(), soon).chime).toBe('annonce');
  });

  it('aperçu (« Tester une heure ») : toujours annoncé, même longtemps après le début du créneau', () => {
    const now = at(13, 12, 40); // mercredi, déjeuner depuis 12:00
    const d = decide(change(now, 'preview'), cfg(), now);
    expect(d.chime).toBe('annonce');
    expect(d.text).toBe('À table ! C’est l’heure du déjeuner.');
  });

  it('voix coupée : rien du tout', () => {
    const now = at(11, 20, 0, 1);
    expect(decide(change(now), cfg((c) => (c.voice.enabled = false)), now).chime).toBeNull();
  });
});

describe('decide() : rappels 5 minutes avant', () => {
  it('goûter (30 min) → « Dans cinq minutes, on joue. »', () => {
    const now = at(11, 16, 55);
    const d = decide(reminder(now), cfg(), now);
    expect(d.chime).toBe('rappel');
    expect(d.text).toBe('Dans cinq minutes, on joue.');
  });

  it('pendant le jeu, le rappel commence par « On commence à ranger les jouets. »', () => {
    const now = at(11, 17, 55);
    expect(decide(reminder(now), cfg(), now).text).toBe(
      'On commence à ranger les jouets. Dans cinq minutes, c’est l’heure de lire.',
    );
    const dehors = at(13, 16, 25); // mercredi : jouer dehors 13:00 → goûter 16:30
    expect(decide(reminder(dehors), cfg(), dehors).text).toBe(
      'On commence à ranger les jouets. Dans cinq minutes, c’est le goûter.',
    );
  });

  it('pas de rappel si le créneau en cours dure moins de 30 min', () => {
    const now = at(11, 19, 55); // pyjama 19:45 → dents 20:00 (15 min)
    expect(decide(reminder(now), cfg(), now)).toMatchObject({ chime: null, why: 'créneau court' });
  });

  it('pas de rappel la nuit', () => {
    const now = at(12, 6, 55); // mardi, avant le réveil
    expect(decide(reminder(now), cfg(), now).chime).toBeNull();
  });

  it('rappels coupés par le parent', () => {
    const now = at(11, 16, 55);
    expect(decide(reminder(now), cfg((c) => (c.voice.reminder5min = false)), now).chime).toBeNull();
  });

  it('ponctuation : pas de point en trop après « ! »', () => {
    expect(reminderText({ activity: 'dormir' }, { activity: 'histoire' }, 'Lapinou')).toBe('Dans cinq minutes, au lit !');
    expect(reminderText({ activity: 'cantine' }, { activity: 'ecole' }, 'Lapinou')).toBeNull();
  });
});

describe('textes des touchers', () => {
  const c = cfg();
  const res = (now: Date): Resolved => resolveAt(c.planning, now);

  it('horloge : « Il est sept heures et quart. »', () => {
    const now = at(11, 7, 15);
    expect(touchText('clock', now, res(now), c)).toBe('Il est sept heures et quart.');
  });

  it('horloge la nuit : « Chut… Lapinou dort. Le réveil, c’est à sept heures. »', () => {
    const now = at(11, 23, 0);
    expect(touchText('clock', now, res(now), c)).toBe('Chut… Lapinou dort. Le réveil, c’est à sept heures.');
    const sam = at(15, 23, 0); // vendredi soir → samedi, réveil à 07:30
    expect(touchText('clock', sam, res(sam), c)).toBe('Chut… Lapinou dort. Le réveil, c’est à sept heures et demie.');
  });

  it('bulle : « Ensuite : le dîner, dans vingt minutes. »', () => {
    const now = at(11, 18, 40);
    expect(touchText('bubble', now, res(now), c)).toBe('Ensuite : le dîner, dans vingt minutes.');
  });

  it('badge : répète la phrase de l’activité en cours', () => {
    const now = at(11, 20, 5);
    expect(touchText('badge', now, res(now), c)).toBe('C’est l’heure de se brosser les dents. En haut, en bas, partout !');
  });
});

describe('Announcer (carillon, 250 ms, phrase ; anti-rebond des touchers)', () => {
  function rig(opts: { hasVoice?: boolean; silenced?: boolean } = {}) {
    const calls: string[] = [];
    let real = 0;
    const config = cfg();
    let now = at(11, 20, 0, 1);
    const a = new Announcer({
      chime: {
        play: async (k: ChimeKind, f = 1) => {
          calls.push(`chime:${k}@${f}`);
          return 'ok';
        },
      },
      voice: {
        say: async (t: string, o?: { volume?: number }) => {
          calls.push(`say:${t}@${o?.volume ?? 1}`);
          return 'ok';
        },
        hasVoice: () => opts.hasVoice ?? true,
      },
      getConfig: () => config,
      now: () => now,
      realNow: () => real,
      isSilenced: () => opts.silenced ?? false,
      sleep: async (ms) => {
        calls.push(`sleep:${ms}`);
      },
    });
    return {
      a,
      calls,
      config,
      advance: (ms: number) => (real += ms),
      setNow: (d: Date) => (now = d),
    };
  }

  it('changement : carillon, pause de 250 ms, puis la phrase au volume réglé', async () => {
    const { a, calls } = rig();
    const now = at(11, 20, 0, 1);
    await a.handle(change(now));
    expect(calls).toEqual([
      'chime:annonce@1',
      'sleep:250',
      'say:C’est l’heure de se brosser les dents. En haut, en bas, partout !@0.8',
    ]);
  });

  it('phrase du dodo : volume × 0,6 (carillon compris)', async () => {
    const { a, calls, setNow } = rig();
    const now = at(11, 20, 30, 1);
    setNow(now);
    await a.handle(change(now));
    expect(calls[0]).toBe(`chime:annonce@${SLEEP_VOLUME}`);
    expect(calls[2]).toMatch(/@0\.48$/);
  });

  it('écran parent ouvert : silence', async () => {
    const { a, calls } = rig({ silenced: true });
    const d = await a.handle(change(at(11, 20, 0, 1)));
    expect(d.chime).toBeNull();
    expect(calls).toEqual([]);
  });

  it('touchers : une réaction toutes les 4 s au plus', () => {
    const { a, calls, advance } = rig();
    const r = resolveAt(defaultConfig().planning, at(11, 20, 0, 1));
    expect(a.react('clock', r)).toBe('Il est huit heures.');
    advance(3000);
    expect(a.react('bubble', r)).toBeNull();
    advance(1000);
    expect(a.react('bubble', r)).toBe('Ensuite : l’histoire, dans quinze minutes.');
    expect(calls.filter((c) => c.startsWith('say:'))).toHaveLength(2);
  });

  it('la nuit, les réactions sont à 50 % du volume', () => {
    const { a, calls, setNow } = rig();
    const now = at(11, 23, 0);
    setNow(now);
    a.react('clock', resolveAt(defaultConfig().planning, now));
    expect(calls[0]).toBe(`say:Chut… Lapinou dort. Le réveil, c’est à sept heures.@${0.8 * NIGHT_TOUCH_VOLUME}`);
  });

  it('sans voix française : un petit carillon à la place de la phrase', () => {
    const { a, calls } = rig({ hasVoice: false });
    a.react('clock', resolveAt(defaultConfig().planning, at(11, 20, 0, 1)));
    expect(calls).toEqual(['chime:rappel@1']);
  });
});

describe('sieste', () => {
  // Mercredi : sieste de 13:00 à 14:30, puis jeux dehors.
  const c = cfg((x) => {
    const slots = x.planning.templates.maison!.slots;
    slots.splice(slots.findIndex((s) => s.t === '13:00'), 1, { t: '13:00', a: 'sieste' }, { t: '14:30', a: 'jouer_dehors' });
  });

  it('annoncée doucement', () => {
    const now = at(13, 13, 0, 1);
    expect(decide(change(now, 'tick', c), c, now)).toMatchObject({ chime: 'annonce', text: 'C’est l’heure de la sieste. Chut…', volume: SLEEP_VOLUME });
  });

  it('pas de rappel 5 min avant la fin, mais la suite est annoncée normalement', () => {
    const avant = at(13, 14, 25);
    expect(decide(reminder(avant, c), c, avant)).toMatchObject({ chime: null, text: null, why: 'sieste' });
    const fin = at(13, 14, 30, 1);
    expect(decide(change(fin, 'tick', c), c, fin)).toMatchObject({ chime: 'annonce', volume: 1 });
  });
});
