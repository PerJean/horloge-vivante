import { describe, expect, it } from 'vitest';
import { CHIME_RATE, chimeDuration, chimeNotes, encodeWav, renderChime, synthChime } from '../../src/audio/chime';

const peak = (s: Float32Array) => s.reduce((m, x) => Math.max(m, Math.abs(x)), 0);

/** Fréquence dominante estimée par passages à zéro, sur une fenêtre [t0, t0 + dur]. */
function zeroCrossFreq(s: Float32Array, t0: number, dur: number, rate = CHIME_RATE): number {
  const i0 = Math.round(t0 * rate);
  const i1 = Math.round((t0 + dur) * rate);
  let n = 0;
  for (let i = i0 + 1; i < i1; i++) if (((s[i - 1] as number) < 0) !== ((s[i] as number) < 0)) n++;
  return n / 2 / dur;
}

describe('carillon', () => {
  it('annonce : Mi5 puis Do5, 1,8 s ; rappel : La5', () => {
    expect(chimeNotes('annonce').map((n) => Math.round(n.f))).toEqual([659, 523]);
    expect(chimeNotes('rappel').map((n) => Math.round(n.f))).toEqual([880]);
    expect(chimeDuration('annonce')).toBeCloseTo(1.8);
  });

  it('synthèse : bonne durée à 22 050 Hz, jamais saturée, douce à la fin', () => {
    const s = synthChime('annonce', 1);
    expect(s.length).toBe(Math.round(1.8 * CHIME_RATE));
    expect(peak(s)).toBeLessThanOrEqual(1);
    expect(peak(s)).toBeGreaterThan(0.2);
    expect(Math.abs(s[s.length - 1] as number)).toBeLessThan(1e-3);
  });

  it('le volume est intégré au son (iOS ignore audio.volume)', () => {
    const fort = peak(synthChime('rappel', 1));
    const doux = peak(synthChime('rappel', 0.5));
    expect(doux / fort).toBeCloseTo(0.5, 2);
    expect(peak(synthChime('rappel', 0))).toBe(0);
  });

  it('on entend bien La5 pour le rappel (≈ 880 Hz)', () => {
    // Les harmoniques s'éteignent vite : après 0,4 s, la fondamentale domine.
    const f = zeroCrossFreq(synthChime('rappel', 1), 0.4, 0.3);
    expect(Math.abs(f - 880)).toBeLessThan(25);
  });

  it('repli en JavaScript pur sans OfflineAudioContext (Node)', async () => {
    const s = await renderChime('annonce', 0.8);
    expect(s.length).toBe(Math.round(1.8 * CHIME_RATE));
  });

  it('WAV PCM 16 bits mono 22 050 Hz', () => {
    const samples = synthChime('rappel', 0.8);
    const buf = encodeWav(samples);
    const v = new DataView(buf);
    const str = (o: number, n: number) => String.fromCharCode(...new Uint8Array(buf, o, n));
    expect(str(0, 4)).toBe('RIFF');
    expect(str(8, 4)).toBe('WAVE');
    expect(str(36, 4)).toBe('data');
    expect(v.getUint16(20, true)).toBe(1); // PCM
    expect(v.getUint16(22, true)).toBe(1); // mono
    expect(v.getUint32(24, true)).toBe(22_050);
    expect(v.getUint16(34, true)).toBe(16);
    expect(v.getUint32(40, true)).toBe(samples.length * 2);
    expect(buf.byteLength).toBe(44 + samples.length * 2);
  });
});
