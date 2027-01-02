import '@fontsource/fredoka/latin-500.css';
import '@fontsource/fredoka/latin-600.css';
import './hud.css';

import { peutAvancer } from '../core/schedule/avance';
import type { Config, Resolved } from '../core/schedule/types';
import type { SkyState } from '../core/sky';
import { ClockFace } from './ClockFace';
import { htmlEl } from './dom';
import {
  badgeModel,
  bubbleModel,
  burnInOffset,
  computeFreeRect,
  isNightMode,
  nightDimOpacity,
  SHOT_ASPECT,
  type Rect,
} from './hudModel';
import { NextBubble } from './NextBubble';
import { NightDim } from './NightDim';
import { NowBadge } from './NowBadge';
import { ParentCorner, PARENT_HOLD_MS } from './ParentCorner';

export type HudTouchTarget = 'clock' | 'bubble' | 'badge';

export interface HudState {
  now: Date;
  resolved: Resolved;
  sky: SkyState;
  config: Config;
  /** Une activité a été avancée, on peut revenir à celle qui était prévue. */
  annulable?: boolean;
}

export interface HudLayout {
  /** Taille de la fenêtre (px CSS). */
  view: { w: number; h: number };
  clock: Rect;
  bubble: Rect;
  /** Rectangle vide (w = h = 0) si le badge est masqué (petits écrans). */
  badge: Rect;
  /** Zone non couverte par les widgets, pour cadrer la 3D. */
  freeRect: Rect;
  /** Point de cadrage conseillé pour le lapin (centre de freeRect). */
  focus: { x: number; y: number };
}

export interface HudDeps {
  /** Durée de l'appui long d'accès parent (défaut 3000 ms). */
  parentHoldMs?: number;
  /** Rapport largeur / hauteur visé pour la zone libre (défaut 1,35, celui des plans de caméra). */
  shotAspect?: number;
  /** Durée pendant laquelle un toucher rallume le HUD la nuit (défaut 10 s). */
  wakeMs?: number;
  /** Délai maximal d'attente de la police avant d'afficher le HUD (défaut 2500 ms). */
  fontTimeoutMs?: number;
}

/**
 * Interface enfants : horloge (bas gauche), bulle « Ensuite » (bas droite), badge « Maintenant »
 * (haut centre), voile de nuit, zone d'accès parent invisible (haut droite).
 *
 * `update()` est appelée une fois par seconde ; elle ne touche au DOM que lorsqu'une valeur affichée
 * change (aiguilles toutes les 10 s, anneau et textes une fois par minute). Aucune boucle
 * requestAnimationFrame. Les animations ne touchent qu'à transform et opacity.
 */
export class Hud {
  /** Résolue quand la police est chargée et le HUD affiché. */
  readonly ready: Promise<void>;
  readonly el: HTMLDivElement;
  private readonly clock = new ClockFace();
  private readonly bubble = new NextBubble(() => this.last !== null && peutAvancer(this.last.resolved));
  private readonly badge = new NowBadge();
  private readonly parent: ParentCorner;
  private readonly dim: NightDim;
  private readonly touchListeners: Record<HudTouchTarget, Set<() => void>> = {
    clock: new Set(),
    bubble: new Set(),
    badge: new Set(),
  };
  private readonly layoutListeners = new Set<(l: HudLayout) => void>();
  private readonly aspect: number;
  private readonly wakeMs: number;
  private night: boolean | null = null;
  private awake = false;
  private awakeTimer: ReturnType<typeof setTimeout> | null = null;
  private layoutTimer: ReturnType<typeof setTimeout> | null = null;
  private layout: HudLayout | null = null;
  private burnKey = -1;
  private contentKey = '';
  private last: HudState | null = null;
  private disposed = false;

  constructor(
    private readonly root: HTMLElement,
    deps: HudDeps = {},
  ) {
    this.aspect = deps.shotAspect ?? SHOT_ASPECT;
    this.wakeMs = deps.wakeMs ?? 10_000;
    this.el = htmlEl('div', 'hv-hud');
    this.el.appendChild(this.badge.wrap);
    this.el.appendChild(this.clock.el);
    this.el.appendChild(this.bubble.el);
    this.parent = new ParentCorner(deps.parentHoldMs ?? PARENT_HOLD_MS);
    this.el.appendChild(this.parent.el);
    root.appendChild(this.el);
    this.dim = new NightDim(root);

    this.bindTouch(this.clock.el, 'clock');
    this.bindTouch(this.bubble.el, 'bubble');
    this.bindTouch(this.badge.el, 'badge');

    window.addEventListener('pointerdown', this.onAnyPointer, { capture: true, passive: true });
    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onResize);

    this.ready = this.waitFonts(deps.fontTimeoutMs ?? 2500).then(() => {
      if (this.disposed) return;
      this.el.classList.add('hv-ready');
      this.measure();
    });
  }

  // ───────────────────────────── mise à jour ─────────────────────────────

  update(state: HudState): void {
    if (this.disposed) return;
    this.last = state;
    const { now, resolved, sky, config } = state;
    const night = isNightMode(resolved);
    if (night !== this.night) {
      this.night = night;
      this.el.classList.toggle('hv-night', night);
      if (!night) this.setAwake(false);
    }

    this.clock.update(now, config.planning, {
      night,
      showDigital: config.display.showDigital,
      showMinuteNumbers: config.display.showMinuteNumbers,
    });
    const bm = bubbleModel(resolved, now);
    this.bubble.update(bm, now);
    const nb = badgeModel(resolved);
    this.badge.update(nb, night);
    this.badge.setAnnulable(Boolean(state.annulable));
    this.dim.set(nightDimOpacity(night, this.awake, config.display.nightDim, sky.night));

    // Anti-marquage : ±4 px toutes les 5 min (transition CSS de 2 s).
    const burn = Math.floor(now.getTime() / 300_000);
    if (burn !== this.burnKey) {
      this.burnKey = burn;
      const o = burnInOffset(now);
      this.el.style.transform = `translate(${o.x}px, ${o.y}px)`;
    }

    // Le contenu de la bulle peut changer sa hauteur : on remesure la mise en page.
    const key = `${bm.id}|${nb.id}|${night ? 1 : 0}`;
    if (key !== this.contentKey) {
      this.contentKey = key;
      this.scheduleMeasure(50);
    }
  }

  // ───────────────────────────── mise en page ─────────────────────────────

  /** Zone de l'écran non couverte par les widgets (px CSS), pour la caméra 3D. */
  getFreeRect(): Rect {
    return { ...(this.layout ?? this.measure()).freeRect };
  }

  /** Rectangles des widgets, zone libre et point de cadrage conseillé. */
  getLayout(): HudLayout {
    return this.layout ?? this.measure();
  }

  /** Appelé à chaque changement de mise en page (redimensionnement, rotation, police chargée). */
  onLayout(cb: (l: HudLayout) => void): () => void {
    this.layoutListeners.add(cb);
    return () => this.layoutListeners.delete(cb);
  }

  private readonly onResize = (): void => this.scheduleMeasure(150);

  private scheduleMeasure(ms: number): void {
    if (this.layoutTimer) clearTimeout(this.layoutTimer);
    this.layoutTimer = setTimeout(() => {
      this.layoutTimer = null;
      if (!this.disposed) this.measure();
    }, ms);
  }

  private measure(): HudLayout {
    const view = { w: window.innerWidth, h: window.innerHeight };
    // Les rectangles mesurés incluent le décalage anti-marquage (±4 px) : on le retire.
    const o = this.burnKey >= 0 && this.last ? burnInOffset(this.last.now) : { x: 0, y: 0 };
    const rect = (el: Element): Rect => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return { x: 0, y: 0, w: 0, h: 0 };
      return { x: r.left - o.x, y: r.top - o.y, w: r.width, h: r.height };
    };
    const clock = rect(this.clock.el);
    const bubble = rect(this.bubble.el);
    const badge = rect(this.badge.el);
    const freeRect = computeFreeRect(view, { clock, bubble, badge }, { aspect: this.aspect });
    const layout: HudLayout = {
      view,
      clock,
      bubble,
      badge,
      freeRect,
      focus: { x: Math.round(freeRect.x + freeRect.w / 2), y: Math.round(freeRect.y + freeRect.h / 2) },
    };
    const changed = JSON.stringify(layout) !== JSON.stringify(this.layout);
    this.layout = layout;
    if (changed) {
      for (const cb of [...this.layoutListeners]) {
        try {
          cb(layout);
        } catch (err) {
          console.error('[hud:layout]', err);
        }
      }
    }
    return layout;
  }

  // ───────────────────────────── touchers ─────────────────────────────

  /** Toucher de l'horloge, de la bulle ou du badge (la voix décide quoi dire). */
  onTouch(target: HudTouchTarget, cb: () => void): () => void {
    const set = this.touchListeners[target];
    set.add(cb);
    return () => set.delete(cb);
  }

  /** Appui long de 3 s dans le coin haut droit (accès parent). */
  onParentLongPress(cb: () => void): () => void {
    return this.parent.onLongPress(cb);
  }

  /** Appui long de 2 s sur la bulle : passer à l'activité suivante. */
  onSuivant(cb: () => void): () => void {
    return this.bubble.appui.on(cb);
  }

  /** Appui long de 2 s sur le badge, après un passage à la suite : revenir à l'activité prévue. */
  onRevenir(cb: () => void): () => void {
    return this.badge.appui.on(cb);
  }

  private bindTouch(el: HTMLElement, target: HudTouchTarget): void {
    el.addEventListener('click', () => {
      if (typeof el.animate === 'function') {
        el.animate([{ transform: 'scale(1)' }, { transform: 'scale(0.95)', offset: 0.35 }, { transform: 'scale(1)' }], {
          duration: 260,
          easing: 'ease-out',
        });
      }
      for (const cb of [...this.touchListeners[target]]) {
        try {
          cb();
        } catch (err) {
          console.error(`[hud:${target}]`, err);
        }
      }
    });
  }

  /** La nuit, n'importe quel toucher rallume le HUD pendant 10 s. */
  private readonly onAnyPointer = (): void => {
    if (this.night) this.wake();
  };

  /** Rallume le HUD (la nuit) pendant `ms`. */
  wake(ms = this.wakeMs): void {
    this.setAwake(true);
    if (this.awakeTimer) clearTimeout(this.awakeTimer);
    this.awakeTimer = setTimeout(() => this.setAwake(false), ms);
  }

  private setAwake(on: boolean): void {
    if (!on && this.awakeTimer) {
      clearTimeout(this.awakeTimer);
      this.awakeTimer = null;
    }
    if (on === this.awake) return;
    this.awake = on;
    this.el.classList.toggle('hv-awake', on);
    if (this.last) {
      const { sky, config } = this.last;
      this.dim.set(nightDimOpacity(Boolean(this.night), on, config.display.nightDim, sky.night));
    }
  }

  /** Mode nuit actif (de « dormir » au réveil) ? */
  isNight(): boolean {
    return Boolean(this.night);
  }

  isAwake(): boolean {
    return this.awake;
  }

  /** Masque le HUD (par exemple sous l'écran parent). */
  setHidden(hidden: boolean): void {
    this.el.classList.toggle('hv-hidden', hidden);
  }

  // ───────────────────────────── divers ─────────────────────────────

  private async waitFonts(timeoutMs: number): Promise<void> {
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    if (!fonts?.load) return;
    const timeout = new Promise<void>((res) => setTimeout(res, timeoutMs));
    try {
      await Promise.race([Promise.all([fonts.load('600 16px Fredoka'), fonts.load('500 16px Fredoka')]).then(() => undefined), timeout]);
    } catch {
      /* police indisponible : on affiche quand même, avec la police de repli */
    }
  }

  dispose(): void {
    this.disposed = true;
    window.removeEventListener('pointerdown', this.onAnyPointer, { capture: true });
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onResize);
    if (this.awakeTimer) clearTimeout(this.awakeTimer);
    if (this.layoutTimer) clearTimeout(this.layoutTimer);
    this.parent.dispose();
    this.bubble.appui.dispose();
    this.badge.appui.dispose();
    this.dim.dispose();
    this.el.remove();
    this.layoutListeners.clear();
    for (const s of Object.values(this.touchListeners)) s.clear();
    void this.root;
  }
}
