/**
 * Barrière enfants : « Combien font 7 × 8 ? » sur un pavé numérique à l'écran.
 * Deux essais, puis 30 s de pause (la pause survit à une fermeture / réouverture).
 * Fermeture automatique (annulation) après 60 s sans toucher.
 */
import './parent.css';
import { button, h, icon, ICONS } from './dom';
import { bunnyArt } from './picto';
import {
  GATE_MAX_DIGITS,
  eraseDigit,
  isLocked,
  lockSecondsLeft,
  newGate,
  submitGate,
  typeDigit,
  unlockIfDue,
  type GateState,
} from './gateLogic';

export interface GateOptions {
  onSuccess(): void;
  onCancel(): void;
  /** Horloge en millisecondes (tests). */
  now?: () => number;
  rng?: () => number;
  /** Annulation automatique sans toucher (défaut 60 s). */
  idleMs?: number;
}

/** Fin de pause partagée entre deux ouvertures (un enfant ne contourne pas la pause en fermant). */
let sharedLockedUntil: number | null = null;

export function openGate(host: HTMLElement, opts: GateOptions): { close(): void } {
  const now = opts.now ?? (() => Date.now());
  const rng = opts.rng ?? Math.random;
  const idleMs = opts.idleMs ?? 60_000;
  let state: GateState = newGate(rng, sharedLockedUntil !== null && now() < sharedLockedUntil ? sharedLockedUntil : null);
  if (state.lockedUntil !== null) state = { ...state, triesLeft: 0 };
  let message = '';
  let messageKind: 'info' | 'bad' = 'info';
  let lastTouch = now();
  let closed = false;

  const question = h('p', { class: 'pp-gate-q', attrs: { id: 'pp-gate-q' } });
  const display = h('div', { class: 'pp-gate-display', attrs: { 'aria-live': 'polite', 'aria-labelledby': 'pp-gate-q' } });
  const msg = h('p', { class: 'pp-gate-msg', attrs: { 'aria-live': 'assertive' } });
  const keys: HTMLButtonElement[] = [];

  const pad = h('div', { class: 'pp-pad', attrs: { role: 'group', 'aria-label': 'Pavé numérique' } });
  for (const d of [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
    const b = button(String(d), () => press(d), 'pp-key', { 'aria-label': String(d) });
    keys.push(b);
    pad.append(b);
  }
  const erase = button(icon(ICONS.effacer), () => backspace(), 'pp-key pp-key-soft', { 'aria-label': 'Effacer' });
  const zero = button('0', () => press(0), 'pp-key', { 'aria-label': '0' });
  const ok = button('OK', () => submit(), 'pp-key pp-key-ok', { 'aria-label': 'Valider' });
  keys.push(erase, zero, ok);
  pad.append(erase, zero, ok);

  const cancel = button([icon(ICONS.fermer), h('span', { text: 'Annuler' })], () => finish(false), 'pp-btn pp-btn-ghost pp-gate-cancel');

  const card = h('div', { class: 'pp-gate-card', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Réservé aux parents' } }, [
    cancel,
    h('div', { class: 'pp-gate-head' }, [
      bunnyArt('pp-gate-bunny'),
      h('p', { class: 'pp-gate-kicker', text: 'Réservé aux parents' }),
      question,
      display,
      msg,
    ]),
    pad,
  ]);
  const root = h('div', { class: 'pp-gate parent-panel' }, [card]);

  function render(): void {
    const t = now();
    const locked = isLocked(state, t);
    if (locked) {
      // Pendant la pause, pas de question (une nouvelle sera tirée après) : un compte à rebours.
      const left = lockSecondsLeft(state, t);
      question.textContent = 'Petite pause…';
      display.replaceChildren(h('span', { class: 'pp-gate-count', text: `${left} s` }));
      msg.textContent = 'Trop d’essais. Une nouvelle question arrive après la pause.';
      msg.className = 'pp-gate-msg is-bad';
    } else {
      question.textContent = `Combien font ${state.a} × ${state.b} ?`;
      display.replaceChildren(
        ...Array.from({ length: GATE_MAX_DIGITS }, (_, i) => i).map((i) => h('span', { class: `pp-gate-digit${state.input[i] ? ' is-filled' : ''}`, text: state.input[i] ?? '' })),
      );
      msg.textContent = message;
      msg.className = `pp-gate-msg${messageKind === 'bad' ? ' is-bad' : ''}`;
    }
    for (const k of keys) k.disabled = locked;
    ok.disabled = locked || state.input.length === 0;
    root.classList.toggle('is-locked', locked);
  }

  function touch(): void {
    lastTouch = now();
  }

  function press(d: number): void {
    touch();
    state = typeDigit(state, d, now());
    render();
  }
  function backspace(): void {
    touch();
    state = eraseDigit(state);
    render();
  }
  function submit(): void {
    touch();
    const r = submitGate(state, now(), rng);
    state = r.state;
    if (r.result === 'ok') {
      sharedLockedUntil = null;
      finish(true);
      return;
    }
    if (r.result === 'faux') {
      message = `Ce n’est pas ça. Encore ${state.triesLeft} essai.`;
      messageKind = 'bad';
    } else if (r.result === 'pause') {
      sharedLockedUntil = state.lockedUntil;
    }
    render();
  }

  function onKey(e: KeyboardEvent): void {
    if (e.key >= '0' && e.key <= '9') press(Number(e.key));
    else if (e.key === 'Backspace') backspace();
    else if (e.key === 'Enter') submit();
    else if (e.key === 'Escape') finish(false);
    else return;
    e.preventDefault();
  }

  const timer = window.setInterval(() => {
    const t = now();
    if (t - lastTouch > idleMs) {
      finish(false);
      return;
    }
    const before = state;
    state = unlockIfDue(state, t, rng);
    if (state !== before) {
      message = 'Nouvelle question.';
      messageKind = 'info';
    }
    if (isLocked(state, t) || state !== before) render();
  }, 250);

  function finish(success: boolean): void {
    if (closed) return;
    closed = true;
    window.clearInterval(timer);
    window.removeEventListener('keydown', onKey);
    root.remove();
    if (success) opts.onSuccess();
    else opts.onCancel();
  }

  root.addEventListener('pointerdown', touch, { capture: true });
  root.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('keydown', onKey);
  host.append(root);
  render();

  return {
    close(): void {
      if (closed) return;
      closed = true;
      window.clearInterval(timer);
      window.removeEventListener('keydown', onKey);
      root.remove();
    },
  };
}
