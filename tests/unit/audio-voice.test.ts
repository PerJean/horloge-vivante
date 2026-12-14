import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isFrench, pickFrenchVoice, scoreVoice, Voice, type VoiceLike } from '../../src/audio/voice';

const v = (name: string, lang: string, localService = true, extra: Partial<VoiceLike> = {}): VoiceLike => ({
  name,
  lang,
  voiceURI: `uri:${name}:${lang}`,
  localService,
  ...extra,
});

describe('scoreVoice', () => {
  it('barème : +100 fr-FR, +50 locale, +30 premium/enhanced, +20 nom connu, −40 fantaisie', () => {
    expect(scoreVoice(v('Amélie (Premium)', 'fr-FR'))).toBe(200);
    expect(scoreVoice(v('Thomas', 'fr-FR'))).toBe(170);
    expect(scoreVoice(v('Google français', 'fr-FR', false))).toBe(120);
    expect(scoreVoice(v('Amélie', 'fr-CA'))).toBe(70);
    expect(scoreVoice(v('Audrey (Enhanced)', 'fr-FR'))).toBe(200);
    expect(scoreVoice(v('Inconnue', 'fr-BE', false))).toBe(0);
  });

  it('voix « fantaisie » (Eloquence) pénalisées', () => {
    expect(scoreVoice(v('Jacques', 'fr-FR'))).toBe(110);
    expect(scoreVoice(v('Grandma (Français (France))', 'fr-FR'))).toBe(110);
    expect(scoreVoice(v('Eddy (Français (France))', 'fr-FR'))).toBe(110);
  });

  it('Android : « fr_FR » est bien du français de France', () => {
    expect(isFrench({ lang: 'fr_FR' })).toBe(true);
    expect(scoreVoice(v('fr-fr-x-frc-local', 'fr_FR'))).toBe(150);
  });

  it('jamais de voix non française', () => {
    expect(scoreVoice(v('Samantha', 'en-US'))).toBe(Number.NEGATIVE_INFINITY);
    expect(isFrench({ lang: 'fry-NL' })).toBe(false);
    expect(isFrench({ lang: 'fr' })).toBe(true);
  });
});

describe('pickFrenchVoice', () => {
  const voices = [
    v('Samantha', 'en-US'),
    v('Jacques', 'fr-FR'),
    v('Google français', 'fr-FR', false),
    v('Thomas', 'fr-FR'),
    v('Amélie', 'fr-CA'),
  ];

  it('choisit la meilleure voix française', () => {
    expect(pickFrenchVoice(voices)?.name).toBe('Thomas');
  });

  it('voix forcée par le parent (config.voice.voiceURI)', () => {
    expect(pickFrenchVoice(voices, 'uri:Amélie:fr-CA')?.name).toBe('Amélie');
    // Voix forcée disparue : retour au choix automatique.
    expect(pickFrenchVoice(voices, 'uri:disparue')?.name).toBe('Thomas');
  });

  it('aucune voix française : null (carillon seul), jamais une voix anglaise', () => {
    expect(pickFrenchVoice([v('Samantha', 'en-US'), v('Daniel', 'en-GB')])).toBeNull();
    expect(pickFrenchVoice([])).toBeNull();
  });
});

// ───────────────────────────── file d'attente ─────────────────────────────

class FakeUtterance {
  voice: unknown = null;
  lang = '';
  rate = 1;
  pitch = 1;
  volume = 1;
  onend: (() => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  constructor(public text: string) {}
}

class FakeSynth {
  voices: VoiceLike[];
  spoken: FakeUtterance[] = [];
  cancels = 0;
  /** Code d'erreur à renvoyer à la prochaine phrase (non muette). */
  failWith: string | null = null;
  constructor(voices: VoiceLike[]) {
    this.voices = voices;
  }
  private onVoices: (() => void) | null = null;
  getVoices() {
    return this.voices;
  }
  addEventListener(_type: string, cb: () => void) {
    this.onVoices = cb;
  }
  removeEventListener() {
    this.onVoices = null;
  }
  /** Le système annonce de nouvelles voix (« voiceschanged »). */
  setVoices(list: VoiceLike[]) {
    this.voices = list;
    this.onVoices?.();
  }
  cancel() {
    this.cancels++;
  }
  resume() {}
  speak(u: FakeUtterance) {
    this.spoken.push(u);
    if (u.text.trim() === '') return;
    const fail = this.failWith;
    this.failWith = null;
    setTimeout(() => (fail ? u.onerror?.({ error: fail }) : u.onend?.()), 100);
  }
}

function makeVoice(voices: VoiceLike[]) {
  const synth = new FakeSynth(voices);
  const voice = new Voice({
    synth: synth as unknown as SpeechSynthesis,
    makeUtterance: (t) => new FakeUtterance(t) as unknown as SpeechSynthesisUtterance,
  });
  return { synth, voice };
}

describe('Voice (file d’attente, blocage, carillon seul)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('une phrase à la fois, chacune précédée de cancel() puis 50 ms', async () => {
    const { synth, voice } = makeVoice([v('Thomas', 'fr-FR')]);
    const p1 = voice.say('Une.');
    const p2 = voice.say('Deux.', { volume: 0.5 });
    await vi.advanceTimersByTimeAsync(49);
    expect(synth.spoken).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(2);
    expect(synth.spoken.map((u) => u.text)).toEqual(['Une.']);
    await vi.advanceTimersByTimeAsync(100);
    expect(await p1).toBe('ok');
    await vi.advanceTimersByTimeAsync(200);
    expect(await p2).toBe('ok');
    expect(synth.spoken.map((u) => u.text)).toEqual(['Une.', 'Deux.']);
    expect(synth.spoken[1]?.volume).toBe(0.5);
    expect(synth.spoken[0]?.lang).toBe('fr-FR');
    expect(synth.cancels).toBeGreaterThanOrEqual(2);
  });

  it('« not-allowed » : voix bloquée (→ badge « touchez-moi »), débloquée au toucher suivant', async () => {
    const { synth, voice } = makeVoice([v('Thomas', 'fr-FR')]);
    const events: boolean[] = [];
    voice.onBlockedChange((b) => events.push(b));
    synth.failWith = 'not-allowed';
    const p = voice.say('Bonjour.');
    await vi.advanceTimersByTimeAsync(200);
    expect(await p).toBe('blocked');
    expect(voice.isBlocked()).toBe(true);
    voice.unlockInGesture();
    expect(voice.isBlocked()).toBe(false);
    expect(events).toEqual([true, false]);
  });

  it('délai maximal de 15 s par phrase', async () => {
    const synth = new FakeSynth([v('Thomas', 'fr-FR')]);
    synth.speak = (u: FakeUtterance) => void synth.spoken.push(u); // ne finit jamais
    const voice = new Voice({
      synth: synth as unknown as SpeechSynthesis,
      makeUtterance: (t) => new FakeUtterance(t) as unknown as SpeechSynthesisUtterance,
    });
    const p = voice.say('Très longue phrase.');
    await vi.advanceTimersByTimeAsync(15_100);
    expect(await p).toBe('timeout');
  });

  it('aucune voix française au bout de 3 s : carillon seul, rien n’est dit', async () => {
    const { synth, voice } = makeVoice([v('Samantha', 'en-US')]);
    await vi.advanceTimersByTimeAsync(3100);
    expect(voice.state().chimeOnly).toBe(true);
    expect(voice.hasVoice()).toBe(false);
    const p = voice.say('Bonjour.');
    await vi.advanceTimersByTimeAsync(100);
    expect(await p).toBe('no-voice');
    expect(synth.spoken.filter((u) => u.text.trim() !== '')).toHaveLength(0);
  });

  it('voix française arrivée en retard (voiceschanged) : on reparle', async () => {
    const { synth, voice } = makeVoice([]);
    await vi.advanceTimersByTimeAsync(3100);
    expect(voice.state().chimeOnly).toBe(true);
    synth.setVoices([v('Amélie', 'fr-FR')]);
    expect(voice.hasVoice()).toBe(true);
    expect(voice.state().chosen?.name).toBe('Amélie');
    expect(voice.state().chimeOnly).toBe(false);
  });
});
