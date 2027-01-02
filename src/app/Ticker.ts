import { Emitter } from '../core/events';
import { occKey, rappelSlotMin, resolveAt, shouldRemind } from '../core/schedule/resolve';
import type { Occurrence, Planning, Resolved } from '../core/schedule/types';
import type { TimeSource } from '../core/time/TimeSource';

/** `avance` : appui long des parents (passer à la suite, ou revenir). Comme un `tick`, il y va en marchant. */
export type ChangeReason = 'tick' | 'avance' | 'resume' | 'preview' | 'config';

export interface ChangeEvt {
  prev: Occurrence | null;
  current: Occurrence;
  next: Occurrence;
  reason: ChangeReason;
  resolved: Resolved;
}
export interface ReminderEvt {
  next: Occurrence;
  resolved: Resolved;
}
export interface TickEvt {
  now: Date;
  resolved: Resolved;
}

export type AppEvents = {
  /** Premier calcul au démarrage : pas d'annonce vocale. */
  'activity:init': TickEvt;
  'activity:change': ChangeEvt;
  'activity:reminder': ReminderEvt;
  /** Une fois par seconde (heure simulée). */
  tick: TickEvt;
  /** Saut d'horloge (> 5 s d'écart inattendu) : on replace le lapin sans le faire marcher. */
  'clock:jump': TickEvt;
};

const MIN = 60_000;

/**
 * Rythme logique de l'application : calé sur la seconde, relit toujours l'heure (rien ne s'accumule),
 * émet les changements d'activité et les rappels 5 minutes avant.
 */
export class Ticker {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private lastKey: string | null = null;
  private lastOcc: Occurrence | null = null;
  private lastNow = 0;
  private lastReal = 0;
  private remindedFor: string | null = null;
  private pendingReason: ChangeReason | null = null;
  resolved: Resolved | null = null;

  constructor(
    private readonly time: TimeSource,
    private readonly getPlanning: () => Planning,
    readonly bus: Emitter<AppEvents>,
    private readonly realNow: () => number = () => Date.now(),
  ) {}

  start(): void {
    this.stop();
    this.step();
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  /** Recalcule tout de suite (après un changement de configuration, un aperçu…). */
  refresh(reason: ChangeReason): void {
    this.pendingReason = reason;
    this.stop();
    this.step();
  }

  private schedule(): void {
    const speed = this.time.getSpeed();
    let delay: number;
    if (this.time.isFrozen()) delay = 1000;
    else if (speed > 1) delay = Math.max(50, 1000 / speed);
    else delay = 1000 - (this.time.nowMs() % 1000) + 5; // calé juste après la seconde
    this.timer = setTimeout(() => this.step(), delay);
  }

  private step(): void {
    try {
      this.compute();
    } catch (err) {
      console.error('[ticker]', err);
    }
    this.schedule();
  }

  private compute(): void {
    const now = this.time.now();
    const t = now.getTime();
    const real = this.realNow();
    const r = resolveAt(this.getPlanning(), now);
    this.resolved = r;
    const key = occKey(r.current);

    // Saut d'horloge : l'heure simulée a avancé bien plus (ou reculé) que l'heure réelle × vitesse.
    let jumped = false;
    if (this.lastReal) {
      const expected = (real - this.lastReal) * this.time.getSpeed();
      const actual = t - this.lastNow;
      if (Math.abs(actual - expected) > 5000 && !this.time.isFrozen()) jumped = true;
    }
    const sleptReal = this.lastReal ? real - this.lastReal : 0;
    this.lastNow = t;
    this.lastReal = real;

    if (this.lastKey === null) {
      this.lastKey = key;
      this.lastOcc = r.current;
      this.bus.emit('activity:init', { now, resolved: r });
    } else if (key !== this.lastKey) {
      let reason: ChangeReason = this.pendingReason ?? 'tick';
      // Page restée en arrière-plan (onglet caché, tablette en veille) : reprise, pas un vrai « tick ».
      if (reason === 'tick' && (sleptReal > 5000 || jumped)) reason = 'resume';
      const prev = this.lastOcc;
      this.lastKey = key;
      this.lastOcc = r.current;
      this.bus.emit('activity:change', { prev, current: r.current, next: r.next, reason, resolved: r });
    }
    if (jumped || (this.pendingReason && this.pendingReason !== 'tick' && this.pendingReason !== 'avance')) this.bus.emit('clock:jump', { now, resolved: r });
    this.pendingReason = null;

    // Rappel 5 minutes avant l'activité suivante (une seule fois par créneau).
    const nextKey = occKey(r.next);
    const slotLen = r.end.getTime() - r.current.start.getTime();
    if (
      r.remainingMs <= 5 * MIN &&
      r.remainingMs > 4 * MIN &&
      slotLen >= rappelSlotMin(r.next) &&
      this.remindedFor !== nextKey &&
      shouldRemind(r.next)
    ) {
      this.remindedFor = nextKey;
      this.bus.emit('activity:reminder', { next: r.next, resolved: r });
    }

    this.bus.emit('tick', { now, resolved: r });
  }
}
