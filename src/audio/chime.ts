/**
 * Carillon doux, façon xylophone, calculé une fois (OfflineAudioContext, sinon en JavaScript pur),
 * encodé en WAV 22 050 Hz mono 16 bits, puis joué par UN SEUL élément <audio> via une URL blob:.
 *
 * Pourquoi pas un AudioContext en direct : bug WebKit 291892 (son muet dans une PWA iPad).
 * Pourquoi le volume est dans le WAV : iOS ignore HTMLMediaElement.volume. Le WAV est donc
 * régénéré quand le volume change. On ne règle pas navigator.audioSession (bug WebKit 264473).
 *
 *   annonce : Mi5 (659 Hz) puis Do5 (523 Hz) 0,35 s plus tard, 1,8 s en tout ;
 *   rappel  : une seule note La5 (880 Hz) à 70 %.
 */

export type ChimeKind = 'annonce' | 'rappel';
export const CHIME_RATE = 22_050;

interface Note {
  f: number;
  t: number;
  gain: number;
}

/** Partiels d'une note : fondamentale + harmoniques qui s'éteignent plus vite (attaque boisée). */
const PARTIALS: readonly { k: number; amp: number; tau: number }[] = [
  { k: 1, amp: 1, tau: 0.45 },
  { k: 2, amp: 0.35, tau: 0.22 },
  { k: 3, amp: 0.1, tau: 0.1 },
];
const AMP_SUM = PARTIALS.reduce((s, p) => s + p.amp, 0);
const ATTACK = 0.008;
const PEAK = 0.5;
const FADE_OUT = 0.06;

export function chimeNotes(kind: ChimeKind): Note[] {
  return kind === 'annonce'
    ? [
        { f: 659.25, t: 0, gain: 1 },
        { f: 523.25, t: 0.35, gain: 1 },
      ]
    : [{ f: 880, t: 0, gain: 0.7 }];
}

/** Durée totale du carillon (secondes). */
export function chimeDuration(kind: ChimeKind): number {
  return kind === 'annonce' ? 1.8 : 1.3;
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));
}

/** Synthèse en JavaScript pur (mêmes notes que la version OfflineAudioContext). */
export function synthChime(kind: ChimeKind, volume: number, rate = CHIME_RATE): Float32Array {
  const dur = chimeDuration(kind);
  const n = Math.round(dur * rate);
  const out = new Float32Array(n);
  const vol = clamp01(volume);
  if (vol === 0) return out;
  for (const note of chimeNotes(kind)) {
    const i0 = Math.round(note.t * rate);
    const level = (PEAK * note.gain * vol) / AMP_SUM;
    for (let i = i0; i < n; i++) {
      const t = (i - i0) / rate;
      let s = 0;
      for (const p of PARTIALS) {
        const env = t < ATTACK ? t / ATTACK : Math.exp(-(t - ATTACK) / p.tau);
        s += p.amp * env * Math.sin(2 * Math.PI * note.f * p.k * t);
      }
      out[i] = (out[i] as number) + s * level;
    }
  }
  applyFadeOut(out, rate);
  return out;
}

function applyFadeOut(out: Float32Array, rate: number): void {
  const m = Math.min(out.length, Math.round(FADE_OUT * rate));
  for (let i = 0; i < m; i++) {
    const idx = out.length - m + i;
    out[idx] = (out[idx] as number) * (1 - (i + 1) / m);
  }
}

type OfflineCtor = new (channels: number, length: number, sampleRate: number) => OfflineAudioContext;

/** Rendu par OfflineAudioContext (aucun geste de l'utilisateur requis), repli en JavaScript pur. */
export async function renderChime(kind: ChimeKind, volume: number, rate = CHIME_RATE): Promise<Float32Array> {
  const g = globalThis as unknown as { OfflineAudioContext?: OfflineCtor; webkitOfflineAudioContext?: OfflineCtor };
  const Ctor = g.OfflineAudioContext ?? g.webkitOfflineAudioContext;
  const vol = clamp01(volume);
  if (!Ctor || vol === 0) return synthChime(kind, vol, rate);
  try {
    const dur = chimeDuration(kind);
    const ctx = new Ctor(1, Math.round(dur * rate), rate);
    for (const note of chimeNotes(kind)) {
      const level = (PEAK * note.gain * vol) / AMP_SUM;
      for (const p of PARTIALS) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = note.f * p.k;
        const gain = ctx.createGain();
        const a = level * p.amp;
        gain.gain.setValueAtTime(0, note.t);
        gain.gain.linearRampToValueAtTime(a, note.t + ATTACK);
        gain.gain.setTargetAtTime(0, note.t + ATTACK, p.tau);
        osc.connect(gain).connect(ctx.destination);
        osc.start(note.t);
        osc.stop(dur);
      }
    }
    const buf = await ctx.startRendering();
    const data = new Float32Array(buf.getChannelData(0));
    applyFadeOut(data, rate);
    return data;
  } catch {
    return synthChime(kind, vol, rate);
  }
}

/** Encode des échantillons [-1, 1] en WAV PCM 16 bits mono. */
export function encodeWav(samples: Float32Array, rate = CHIME_RATE): ArrayBuffer {
  const bytes = 44 + samples.length * 2;
  const buf = new ArrayBuffer(bytes);
  const v = new DataView(buf);
  const str = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  str(0, 'RIFF');
  v.setUint32(4, bytes - 8, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true); // taille du bloc fmt
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true); // octets par seconde
  v.setUint16(32, 2, true); // octets par échantillon
  v.setUint16(34, 16, true); // bits
  str(36, 'data');
  v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i] as number));
    v.setInt16(44 + i * 2, s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff), true);
  }
  return buf;
}

export type ChimeResult = 'ok' | 'blocked' | 'error';

export interface ChimeState {
  volume: number;
  /** WAV déjà calculés par OfflineAudioContext (sinon : repli en JavaScript au moment de jouer). */
  prepared: boolean;
  /** Le dernier play() a été refusé (pas encore de toucher, ou son bloqué). */
  blocked: boolean;
  plays: number;
  lastError: string | null;
}

/**
 * Lecteur du carillon : un seul <audio>, des URL blob: mises en cache par (type, volume).
 * `unlockInGesture()` doit être appelée SYNCHRONEMENT dans le gestionnaire d'un toucher.
 */
export class Chime {
  readonly audio: HTMLAudioElement;
  private volume = 0.8;
  private readonly urls = new Map<string, string>();
  private readonly order: string[] = [];
  private prepared = false;
  private blocked = false;
  private plays = 0;
  private lastError: string | null = null;
  private playToken = 0;

  constructor(opts: { audio?: HTMLAudioElement; volume?: number } = {}) {
    this.audio = opts.audio ?? new Audio();
    this.audio.preload = 'auto';
    this.audio.setAttribute('playsinline', '');
    if (opts.volume !== undefined) this.volume = clamp01(opts.volume);
  }

  /** Précalcule les deux carillons au volume courant (à lancer au démarrage, sans attendre de toucher). */
  async prepare(volume = this.volume): Promise<void> {
    this.volume = clamp01(volume);
    for (const kind of ['annonce', 'rappel'] as const) {
      const key = this.key(kind, this.volume);
      if (this.urls.has(key)) continue;
      const samples = await renderChime(kind, this.volume);
      this.store(key, samples);
    }
    this.prepared = true;
  }

  /** Change le volume (0..1) : les WAV sont régénérés (iOS ignore audio.volume). */
  setVolume(volume: number): void {
    const v = clamp01(volume);
    if (Math.abs(v - this.volume) < 0.001) return;
    this.volume = v;
    void this.prepare(v);
  }

  getVolume(): number {
    return this.volume;
  }

  /**
   * Joue un carillon. Résout à la fin du son (ou après sa durée + 1 s au plus).
   * `factor` multiplie le volume réglé (par exemple 0,6 pour la phrase du dodo).
   */
  play(kind: ChimeKind, factor = 1): Promise<ChimeResult> {
    const vol = clamp01(this.volume * factor);
    const url = this.urlFor(kind, vol);
    const token = ++this.playToken;
    const audio = this.audio;
    return new Promise<ChimeResult>((resolve) => {
      let done = false;
      const finish = (r: ChimeResult) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        audio.removeEventListener('ended', onEnded);
        resolve(r);
      };
      const onEnded = () => finish('ok');
      const timer = setTimeout(() => finish('ok'), (chimeDuration(kind) + 1) * 1000);
      audio.addEventListener('ended', onEnded);
      try {
        if (audio.getAttribute('src') !== url) audio.src = url;
        audio.currentTime = 0;
        const p = audio.play();
        this.plays++;
        if (p && typeof p.then === 'function') {
          p.then(
            () => {
              if (token === this.playToken) this.blocked = false;
            },
            (err: unknown) => {
              const name = err instanceof Error ? err.name : String(err);
              this.lastError = name;
              if (name === 'NotAllowedError') this.blocked = true;
              // Un autre play() a remplacé celui-ci (AbortError) : pas une erreur de son.
              finish(name === 'NotAllowedError' ? 'blocked' : name === 'AbortError' ? 'ok' : 'error');
            },
          );
        }
      } catch (err) {
        this.lastError = err instanceof Error ? err.name : String(err);
        finish('error');
      }
    });
  }

  /**
   * À appeler SYNCHRONEMENT dans un toucher : le carillon d'annonce est joué tout de suite,
   * ce qui débloque l'élément <audio> pour la suite (iPad, Chrome).
   */
  unlockInGesture(kind: ChimeKind = 'annonce'): Promise<ChimeResult> {
    return this.play(kind);
  }

  state(): ChimeState {
    return { volume: this.volume, prepared: this.prepared, blocked: this.blocked, plays: this.plays, lastError: this.lastError };
  }

  dispose(): void {
    this.audio.pause();
    this.audio.removeAttribute('src');
    for (const url of this.urls.values()) URL.revokeObjectURL(url);
    this.urls.clear();
    this.order.length = 0;
  }

  // ─────────────────────────── cache des WAV ───────────────────────────

  private key(kind: ChimeKind, vol: number): string {
    return `${kind}@${Math.round(vol * 20) / 20}`;
  }

  /** URL du WAV ; s'il n'est pas encore calculé, synthèse immédiate en JavaScript (quelques ms). */
  private urlFor(kind: ChimeKind, vol: number): string {
    const key = this.key(kind, vol);
    const hit = this.urls.get(key);
    if (hit) return hit;
    return this.store(key, synthChime(kind, Math.round(vol * 20) / 20));
  }

  private store(key: string, samples: Float32Array): string {
    const url = URL.createObjectURL(new Blob([encodeWav(samples)], { type: 'audio/wav' }));
    this.urls.set(key, url);
    this.order.push(key);
    // On garde au plus 6 WAV (≈ 80 Ko chacun) ; on ne révoque jamais celui en cours de lecture.
    while (this.order.length > 6) {
      const old = this.order.shift() as string;
      const u = this.urls.get(old);
      if (u && this.audio.getAttribute('src') !== u) {
        URL.revokeObjectURL(u);
        this.urls.delete(old);
      } else if (u) {
        this.order.push(old);
        break;
      }
    }
    return url;
  }
}
