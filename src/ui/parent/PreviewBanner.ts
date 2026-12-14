/**
 * Bandeau « APERÇU — mer. 12:00 — Revenir » pendant « Tester une heure ».
 * L'heure affichée avance comme l'horloge simulée (×1 ou ×60).
 * Retour automatique à l'heure réelle après 2 minutes (temps réel).
 */
import './parent.css';
import { button, h, icon, ICONS } from './dom';
import { previewLabel } from './format';

export interface PreviewBannerOptions {
  /** Heure simulée au départ. */
  date: Date;
  /** 1 = temps réel, 60 = une minute par seconde. */
  speed: number;
  /** Appelé une fois, quand l'aperçu se termine (« Revenir » ou délai écoulé). */
  onEnd(): void;
  /** Durée avant le retour automatique (défaut 2 min). */
  autoReturnMs?: number;
  /** Horloge réelle en ms (tests). */
  realNow?: () => number;
}

export const PREVIEW_AUTO_RETURN_MS = 120_000;

export function showPreviewBanner(host: HTMLElement, o: PreviewBannerOptions): { close(): void } {
  const realNow = o.realNow ?? (() => Date.now());
  const t0 = realNow();
  const limit = o.autoReturnMs ?? PREVIEW_AUTO_RETURN_MS;
  const speed = Math.max(1, o.speed);
  let ended = false;

  const time = h('span', { class: 'pp-banner-time' });
  const left = h('span', { class: 'pp-banner-left' });
  const back = button([icon(ICONS.retour), 'Revenir'], () => end(), 'pp-btn', { 'aria-label': 'Revenir à l’heure réelle' });
  const root = h('div', { class: 'pp-banner', attrs: { role: 'status' } }, [
    h('span', { class: 'pp-banner-tag', text: 'APERÇU' }),
    time,
    speed > 1 ? h('span', { class: 'pp-banner-speed', text: `×${speed}` }) : null,
    left,
    back,
  ]);

  const paint = (): void => {
    const elapsed = realNow() - t0;
    const sim = new Date(o.date.getTime() + elapsed * speed);
    time.textContent = previewLabel(sim);
    const rest = Math.max(0, Math.ceil((limit - elapsed) / 1000));
    left.textContent = `retour dans ${Math.floor(rest / 60)}:${String(rest % 60).padStart(2, '0')}`;
    if (elapsed >= limit) end();
  };
  const timer = window.setInterval(paint, 1000);
  host.append(root);
  paint();

  function end(): void {
    if (ended) return;
    ended = true;
    window.clearInterval(timer);
    root.remove();
    o.onEnd();
  }

  return { close: end };
}
