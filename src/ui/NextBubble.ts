import { AppuiLong } from './AppuiLong';
import { htmlEl, setAttr, setStyle, setText } from './dom';
import { pictoTile, type BubbleModel } from './hudModel';
import { bunnyHeadSvg, pictoSvg } from './icons';

/**
 * Bulle « Ensuite » (bulle de pensée du lapin) : picto + mot de l'activité suivante,
 * « dans 20 min » en petit (pour les parents), jauge à la couleur de l'activité suivante
 * avec une petite tête de lapin qui avance. Pulsation douce pendant les 5 dernières minutes.
 * Appui long de 2 s : passer tout de suite à cette activité.
 * La nuit : le réveil, et la jauge mesure la nuit (veilleuse « pas encore l'heure »).
 *
 * Mises à jour : picto et mot au changement, texte du délai une fois par minute, jauge toutes les 10 s.
 */
/** Appui long sur la bulle (passer à la suite) et sur le badge (revenir). */
export const SUITE_HOLD_MS = 2000;
export const SUITE_RING_DELAY_MS = 350;

export class NextBubble {
  readonly appui: AppuiLong;
  readonly el: HTMLDivElement;
  private readonly picto: HTMLDivElement;
  private readonly word: HTMLDivElement;
  private readonly delay: HTMLDivElement;
  private readonly fill: HTMLDivElement;
  private readonly runner: HTMLDivElement;
  private readonly head: HTMLDivElement;
  private idKey = '';
  private gaugeKey = -1;
  private pulseOn = false;
  private sleepyHead: boolean | null = null;

  constructor(peutAvancer: () => boolean) {
    this.el = htmlEl('div', 'hv-bubble hv-surface hv-touch');
    this.el.setAttribute('role', 'button');
    const dots = htmlEl('div', 'hv-b-dots', this.el);
    htmlEl('i', '', dots);
    htmlEl('i', '', dots);

    const top = htmlEl('div', 'hv-b-top', this.el);
    this.picto = htmlEl('div', 'hv-b-picto', top);
    const text = htmlEl('div', 'hv-b-text', top);
    this.word = htmlEl('div', 'hv-b-word', text);
    this.delay = htmlEl('div', 'hv-b-delay', text);

    this.appui = new AppuiLong(this.el, htmlEl('div', 'hv-b-anneau', top), {
      holdMs: SUITE_HOLD_MS,
      ringDelayMs: SUITE_RING_DELAY_MS,
      enabled: peutAvancer,
    });

    const gauge = htmlEl('div', 'hv-gauge', this.el);
    const track = htmlEl('div', 'hv-g-track', gauge);
    this.fill = htmlEl('div', 'hv-g-fill', track);
    this.runner = htmlEl('div', 'hv-g-runner', gauge);
    this.head = htmlEl('div', 'hv-g-head', this.runner);
  }

  update(m: BubbleModel, now: Date): void {
    const key = `${m.id}|${m.mot}|${m.night ? 1 : 0}`;
    if (key !== this.idKey) {
      this.idKey = key;
      this.picto.innerHTML = pictoSvg(m.id);
      setText(this.word, m.mot);
      // Longueur du plus long mot : la CSS réduit la taille des mots longs pour qu'ils tiennent.
      const len = Math.max(4, ...m.mot.split(/\s+/).map((w) => w.length));
      setStyle(this.word, '--hv-len', String(len));
      setStyle(this.fill, 'background', m.color);
      setStyle(this.picto, 'background', pictoTile(m.color, m.night));
      this.gaugeKey = -1; // la jauge repart de la nouvelle couleur tout de suite
    }
    setText(this.delay, m.delay);
    setAttr(this.el, 'aria-label', `Ensuite : ${m.mot}, ${m.delay}`);

    // Tête de lapin endormie la nuit (yeux fermés), éveillée le jour.
    if (this.sleepyHead !== m.night) {
      this.sleepyHead = m.night;
      this.head.innerHTML = bunnyHeadSvg({ sleepy: m.night });
    }

    // Jauge : toutes les 10 s seulement.
    const step = Math.floor(now.getTime() / 10_000);
    if (step !== this.gaugeKey) {
      this.gaugeKey = step;
      const p = Math.min(1, Math.max(0, m.progress));
      setStyle(this.fill, 'transform', `scaleX(${p.toFixed(4)})`);
      setStyle(this.runner, 'transform', `translateX(${(p * 100).toFixed(2)}%)`);
    }

    if (m.pulse !== this.pulseOn) {
      this.pulseOn = m.pulse;
      this.el.classList.toggle('hv-pulse', m.pulse);
    }
  }
}
