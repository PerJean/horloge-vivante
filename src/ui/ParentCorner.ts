import { htmlEl } from './dom';

/**
 * Zone invisible de 96 × 96 px en haut à droite : un appui long de 3 s ouvre l'accès parent.
 * Après 0,6 s, un anneau de 12 points s'allume peu à peu (animation d'opacité, pas de tracé animé).
 * L'appui est annulé au relâchement, à l'annulation du pointeur ou s'il sort de la zone.
 */
export const PARENT_HOLD_MS = 3000;
const RING_DELAY_MS = 600;
const DOTS = 12;

export class ParentCorner {
  readonly el: HTMLDivElement;
  private readonly ring: HTMLDivElement;
  private readonly listeners = new Set<() => void>();
  private holdTimer: ReturnType<typeof setTimeout> | null = null;
  private ringTimer: ReturnType<typeof setTimeout> | null = null;
  private pointerId: number | null = null;

  constructor(private readonly holdMs = PARENT_HOLD_MS) {
    this.el = htmlEl('div', 'hv-parent');
    this.el.setAttribute('aria-hidden', 'true');
    this.ring = htmlEl('div', 'hv-parent-ring', this.el);
    const fillMs = Math.max(200, holdMs - RING_DELAY_MS);
    for (let k = 0; k < DOTS; k++) {
      const dot = htmlEl('i', '', this.ring);
      const pos = `rotate(${k * (360 / DOTS)}deg) translateY(-26px)`;
      dot.style.setProperty('--hv-dot', pos);
      dot.style.transform = pos;
      dot.style.animationDelay = `${Math.round((k * fillMs) / DOTS)}ms`;
    }
    this.el.addEventListener('pointerdown', this.onDown);
    this.el.addEventListener('pointerup', this.cancel);
    this.el.addEventListener('pointercancel', this.cancel);
    this.el.addEventListener('pointerleave', this.cancel);
    // Au doigt, le pointeur est capturé implicitement : on vérifie nous-mêmes qu'il reste dans la zone.
    this.el.addEventListener('pointermove', this.onMove);
    this.el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private readonly onMove = (e: PointerEvent): void => {
    if (this.pointerId === null || e.pointerId !== this.pointerId) return;
    const r = this.el.getBoundingClientRect();
    const tol = 12;
    if (e.clientX < r.left - tol || e.clientX > r.right + tol || e.clientY < r.top - tol || e.clientY > r.bottom + tol) {
      this.reset();
    }
  };

  onLongPress(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private readonly onDown = (e: PointerEvent): void => {
    if (this.pointerId !== null) return;
    this.pointerId = e.pointerId;
    this.ringTimer = setTimeout(() => this.el.classList.add('hv-holding'), RING_DELAY_MS);
    this.holdTimer = setTimeout(() => {
      this.reset();
      for (const cb of [...this.listeners]) {
        try {
          cb();
        } catch (err) {
          console.error('[accès parent]', err);
        }
      }
    }, this.holdMs);
  };

  private readonly cancel = (): void => {
    this.reset();
  };

  private reset(): void {
    if (this.holdTimer) clearTimeout(this.holdTimer);
    if (this.ringTimer) clearTimeout(this.ringTimer);
    this.holdTimer = null;
    this.ringTimer = null;
    this.pointerId = null;
    this.el.classList.remove('hv-holding');
  }

  dispose(): void {
    this.reset();
    this.listeners.clear();
    this.el.remove();
  }
}
