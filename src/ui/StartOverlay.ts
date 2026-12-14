import './hud.css';
import { htmlEl, setText } from './dom';
import { bunnyHeadSvg, handSvg, speakerOffSvg } from './icons';

/**
 * Écran « Touchez pour commencer » (non bloquant : la scène et l'horloge tournent dessous, sous un
 * voile léger). Le premier toucher appelle SYNCHRONEMENT, dans l'ordre, les fonctions fournies
 * (débloquer le son, Wake Lock, plein écran, stockage persistant…) puis l'écran disparaît.
 * Sans toucher au bout de 10 min, il se réduit au badge discret « touchez-moi ».
 *
 * Le même badge sert plus tard si la voix est bloquée (`showTouchMe()`) : un toucher n'importe où
 * rappelle les fonctions de reprise (`onRetouch`) puis le badge disparaît.
 */
export interface StartOverlayOptions {
  /** Appelées SYNCHRONEMENT, dans l'ordre, au premier toucher. Une erreur n'empêche pas les suivantes. */
  onStart: ReadonlyArray<() => unknown>;
  /** Appelées au toucher quand le badge « touchez-moi » est affiché (défaut : `onStart`). */
  onRetouch?: ReadonlyArray<() => unknown>;
  /** Nom du lapin (texte secondaire, pour les parents). */
  name?: string;
  /** Réduit l'écran en badge discret après ce délai sans toucher (défaut 10 min ; 0 = jamais). */
  shrinkAfterMs?: number;
}

function runAll(fns: ReadonlyArray<() => unknown>, label: string): void {
  for (const fn of fns) {
    try {
      const r = fn();
      // Une promesse rejetée (Wake Lock refusé…) ne doit pas remonter en erreur non gérée.
      if (r && typeof (r as Promise<unknown>).catch === 'function') (r as Promise<unknown>).catch(() => {});
    } catch (err) {
      console.error(`[${label}]`, err);
    }
  }
}

export class StartOverlay {
  readonly el: HTMLDivElement;
  readonly touchMe: HTMLDivElement;
  private readonly sub: HTMLDivElement;
  private startedFlag = false;
  private touchMeOn = false;
  private shrinkTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly startedListeners = new Set<() => void>();

  constructor(
    private readonly root: HTMLElement,
    private readonly opts: StartOverlayOptions,
  ) {
    this.el = htmlEl('div', 'hv-start hv-gone');
    this.el.setAttribute('role', 'button');
    this.el.setAttribute('aria-label', 'Touchez pour commencer');
    const btn = htmlEl('div', 'hv-start-btn', this.el);
    const head = htmlEl('div', 'hv-start-head', btn);
    head.innerHTML = bunnyHeadSvg();
    const hand = htmlEl('div', 'hv-start-hand', btn);
    hand.innerHTML = handSvg();
    const card = htmlEl('div', 'hv-start-card', this.el);
    const text = htmlEl('div', 'hv-start-text', card);
    text.textContent = 'Touchez pour commencer';
    this.sub = htmlEl('div', 'hv-start-sub', card);
    this.setName(opts.name ?? 'Lapinou');
    this.el.addEventListener('click', this.onStartTap);

    this.touchMe = htmlEl('div', 'hv-touchme');
    this.touchMe.hidden = true;
    this.touchMe.setAttribute('role', 'button');
    this.touchMe.setAttribute('aria-label', 'Touchez-moi pour réactiver le son');
    const icon = htmlEl('span', '', this.touchMe);
    icon.innerHTML = speakerOffSvg();
    htmlEl('span', '', this.touchMe).textContent = 'Touchez-moi';

    root.appendChild(this.el);
    root.appendChild(this.touchMe);
  }

  /** Le premier toucher a eu lieu (pour la PWA : plus de mise à jour automatique). */
  get started(): boolean {
    return this.startedFlag;
  }

  onStarted(cb: () => void): () => void {
    this.startedListeners.add(cb);
    return () => this.startedListeners.delete(cb);
  }

  setName(name: string): void {
    setText(this.sub, `pour entendre ${name} et garder l’écran allumé`);
  }

  /** Affiche l'écran de démarrage (au lancement). */
  show(): void {
    if (this.startedFlag) return;
    this.el.classList.remove('hv-gone');
    const ms = this.opts.shrinkAfterMs ?? 10 * 60_000;
    if (ms > 0) {
      if (this.shrinkTimer) clearTimeout(this.shrinkTimer);
      this.shrinkTimer = setTimeout(() => {
        // Personne n'a touché : on libère l'écran, il reste un badge discret.
        if (!this.startedFlag) {
          this.el.classList.add('hv-gone');
          this.showTouchMe();
        }
      }, ms);
    }
  }

  hide(): void {
    this.el.classList.add('hv-gone');
  }

  /** Badge discret « touchez-moi » (voix bloquée, rechargement silencieux…). */
  showTouchMe(): void {
    if (this.touchMeOn) return;
    this.touchMeOn = true;
    this.touchMe.hidden = false;
    // N'importe quel toucher compte : on écoute le document, en phase de capture.
    document.addEventListener('click', this.onAnyTap, true);
  }

  hideTouchMe(): void {
    if (!this.touchMeOn) return;
    this.touchMeOn = false;
    this.touchMe.hidden = true;
    document.removeEventListener('click', this.onAnyTap, true);
  }

  isTouchMeVisible(): boolean {
    return this.touchMeOn;
  }

  private readonly onStartTap = (e: Event): void => {
    e.stopPropagation();
    this.start();
  };

  private readonly onAnyTap = (): void => {
    if (!this.startedFlag) {
      this.start();
      return;
    }
    this.hideTouchMe();
    runAll(this.opts.onRetouch ?? this.opts.onStart, 'touchez-moi');
  };

  /** Démarre (toujours depuis un gestionnaire de toucher, pour que le son soit débloqué). */
  private start(): void {
    if (this.startedFlag) return;
    this.startedFlag = true;
    if (this.shrinkTimer) clearTimeout(this.shrinkTimer);
    // SYNCHRONE : tout part pendant le geste de l'utilisateur.
    runAll(this.opts.onStart, 'démarrage');
    this.hide();
    this.hideTouchMe();
    for (const cb of [...this.startedListeners]) {
      try {
        cb();
      } catch (err) {
        console.error('[démarrage]', err);
      }
    }
  }

  dispose(): void {
    if (this.shrinkTimer) clearTimeout(this.shrinkTimer);
    this.hideTouchMe();
    this.el.remove();
    this.touchMe.remove();
    this.startedListeners.clear();
    void this.root;
  }
}
