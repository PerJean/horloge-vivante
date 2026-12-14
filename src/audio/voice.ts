/**
 * Voix française (speechSynthesis).
 *
 *  - Choix de la voix : filtre /^fr([-_]|$)/i (Android dit parfois « fr_FR »), puis score
 *    (+100 fr-FR, +50 locale, +30 premium/enhanced, +20 noms connus, −40 voix « fantaisie »).
 *    Le parent peut forcer une voix (config.voice.voiceURI).
 *  - Jamais de voix anglaise : sans voix française au bout de 3 s, mode « carillon seul ».
 *  - File d'attente : une phrase à la fois ; avant chaque phrase cancel() puis 50 ms ; on garde
 *    la référence de l'énoncé (sinon Chrome perd onend) ; au bout de 15 s, cancel().
 *  - Erreur « not-allowed » : la voix est marquée bloquée (→ badge « touchez-moi »).
 */

/** Ce dont le choix de voix a besoin (compatible avec SpeechSynthesisVoice). */
export interface VoiceLike {
  name: string;
  lang: string;
  voiceURI: string;
  localService: boolean;
  default?: boolean;
}

const FRENCH = /^fr([-_]|$)/i;
const QUALITY = /premium|enhanced|natural|amélior|neural/i;
const KNOWN = /thomas|amélie|amelie|audrey|aurélie|aurelie|marie|google|hortense|julie|denise|virginie/i;
/** Voix « fantaisie » d'Apple (Eloquence et voix comiques) : à éviter pour des enfants. */
const FANCY = /(^|[^\p{L}])(eloquence|jacques|grandpa|grandma|grand-père|grand-mère|rocko|shelley|sandy|reed|flo|eddy)([^\p{L}]|$)/iu;

export function isFrench(v: Pick<VoiceLike, 'lang'>): boolean {
  return FRENCH.test(v.lang ?? '');
}

/** Score d'une voix (plus c'est haut, mieux c'est). Les voix non françaises valent −∞. */
export function scoreVoice(v: VoiceLike): number {
  if (!isFrench(v)) return Number.NEGATIVE_INFINITY;
  let s = 0;
  const lang = v.lang.replace('_', '-').toLowerCase();
  if (lang === 'fr-fr') s += 100;
  if (v.localService) s += 50;
  if (QUALITY.test(v.name)) s += 30;
  if (KNOWN.test(v.name)) s += 20;
  if (FANCY.test(v.name)) s -= 40;
  return s;
}

/** Meilleure voix française (ou la voix forcée si elle existe), sinon null. */
export function pickFrenchVoice<V extends VoiceLike>(voices: readonly V[], forcedURI: string | null = null): V | null {
  if (forcedURI) {
    const forced = voices.find((v) => v.voiceURI === forcedURI);
    if (forced) return forced;
  }
  let best: V | null = null;
  let bestScore = Number.NEGATIVE_INFINITY;
  for (const v of voices) {
    if (!isFrench(v)) continue;
    const s = scoreVoice(v);
    // À score égal, on garde l'ordre du système (sa voix par défaut d'abord).
    if (s > bestScore || (s === bestScore && v.default && !best?.default)) {
      best = v;
      bestScore = s;
    }
  }
  return best;
}

export type SpeakResult = 'ok' | 'blocked' | 'no-voice' | 'error' | 'timeout' | 'cancelled';

export interface VoiceState {
  supported: boolean;
  /** Nombre de voix exposées par le système, et de voix françaises. */
  voices: number;
  french: number;
  chosen: { name: string; lang: string; uri: string; local: boolean } | null;
  /** « not-allowed » reçu : il faut un toucher pour réactiver la voix. */
  blocked: boolean;
  /** Aucune voix française après 3 s : carillon seul. */
  chimeOnly: boolean;
  lastError: string | null;
  spoken: number;
}

export interface VoiceOptions {
  synth?: SpeechSynthesis | null;
  /** Fabrique d'énoncés (tests). */
  makeUtterance?: (text: string) => SpeechSynthesisUtterance;
  log?: (msg: string) => void;
  /** Délai maximal d'une phrase (défaut 15 s). */
  maxMs?: number;
  /** Délai avant le mode « carillon seul » (défaut 3 s). */
  noVoiceAfterMs?: number;
}

interface Job {
  text: string;
  volume: number;
  resolve: (r: SpeakResult) => void;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export class Voice {
  private readonly synth: SpeechSynthesis | null;
  private readonly makeUtterance: (text: string) => SpeechSynthesisUtterance;
  private readonly log: (msg: string) => void;
  private readonly maxMs: number;
  private all: SpeechSynthesisVoice[] = [];
  private chosen: SpeechSynthesisVoice | null = null;
  private forcedURI: string | null = null;
  private rate = 0.95;
  private pitch = 1.05;
  private blocked = false;
  private chimeOnly = false;
  private lastError: string | null = null;
  private spoken = 0;
  private readonly queue: Job[] = [];
  private busy = false;
  /** Référence de l'énoncé en cours (sinon Chrome peut perdre onend). */
  private current: SpeechSynthesisUtterance | null = null;
  private currentJob: Job | null = null;
  private readonly blockedListeners = new Set<(blocked: boolean) => void>();
  private readonly voicesListeners = new Set<() => void>();
  private noVoiceTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(opts: VoiceOptions = {}) {
    const g = globalThis as unknown as { speechSynthesis?: SpeechSynthesis };
    this.synth = opts.synth === undefined ? (g.speechSynthesis ?? null) : opts.synth;
    this.makeUtterance = opts.makeUtterance ?? ((t) => new SpeechSynthesisUtterance(t));
    this.log = opts.log ?? (() => {});
    this.maxMs = opts.maxMs ?? 15_000;
    if (!this.synth) {
      this.chimeOnly = true;
      return;
    }
    // Chargement des voix : tout de suite, sur « voiceschanged », puis à 250 ms, 1 s et 3 s
    // (iOS n'émet pas toujours l'événement).
    this.loadVoices();
    this.synth.addEventListener?.('voiceschanged', this.loadVoices);
    for (const ms of [250, 1000, 3000]) setTimeout(this.loadVoices, ms);
    this.noVoiceTimer = setTimeout(() => {
      if (!this.chosen) {
        this.chimeOnly = true;
        this.log('voix : aucune voix française, carillon seul');
        this.emitVoices();
      }
    }, opts.noVoiceAfterMs ?? 3000);
  }

  private readonly loadVoices = (): void => {
    if (!this.synth) return;
    let list: SpeechSynthesisVoice[] = [];
    try {
      list = this.synth.getVoices() ?? [];
    } catch {
      list = [];
    }
    if (list.length === 0 && this.all.length > 0) return;
    this.all = list;
    const prev = this.chosen?.voiceURI ?? null;
    this.chosen = pickFrenchVoice(list, this.forcedURI);
    if (this.chosen) this.chimeOnly = false;
    if ((this.chosen?.voiceURI ?? null) !== prev) {
      this.log(this.chosen ? `voix : ${this.chosen.name} (${this.chosen.lang})` : 'voix : aucune voix française');
      this.emitVoices();
    }
  };

  /** Voix forcée par le parent (null = choix automatique). */
  setPreferred(voiceURI: string | null): void {
    this.forcedURI = voiceURI;
    this.chosen = pickFrenchVoice(this.all, voiceURI);
    if (this.chosen) this.chimeOnly = false;
  }

  setRate(rate: number): void {
    this.rate = Math.min(1.2, Math.max(0.7, rate));
  }

  /** Applique les réglages du parent (voix forcée, vitesse). À rappeler quand la config change. */
  applyConfig(cfg: { voiceURI: string | null; rate: number }): void {
    if (cfg.voiceURI !== this.forcedURI) this.setPreferred(cfg.voiceURI);
    this.setRate(cfg.rate);
  }

  /** Voix françaises disponibles (pour le choix dans l'écran parent). */
  frenchVoices(): { uri: string; name: string; lang: string; local: boolean }[] {
    return this.all
      .filter(isFrench)
      .sort((a, b) => scoreVoice(b) - scoreVoice(a))
      .map((v) => ({ uri: v.voiceURI, name: v.name, lang: v.lang, local: v.localService }));
  }

  hasVoice(): boolean {
    return Boolean(this.synth && this.chosen);
  }

  isBlocked(): boolean {
    return this.blocked;
  }

  onBlockedChange(cb: (blocked: boolean) => void): () => void {
    this.blockedListeners.add(cb);
    return () => this.blockedListeners.delete(cb);
  }

  onVoicesChange(cb: () => void): () => void {
    this.voicesListeners.add(cb);
    return () => this.voicesListeners.delete(cb);
  }

  /**
   * À appeler SYNCHRONEMENT dans un toucher : un énoncé muet débloque la synthèse (iOS, Chrome),
   * et la voix n'est plus marquée bloquée.
   */
  unlockInGesture(): void {
    if (!this.synth) return;
    try {
      this.synth.cancel();
      const u = this.makeUtterance(' ');
      u.volume = 0;
      u.lang = this.chosen?.lang ?? 'fr-FR';
      this.current = u;
      this.synth.speak(u);
      this.synth.resume?.();
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
    }
    this.setBlocked(false);
  }

  /**
   * Dit une phrase (mise en file d'attente). `interrupt` vide la file et coupe la phrase en cours.
   * `volume` : 0..1 (iOS peut l'ignorer : c'est alors le volume système qui compte).
   */
  say(text: string, opts: { volume?: number; interrupt?: boolean } = {}): Promise<SpeakResult> {
    if (opts.interrupt) this.stop();
    return new Promise<SpeakResult>((resolve) => {
      this.queue.push({ text, volume: Math.min(1, Math.max(0, opts.volume ?? 1)), resolve });
      void this.pump();
    });
  }

  /** Vide la file et coupe la phrase en cours. */
  stop(): void {
    for (const job of this.queue.splice(0)) job.resolve('cancelled');
    if (this.currentJob) {
      try {
        this.synth?.cancel();
      } catch {
        /* rien */
      }
    }
  }

  private async pump(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      while (this.queue.length > 0) {
        const job = this.queue.shift() as Job;
        job.resolve(await this.speakOne(job));
      }
    } finally {
      this.busy = false;
    }
  }

  private async speakOne(job: Job): Promise<SpeakResult> {
    const synth = this.synth;
    if (!synth || !this.chosen) return 'no-voice';
    try {
      synth.cancel();
    } catch {
      /* rien */
    }
    await sleep(50);
    const u = this.makeUtterance(job.text);
    u.voice = this.chosen;
    u.lang = this.chosen.lang || 'fr-FR';
    u.rate = this.rate;
    u.pitch = this.pitch;
    u.volume = job.volume;
    this.current = u;
    this.currentJob = job;
    const result = await new Promise<SpeakResult>((resolve) => {
      const timer = setTimeout(() => {
        try {
          synth.cancel();
        } catch {
          /* rien */
        }
        resolve('timeout');
      }, this.maxMs);
      u.onend = () => {
        clearTimeout(timer);
        resolve('ok');
      };
      u.onerror = (e: SpeechSynthesisErrorEvent) => {
        clearTimeout(timer);
        const code = e.error ?? 'error';
        if (code === 'not-allowed') {
          this.setBlocked(true);
          resolve('blocked');
        } else if (code === 'interrupted' || code === 'canceled') {
          resolve('cancelled');
        } else {
          this.lastError = code;
          this.log(`voix : erreur ${code}`);
          resolve('error');
        }
      };
      try {
        synth.speak(u);
      } catch (err) {
        clearTimeout(timer);
        this.lastError = err instanceof Error ? err.message : String(err);
        resolve('error');
      }
    });
    this.current = null;
    this.currentJob = null;
    if (result === 'ok') {
      this.spoken++;
      this.setBlocked(false);
    }
    return result;
  }

  private setBlocked(on: boolean): void {
    if (on === this.blocked) return;
    this.blocked = on;
    if (on) this.log('voix : bloquée (il faut toucher l’écran)');
    for (const cb of [...this.blockedListeners]) cb(on);
  }

  private emitVoices(): void {
    for (const cb of [...this.voicesListeners]) cb();
  }

  state(): VoiceState {
    const c = this.chosen;
    return {
      supported: Boolean(this.synth),
      voices: this.all.length,
      french: this.all.filter(isFrench).length,
      chosen: c ? { name: c.name, lang: c.lang, uri: c.voiceURI, local: c.localService } : null,
      blocked: this.blocked,
      chimeOnly: this.chimeOnly || !this.chosen,
      lastError: this.lastError,
      spoken: this.spoken,
    };
  }

  dispose(): void {
    this.stop();
    if (this.noVoiceTimer) clearTimeout(this.noVoiceTimer);
    this.synth?.removeEventListener?.('voiceschanged', this.loadVoices);
    this.blockedListeners.clear();
    this.voicesListeners.clear();
    void this.current;
  }
}
