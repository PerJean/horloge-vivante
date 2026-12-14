/**
 * Garder l'écran allumé (Screen Wake Lock), en ceinture de sécurité : la vraie garantie reste
 * le réglage de la tablette (iPad : Verrouillage automatique « Jamais »), voir docs/tablette.md.
 *
 * Demande au toucher, à chaque retour au premier plan (visibilitychange visible), toutes les 60 s,
 * et au toucher suivant en cas d'échec (WebKit 255363 : la demande peut exiger un geste récent).
 */

export interface WakeLockState {
  supported: boolean;
  active: boolean;
  /** Dernière erreur (nom), par exemple « NotAllowedError ». */
  lastError: string | null;
  /** Horodatage (ms) de la dernière acquisition réussie. */
  lastAcquired: number | null;
  acquisitions: number;
  releases: number;
  failures: number;
  /** Échec en attente d'un toucher pour réessayer. */
  waitingForTouch: boolean;
}

interface SentinelLike {
  released: boolean;
  release(): Promise<void>;
  addEventListener(type: 'release', cb: () => void): void;
}
interface WakeLockApi {
  request(type: 'screen'): Promise<SentinelLike>;
}

export interface WakeLockOptions {
  nav?: Navigator;
  doc?: Document;
  intervalMs?: number;
  log?: (msg: string) => void;
}

export class WakeLockKeeper {
  private readonly api: WakeLockApi | null;
  private readonly doc: Document;
  private readonly intervalMs: number;
  private readonly log: (msg: string) => void;
  private sentinel: SentinelLike | null = null;
  private pending: Promise<boolean> | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private armed = false;
  private started = false;
  private readonly listeners = new Set<(s: WakeLockState) => void>();
  private st: WakeLockState;

  constructor(opts: WakeLockOptions = {}) {
    const nav = (opts.nav ?? (typeof navigator !== 'undefined' ? navigator : undefined)) as
      | (Navigator & { wakeLock?: WakeLockApi })
      | undefined;
    this.api = nav?.wakeLock ?? null;
    this.doc = opts.doc ?? document;
    this.intervalMs = opts.intervalMs ?? 60_000;
    this.log = opts.log ?? (() => {});
    this.st = {
      supported: Boolean(this.api),
      active: false,
      lastError: null,
      lastAcquired: null,
      acquisitions: 0,
      releases: 0,
      failures: 0,
      waitingForTouch: false,
    };
  }

  /** Active la surveillance (retour au premier plan, toutes les 60 s). Sans effet sans Wake Lock. */
  start(): void {
    if (this.started || !this.api) return;
    this.started = true;
    this.doc.addEventListener('visibilitychange', this.onVisible);
    this.timer = setInterval(() => void this.request(), this.intervalMs);
  }

  /**
   * À appeler SYNCHRONEMENT dans le gestionnaire d'un toucher : la demande part pendant le geste.
   * Démarre aussi la surveillance.
   */
  requestInGesture(): void {
    this.start();
    void this.request();
  }

  /** Demande le verrou s'il n'est pas déjà tenu. Résout à true si l'écran est (ou reste) gardé allumé. */
  request(): Promise<boolean> {
    if (!this.api) return Promise.resolve(false);
    if (this.sentinel && !this.sentinel.released) return Promise.resolve(true);
    if (this.doc.visibilityState !== 'visible') return Promise.resolve(false);
    if (this.pending) return this.pending;
    this.pending = this.api
      .request('screen')
      .then((s) => {
        this.sentinel = s;
        this.armed = false;
        this.patch({
          active: true,
          lastError: null,
          lastAcquired: Date.now(),
          acquisitions: this.st.acquisitions + 1,
          waitingForTouch: false,
        });
        s.addEventListener('release', () => {
          if (this.sentinel === s) this.sentinel = null;
          this.log('wakelock : relâché');
          this.patch({ active: false, releases: this.st.releases + 1 });
        });
        return true;
      })
      .catch((err: unknown) => {
        const name = err instanceof Error ? err.name : String(err);
        this.log(`wakelock : ${name}`);
        this.patch({ active: false, lastError: name, failures: this.st.failures + 1 });
        this.armOnNextTouch();
        return false;
      })
      .finally(() => {
        this.pending = null;
      });
    return this.pending;
  }

  private readonly onVisible = (): void => {
    if (this.doc.visibilityState === 'visible') void this.request();
  };

  /** En cas d'échec, on réessaie au prochain toucher (n'importe où sur l'écran). */
  private armOnNextTouch(): void {
    if (this.armed) return;
    this.armed = true;
    this.patch({ waitingForTouch: true });
    const retry = () => {
      this.doc.removeEventListener('pointerup', retry, true);
      this.armed = false;
      void this.request();
    };
    this.doc.addEventListener('pointerup', retry, true);
  }

  state(): WakeLockState {
    return { ...this.st };
  }

  onChange(cb: (s: WakeLockState) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private patch(p: Partial<WakeLockState>): void {
    this.st = { ...this.st, ...p };
    for (const cb of [...this.listeners]) cb(this.state());
  }

  stop(): void {
    this.started = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.doc.removeEventListener('visibilitychange', this.onVisible);
    void this.sentinel?.release().catch(() => {});
    this.sentinel = null;
  }
}
