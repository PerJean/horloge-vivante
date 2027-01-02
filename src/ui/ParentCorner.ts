import { AppuiLong } from './AppuiLong';
import { htmlEl } from './dom';

/** Zone invisible de 96 × 96 px en haut à droite : un appui long de 3 s ouvre l'accès parent. */
export const PARENT_HOLD_MS = 3000;
const RING_DELAY_MS = 600;

export class ParentCorner {
  readonly el: HTMLDivElement;
  private readonly appui: AppuiLong;

  constructor(holdMs = PARENT_HOLD_MS) {
    this.el = htmlEl('div', 'hv-parent');
    this.el.setAttribute('aria-hidden', 'true');
    this.appui = new AppuiLong(this.el, htmlEl('div', 'hv-parent-ring', this.el), { holdMs, ringDelayMs: RING_DELAY_MS });
  }

  onLongPress(cb: () => void): () => void {
    return this.appui.on(cb);
  }

  dispose(): void {
    this.appui.dispose();
    this.el.remove();
  }
}
