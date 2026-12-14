import { htmlEl, setStyle } from './dom';

/**
 * Voile sombre de nuit (au-dessus de la 3D et du HUD, sous l'écran de démarrage), sans
 * interception des touchers. Son opacité suit config.display.nightDim (0 à 0,8).
 * Quand le HUD est « rallumé » par un toucher, le voile s'efface le temps du réveil.
 */
export class NightDim {
  readonly el: HTMLDivElement;
  private value = -1;

  constructor(parent: HTMLElement) {
    this.el = htmlEl('div', 'hv-night-dim', parent);
    this.el.setAttribute('aria-hidden', 'true');
  }

  /** Opacité cible du voile (0 = invisible). Une seule écriture du DOM quand la valeur change. */
  set(opacity: number): void {
    const v = Math.round(Math.min(0.8, Math.max(0, opacity)) * 100) / 100;
    if (v === this.value) return;
    this.value = v;
    setStyle(this.el, 'opacity', String(v));
  }

  get(): number {
    return Math.max(0, this.value);
  }

  dispose(): void {
    this.el.remove();
  }
}
