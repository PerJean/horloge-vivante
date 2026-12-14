/**
 * Feuilles du panneau parent : une seule à la fois, par-dessus le panneau (pas de backdrop-filter).
 * Sélecteur d'heure (pas de 5 min, gros boutons), sélecteur d'activité (pictos), confirmation.
 */
import { activity, allActivities } from '../../core/activities/registry';
import type { ActivityId } from '../../core/activities/types';
import { minutesOf, parseHHMM } from '../../core/time/civil';
import { button, h, icon, ICONS } from './dom';
import { hhmm } from './editPlanning';
import { pictoBadge } from './picto';

type Child = Node | string | null | undefined | false;

export interface SheetOptions {
  /** Feuille étroite (confirmations). */
  small?: boolean;
  /** Boutons empilés en pleine largeur (le dernier, principal, en haut). */
  stack?: boolean;
  /** Appelée si la feuille est fermée sans action (fond, Échap, bouton Fermer). */
  onDismiss?: () => void;
}

/** Calque des feuilles, posé dans la racine du panneau. */
export class SheetLayer {
  private back: HTMLDivElement | null = null;
  private dismiss: (() => void) | null = null;

  constructor(private readonly root: HTMLElement) {}

  get isOpen(): boolean {
    return this.back !== null;
  }

  open(title: string, body: Child[], actions: Child[], opts: SheetOptions = {}): void {
    this.close();
    const closeBtn = button(icon(ICONS.fermer), () => this.cancel(), 'pp-icon-btn', { 'aria-label': 'Fermer' });
    const sheet = h(
      'div',
      { class: `pp-sheet${opts.small ? ' is-small' : ''}`, attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': title } },
      [
        h('div', { class: 'pp-sheet-head' }, [h('h3', { class: 'pp-sheet-title', text: title }), closeBtn]),
        ...body,
        actions.some(Boolean) ? h('div', { class: `pp-sheet-actions${opts.stack ? ' is-stack' : ''}` }, actions) : null,
      ],
    );
    const back = h('div', { class: 'pp-sheet-back' }, [sheet]);
    back.addEventListener('click', (e) => {
      if (e.target === back) this.cancel();
    });
    this.back = back;
    this.dismiss = opts.onDismiss ?? null;
    this.root.append(back);
  }

  /** Ferme sans action (fond, Échap). */
  cancel(): void {
    const d = this.dismiss;
    this.close();
    d?.();
  }

  /** Ferme après une action. */
  close(): void {
    this.back?.remove();
    this.back = null;
    this.dismiss = null;
  }
}

// ---------------------------------------------------------------------------
// Sélecteur d'heure

export interface TimePickerOptions {
  title: string;
  value: string;
  /** Message de conflit pour l'heure t (ou null si libre). */
  conflict?: (t: string) => string | null;
  okLabel?: string;
  onPick(t: string): void;
  onDismiss?: () => void;
}

/** Heures et minutes en gros boutons : pas de clavier, pas de molette minuscule. */
export function openTimePicker(layer: SheetLayer, o: TimePickerOptions): void {
  const p = parseHHMM(o.value) ?? { h: 8, m: 0 };
  let hh = p.h;
  let mm = Math.min(55, Math.round(p.m / 5) * 5);
  const big = h('div', { class: 'pp-time-big', attrs: { 'aria-live': 'polite' } });
  const warn = h('p', { class: 'pp-time-warn', attrs: { 'aria-live': 'polite' } });
  const ok = button([icon(ICONS.ok), o.okLabel ?? 'Valider'], () => {
    layer.close();
    o.onPick(hhmm(hh * 60 + mm));
  }, 'pp-btn pp-btn-primary pp-btn-big');

  const hours = h('div', { class: 'pp-time-grid', attrs: { role: 'group', 'aria-label': 'Heure' } });
  const mins = h('div', { class: 'pp-time-grid is-min', attrs: { role: 'group', 'aria-label': 'Minutes' } });
  const hourBtns: HTMLButtonElement[] = [];
  const minBtns: HTMLButtonElement[] = [];
  for (let i = 0; i < 24; i++) {
    const b = button(String(i).padStart(2, '0'), () => {
      hh = i;
      sync();
    }, `pp-tbtn${i < 7 || i >= 21 ? ' is-night' : ''}`, { 'aria-label': `${i} h` });
    hourBtns.push(b);
    hours.append(b);
  }
  for (let i = 0; i < 60; i += 5) {
    const b = button(`:${String(i).padStart(2, '0')}`, () => {
      mm = i;
      sync();
    }, 'pp-tbtn', { 'aria-label': `${i} minutes` });
    minBtns.push(b);
    mins.append(b);
  }

  function sync(): void {
    const t = hhmm(hh * 60 + mm);
    big.textContent = t;
    hourBtns.forEach((b, i) => b.classList.toggle('is-on', i === hh));
    minBtns.forEach((b, i) => b.classList.toggle('is-on', i * 5 === mm));
    const c = o.conflict?.(t) ?? null;
    warn.textContent = c ?? '';
    warn.classList.toggle('is-shown', Boolean(c));
  }

  layer.open(
    o.title,
    [
      big,
      h('div', { class: 'pp-time-cols' }, [
        h('div', {}, [h('p', { class: 'pp-time-label', text: 'Heure' }), hours]),
        h('div', {}, [h('p', { class: 'pp-time-label', text: 'Minutes' }), mins]),
      ]),
      warn,
    ],
    [button('Annuler', () => layer.cancel(), 'pp-btn pp-btn-big'), ok],
    { ...(o.onDismiss ? { onDismiss: o.onDismiss } : {}) },
  );
  sync();
}

/** Message de conflit : une autre activité à moins de 5 min de t. */
export function slotConflict(slots: readonly { t: string; a: ActivityId }[], t: string, ignoreIndex: number): string | null {
  const m = minutesOf(t);
  for (let i = 0; i < slots.length; i++) {
    if (i === ignoreIndex) continue;
    const s = slots[i];
    if (!s) continue;
    const d = Math.abs(minutesOf(s.t) - m);
    if (d === 0) return `Il y a déjà «\u00a0${activity(s.a).mot}\u00a0» à ${s.t}.`;
    if (d < 5) return `Trop près de «\u00a0${activity(s.a).mot}\u00a0» (${s.t}) : il faut 5 minutes d’écart.`;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Sélecteur d'activité

export interface ActivityPickerOptions {
  title: string;
  value?: ActivityId;
  onPick(a: ActivityId): void;
}

export function openActivityPicker(layer: SheetLayer, o: ActivityPickerOptions): void {
  const grid = h('div', { class: 'pp-act-grid' });
  for (const def of allActivities()) {
    if (!def.choisissable) continue;
    const tile = button(
      [
        pictoBadge(def.id),
        h('span', { class: 'pp-act-tile-word', text: def.mot }),
        def.optionnelle ? h('span', { class: 'pp-tag', text: 'option' }) : null,
      ],
      () => {
        layer.close();
        o.onPick(def.id);
      },
      `pp-act-tile${def.id === o.value ? ' is-on' : ''}`,
      { 'aria-pressed': def.id === o.value ? 'true' : 'false' },
    );
    grid.append(tile);
  }
  layer.open(o.title, [grid], []);
}

// ---------------------------------------------------------------------------
// Confirmation

export interface ConfirmOptions {
  title: string;
  text: string | Child[];
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm(): void;
}

export function openConfirm(layer: SheetLayer, o: ConfirmOptions): void {
  const text = typeof o.text === 'string' ? [h('p', { class: 'pp-sheet-text', text: o.text })] : o.text;
  layer.open(
    o.title,
    text,
    [
      button(o.cancelLabel ?? 'Annuler', () => layer.cancel(), 'pp-btn pp-btn-big'),
      button(o.confirmLabel, () => {
        layer.close();
        o.onConfirm();
      }, `pp-btn pp-btn-big ${o.danger ? 'pp-btn-danger-solid' : 'pp-btn-primary'}`),
    ],
    // Boutons pleine largeur, l'action en haut : grandes cibles, même disposition partout.
    { small: true, stack: true },
  );
}
