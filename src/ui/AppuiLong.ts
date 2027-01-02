import { htmlEl } from './dom';

const DOTS = 12;

export interface AppuiLongOptions {
  holdMs: number;
  /** Délai avant de montrer l'anneau : un toucher court ne l'allume pas. */
  ringDelayMs: number;
  /** false = l'appui ne fait rien (l'anneau ne s'allume pas). */
  enabled?: () => boolean;
}

/**
 * Appui long sur `el` : un anneau de 12 points s'allume peu à peu (animation d'opacité, pas de tracé animé).
 * L'appui est annulé au relâchement, à l'annulation du pointeur ou s'il sort de la zone.
 * Le « click » qui suit un appui réussi est avalé : un toucher court garde son propre effet.
 */
export class AppuiLong {
  private readonly listeners = new Set<() => void>();
  private holdTimer: ReturnType<typeof setTimeout> | null = null;
  private ringTimer: ReturnType<typeof setTimeout> | null = null;
  private pointerId: number | null = null;
  private avaleClick = false;

  /** `ringHost` : élément placé en CSS, autour duquel les points sont répartis. */
  constructor(
    private readonly el: HTMLElement,
    ringHost: HTMLElement,
    private readonly opts: AppuiLongOptions,
  ) {
    ringHost.classList.add('hv-anneau');
    const fillMs = Math.max(200, opts.holdMs - opts.ringDelayMs);
    for (let k = 0; k < DOTS; k++) {
      const dot = htmlEl('i', '', ringHost);
      dot.style.transform = `rotate(${k * (360 / DOTS)}deg)`;
      dot.style.setProperty('--hv-delai', `${Math.round((k * fillMs) / DOTS)}ms`);
    }
    el.addEventListener('pointerdown', this.onDown);
    el.addEventListener('pointerup', this.reset);
    el.addEventListener('pointercancel', this.reset);
    el.addEventListener('pointerleave', this.reset);
    // Au doigt, le pointeur est capturé implicitement : on vérifie nous-mêmes qu'il reste dans la zone.
    el.addEventListener('pointermove', this.onMove);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('click', this.onClick, { capture: true });
  }

  on(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private readonly onMove = (e: PointerEvent): void => {
    if (this.pointerId === null || e.pointerId !== this.pointerId) return;
    const r = this.el.getBoundingClientRect();
    const tol = 12;
    if (e.clientX < r.left - tol || e.clientX > r.right + tol || e.clientY < r.top - tol || e.clientY > r.bottom + tol) {
      this.reset();
    }
  };

  private readonly onClick = (e: Event): void => {
    if (!this.avaleClick) return;
    this.avaleClick = false;
    e.stopImmediatePropagation();
  };

  private readonly onDown = (e: PointerEvent): void => {
    if (this.pointerId !== null) return;
    this.avaleClick = false;
    if (this.opts.enabled && !this.opts.enabled()) return;
    this.pointerId = e.pointerId;
    this.ringTimer = setTimeout(() => this.el.classList.add('hv-holding'), this.opts.ringDelayMs);
    this.holdTimer = setTimeout(() => {
      this.reset();
      this.avaleClick = true;
      for (const cb of [...this.listeners]) {
        try {
          cb();
        } catch (err) {
          console.error('[appui long]', err);
        }
      }
    }, this.opts.holdMs);
  };

  private readonly reset = (): void => {
    if (this.holdTimer) clearTimeout(this.holdTimer);
    if (this.ringTimer) clearTimeout(this.ringTimer);
    this.holdTimer = null;
    this.ringTimer = null;
    this.pointerId = null;
    this.el.classList.remove('hv-holding');
  };

  dispose(): void {
    this.reset();
    this.listeners.clear();
  }
}
