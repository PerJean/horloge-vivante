import { dialArcs, handAngles } from '../core/dial';
import type { Planning } from '../core/schedule/types';
import { formatHHMM } from '../core/time/civil';
import { htmlEl, setAttr, setText, svgEl } from './dom';
import { digitalSpot, nightColor, polar, ringPictos, sectorPath } from './hudModel';
import { pictoInner } from './icons';

/**
 * Horloge à aiguilles (SVG, viewBox 0 0 200 200, centre 100,100) :
 * lunette, anneau des activités sur [maintenant − 1 h, + 11 h] (passé atténué), pictos sur les
 * secteurs d'au moins 30 min, chiffres 1–12, aiguilles (minutes à bout « carotte »), cache « pompon ».
 *
 * Mises à jour : anneau une fois par minute, aiguilles toutes les 10 s (sans transition CSS,
 * pour éviter le tour complet à minuit), rien d'autre.
 */
export interface ClockOptions {
  night: boolean;
  showDigital: boolean;
  showMinuteNumbers: boolean;
}

const CARROT = '#FF8A3D';
const CARROT_LEAF = '#7DBA62';
const NIGHT_SLEEP = '#46549E';

/** Cache central en forme de pompon (cercle festonné). */
function pomponPath(r: number, bumps: number): string {
  let d = '';
  for (let k = 0; k <= bumps; k++) {
    const a = (k / bumps) * 360;
    const p = polar(a, r);
    if (k === 0) d += `M${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
    else {
      const c = polar(a - 180 / bumps, r + 1.6);
      d += ` Q${c.x.toFixed(2)} ${c.y.toFixed(2)} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
    }
  }
  return `${d} Z`;
}

export class ClockFace {
  readonly el: HTMLDivElement;
  private readonly ring: SVGGElement;
  private readonly ringIcons: SVGGElement;
  private readonly minuteNumbers: SVGGElement;
  private readonly nowMark: SVGGElement;
  private readonly hourHand: SVGGElement;
  private readonly minuteHand: SVGGElement;
  private readonly digital: SVGTextElement;
  private ringKey = '';
  private handsKey = -1;
  private digitalKey = '';
  private lastPlanning: Planning | null = null;

  constructor() {
    this.el = htmlEl('div', 'hv-clock hv-touch');
    this.el.setAttribute('role', 'button');
    this.el.setAttribute('aria-label', 'Quelle heure est-il ?');
    const svg = svgEl('svg', { viewBox: '0 0 200 200', 'aria-hidden': 'true', focusable: 'false' }, this.el);

    // Lunette.
    svgEl('circle', { cx: 100, cy: 100, r: 97.5, class: 'hv-c-bezel', 'stroke-width': 4 }, svg);
    // Anneau des activités (reconstruit chaque minute).
    this.ring = svgEl('g', { class: 'hv-c-ring' }, svg);
    // Fond du cadran.
    svgEl('circle', { cx: 100, cy: 100, r: 74, class: 'hv-c-face' }, svg);

    // 12 traits horaires et 48 points de minutes.
    const ticks = svgEl('g', { class: 'hv-c-ticks', 'stroke-width': 2.5, 'stroke-linecap': 'round' }, svg);
    const dots = svgEl('g', { class: 'hv-c-dots' }, svg);
    for (let m = 0; m < 60; m++) {
      const a = m * 6;
      if (m % 5 === 0) {
        const p0 = polar(a, 66);
        const p1 = polar(a, 71);
        svgEl('line', { x1: p0.x.toFixed(2), y1: p0.y.toFixed(2), x2: p1.x.toFixed(2), y2: p1.y.toFixed(2) }, ticks);
      } else {
        const p = polar(a, 69.5);
        svgEl('circle', { cx: p.x.toFixed(2), cy: p.y.toFixed(2), r: 0.95 }, dots);
      }
    }

    // Chiffres 1 à 12 (12, 3, 6 et 9 un peu plus gros).
    const nums = svgEl('g', { class: 'hv-c-num', 'text-anchor': 'middle', 'dominant-baseline': 'central' }, svg);
    for (let h = 1; h <= 12; h++) {
      const p = polar(h * 30, 55);
      const big = h % 3 === 0;
      const t = svgEl('text', { x: p.x.toFixed(2), y: (p.y + 0.6).toFixed(2), 'font-size': big ? 18 : 15 }, nums);
      t.textContent = String(h);
    }

    // Minutes « pour apprendre » (option), posées sur l'anneau.
    this.minuteNumbers = svgEl('g', { class: 'hv-c-minnum', 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': 6.5 }, svg);
    for (let m = 5; m < 60; m += 5) {
      const p = polar(m * 6, 89);
      const t = svgEl('text', { x: p.x.toFixed(2), y: (p.y + 0.3).toFixed(2) }, this.minuteNumbers);
      t.textContent = String(m);
    }

    // Repère « maintenant » sur l'anneau, puis les pictos (au-dessus du repère).
    this.nowMark = svgEl('g', { class: 'hv-c-now' }, svg);
    svgEl('line', { x1: 100, y1: 26, x2: 100, y2: 2.5, class: 'hv-c-now-halo', 'stroke-width': 6.5, 'stroke-linecap': 'round' }, this.nowMark);
    svgEl('line', { x1: 100, y1: 26, x2: 100, y2: 2.5, 'stroke-width': 3, 'stroke-linecap': 'round' }, this.nowMark);
    this.ringIcons = svgEl('g', { class: 'hv-c-ricons' }, svg);

    // Aiguille des heures.
    this.hourHand = svgEl('g', {}, svg);
    svgEl('line', { x1: 100, y1: 108, x2: 100, y2: 61, class: 'hv-c-hand', 'stroke-width': 7.5, 'stroke-linecap': 'round' }, this.hourHand);

    // Aiguille des minutes, au bout en forme de carotte (feuillage vers le centre).
    this.minuteHand = svgEl('g', {}, svg);
    svgEl('line', { x1: 100, y1: 112, x2: 100, y2: 52, class: 'hv-c-hand', 'stroke-width': 4.5, 'stroke-linecap': 'round' }, this.minuteHand);
    svgEl('path', { d: 'M100 53 L96.4 58.6 M100 53 L100 59.5 M100 53 L103.6 58.6', fill: 'none', stroke: CARROT_LEAF, 'stroke-width': 2.4, 'stroke-linecap': 'round' }, this.minuteHand);
    svgEl('path', {
      d: 'M100 35.5 C98.7 40.5 97 46.5 95.8 51.8 Q100 55.6 104.2 51.8 C103 46.5 101.3 40.5 100 35.5 Z',
      fill: CARROT,
      class: 'hv-c-carrot',
      'stroke-width': 1.4,
      'stroke-linejoin': 'round',
    }, this.minuteHand);
    svgEl('path', { d: 'M97.6 46.5 L100.2 46 M98.6 41.5 L100.6 41.2', fill: 'none', stroke: '#C75F1E', 'stroke-width': 1.1, 'stroke-linecap': 'round' }, this.minuteHand);

    // Heure numérique (option) PAR-DESSUS les aiguilles, avec un liseré de la couleur du cadran :
    // vers la demie, l'aiguille des minutes passe dessous au lieu de la masquer.
    this.digital = svgEl('text', { x: 100, y: 134, class: 'hv-c-digital', 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': 12.5 }, svg);

    // Cache central « pompon ».
    svgEl('path', { d: pomponPath(6.2, 9), class: 'hv-c-pompon', 'stroke-width': 1.8, 'stroke-linejoin': 'round' }, svg);
  }

  update(now: Date, planning: Planning, opts: ClockOptions): void {
    // Anneau : une fois par minute (ou si le planning / le mode change).
    const minute = Math.floor(now.getTime() / 60_000);
    const key = `${minute}|${opts.night ? 1 : 0}|${opts.showMinuteNumbers ? 1 : 0}`;
    if (key !== this.ringKey || planning !== this.lastPlanning) {
      this.ringKey = key;
      this.lastPlanning = planning;
      this.buildRing(now, planning, opts);
    }

    // Aiguilles : toutes les 10 s.
    const step = Math.floor(now.getTime() / 10_000);
    if (step !== this.handsKey) {
      this.handsKey = step;
      const t = new Date(step * 10_000);
      const { hour, minute: min } = handAngles(t);
      setAttr(this.hourHand, 'transform', `rotate(${hour.toFixed(2)} 100 100)`);
      setAttr(this.nowMark, 'transform', `rotate(${hour.toFixed(2)} 100 100)`);
      setAttr(this.minuteHand, 'transform', `rotate(${min.toFixed(2)} 100 100)`);
      // L'heure numérique se pousse là où les aiguilles ne passent pas.
      const spot = digitalSpot(hour, min);
      setAttr(this.digital, 'x', String(spot.x));
      setAttr(this.digital, 'y', String(spot.y));
    }

    // Heure numérique.
    const dig = opts.showDigital ? formatHHMM(now) : '';
    if (dig !== this.digitalKey) {
      this.digitalKey = dig;
      setText(this.digital, dig);
    }
  }

  private buildRing(now: Date, planning: Planning, opts: ClockOptions): void {
    const arcs = dialArcs(planning, now);
    let paths = '';
    let currentDone = false;
    for (const a of arcs) {
      // La nuit, le secteur « dodo » reste visible sur la lunette sombre (indigo plus clair).
      const color = opts.night ? (a.activity === 'dormir' ? NIGHT_SLEEP : nightColor(a.color)) : a.color;
      const op = a.past ? (opts.night ? 0.3 : 0.35) : 1;
      // Le premier secteur à venir est l'activité en cours : il déborde un peu sur la lunette.
      const current = !a.past && !currentDone;
      if (current) currentDone = true;
      const cls = current ? 'hv-c-sector hv-c-current' : 'hv-c-sector';
      paths += `<path d="${sectorPath(a.a0, a.a1, 74, current ? 99 : 96)}" fill="${color}" fill-opacity="${op}" class="${cls}"/>`;
    }
    this.ring.innerHTML = paths;

    let icons = '';
    if (!opts.showMinuteNumbers) {
      for (const p of ringPictos(arcs)) {
        icons +=
          `<circle cx="${p.x.toFixed(2)}" cy="${p.y.toFixed(2)}" r="10.2" class="hv-c-rdisk"/>` +
          `<svg x="${(p.x - 8).toFixed(2)}" y="${(p.y - 8).toFixed(2)}" width="16" height="16" viewBox="0 0 64 64">${pictoInner(p.id)}</svg>`;
      }
    }
    this.ringIcons.innerHTML = icons;
    setAttr(this.minuteNumbers, 'display', opts.showMinuteNumbers ? 'inline' : 'none');
  }
}
