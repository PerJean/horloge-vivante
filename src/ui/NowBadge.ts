import { AppuiLong } from './AppuiLong';
import { SUITE_HOLD_MS, SUITE_RING_DELAY_MS } from './NextBubble';
import { htmlEl, setAttr, setStyle, setText } from './dom';
import { badgeBackground, type BadgeModel } from './hudModel';
import { pictoSvg } from './icons';

/**
 * Badge « Maintenant » (en haut au centre) : picto + mot de l'activité en cours,
 * bordure à sa couleur, fond mêlant 25 % de sa couleur au crème.
 * Au changement d'activité : petit rebond (scale 1 → 1,15 → 1 en 600 ms) et fondu du picto.
 * Après un passage à la suite : une petite flèche de retour, et un appui long de 2 s pour revenir.
 */
export class NowBadge {
  readonly appui: AppuiLong;
  private annulable = false;
  readonly wrap: HTMLDivElement;
  readonly el: HTMLDivElement;
  private readonly picto: HTMLSpanElement;
  private readonly word: HTMLSpanElement;
  private key = '';

  constructor() {
    this.wrap = htmlEl('div', 'hv-badge-wrap');
    this.el = htmlEl('div', 'hv-badge hv-touch', this.wrap);
    this.el.setAttribute('role', 'button');
    this.picto = htmlEl('span', 'hv-badge-picto', this.el);
    this.word = htmlEl('span', 'hv-badge-word', this.el);
    const retour = htmlEl('span', 'hv-badge-retour', this.el);
    retour.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5 L4 10 L9 15 M4.5 10 H14 a5 5 0 0 1 0 10 H10" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    this.appui = new AppuiLong(this.el, htmlEl('span', 'hv-badge-anneau', this.el), {
      holdMs: SUITE_HOLD_MS,
      ringDelayMs: SUITE_RING_DELAY_MS,
      enabled: () => this.annulable,
    });
  }

  update(m: BadgeModel, night: boolean): void {
    const key = `${m.id}|${m.mot}|${night ? 1 : 0}`;
    if (key === this.key) return;
    const changed = this.key !== '' && this.key.split('|')[0] !== m.id;
    this.key = key;
    this.picto.innerHTML = pictoSvg(m.id);
    setText(this.word, m.mot);
    setAttr(this.el, 'aria-label', `Maintenant : ${m.mot}`);
    setStyle(this.el, 'border-color', m.color);
    setStyle(this.el, 'background', badgeBackground(m.color, night));
    if (changed) this.bounce();
  }

  setAnnulable(on: boolean): void {
    if (on === this.annulable) return;
    this.annulable = on;
    this.el.classList.toggle('hv-avance', on);
  }

  /** Petit rebond (Web Animations : transform et opacity seulement). */
  bounce(): void {
    if (typeof this.el.animate !== 'function') return;
    this.el.animate(
      [{ transform: 'scale(1)' }, { transform: 'scale(1.15)', offset: 0.4 }, { transform: 'scale(1)' }],
      { duration: 600, easing: 'cubic-bezier(.3,1.4,.5,1)' },
    );
    this.picto.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: 'ease-out' });
  }
}
