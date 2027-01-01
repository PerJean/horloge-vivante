import { htmlEl, setAttr, setStyle, setText } from './dom';
import { badgeBackground, type BadgeModel } from './hudModel';
import { pictoSvg } from './icons';

/**
 * Badge « Maintenant » (en haut au centre) : picto + mot de l'activité en cours,
 * bordure à sa couleur, fond mêlant 25 % de sa couleur au crème.
 * Au changement d'activité : petit rebond (scale 1 → 1,15 → 1 en 600 ms) et fondu du picto.
 */
export class NowBadge {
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
