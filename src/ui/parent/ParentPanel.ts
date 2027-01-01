/**
 * Écran parent (réglages protégés) — docs/conception.md §12.
 *
 *   const handle = openParentPanel(document.body, deps);   // barrière enfants, puis panneau
 *   handle.close();                                        // fermeture par l'app
 *
 * - Barrière : multiplication (6 à 9) sur un pavé numérique, 2 essais puis 30 s de pause.
 * - Fermeture automatique après 5 min sans interaction (un brouillon non enregistré est gardé
 *   en mémoire et proposé à la réouverture).
 * - deps.onClose() est appelé UNE fois quand le panneau (ou la barrière) disparaît, quelle
 *   qu'en soit la raison (Fermer, inactivité, « Voir », handle.close()) : reprendre la 3D là.
 * - Planning : brouillon + « Enregistrer » ; les autres réglages s'appliquent tout de suite.
 */
import '@fontsource/fredoka/latin-500.css';
import '@fontsource/fredoka/latin-600.css';
import './parent.css';
import { dayKeyOf } from '../../core/schedule/resolve';
import { loadConfig, restorePrevious as restorePreviousKV } from '../../core/schedule/storage';
import type { Config, Planning } from '../../core/schedule/types';
import { formatHHMM, ymd } from '../../core/time/civil';
import type { PanelCtx, TabView, ToastAction, UiState } from './ctx';
import { button, h, icon, ICONS } from './dom';
import { clonePlanning, noSchoolTemplate, normalizePlanning, roundTo5, samePlanning, validatePlanning } from './editPlanning';
import { openGate } from './Gate';
import { bunnyArt } from './picto';
import { showPreviewBanner } from './PreviewBanner';
import { SheetLayer } from './sheets';
import { backupTab } from './tabs/backupTab';
import { diagnosticTab } from './tabs/diagnosticTab';
import { planningTab } from './tabs/planningTab';
import { bunnyTab, screenTab, voiceTab } from './tabs/settingsTabs';
import { testerTab } from './tabs/testerTab';
import type { ParentDeps, ParentPanelHandle, ParentPanelOptions, ParentTab } from './types';

export type {
  DiagnosticInfo,
  LogEntry,
  ParentDeps,
  ParentPanelHandle,
  ParentPanelOptions,
  ParentTab,
  PlanningView,
  VoiceChoice,
} from './types';
export { isParentTab, PARENT_TABS } from './types';
export { showPreviewBanner, type PreviewBannerOptions } from './PreviewBanner';

export const PANEL_IDLE_MS = 5 * 60_000;
const IDLE_WARN_MS = 30_000;
const DIAG_REFRESH_MS = 2_000;

const TAB_DEFS: { id: ParentTab; label: string; icon: string }[] = [
  { id: 'planning', label: 'Planning', icon: ICONS.calendrier },
  { id: 'voix', label: 'Voix et son', icon: ICONS.voix },
  { id: 'lapin', label: 'Lapin', icon: ICONS.lapin },
  { id: 'ecran', label: 'Écran', icon: ICONS.ecran },
  { id: 'tester', label: 'Tester une heure', icon: ICONS.horloge },
  { id: 'sauvegarde', label: 'Sauvegarde', icon: ICONS.sauvegarde },
  { id: 'diagnostic', label: 'Diagnostic', icon: ICONS.diagnostic },
];

/** Brouillon du planning laissé ouvert (fermeture automatique, « Voir ») : repris à la réouverture. */
let stash: { base: Planning; planning: Planning; tplId: string } | null = null;

/** Ouvre la barrière enfants puis le panneau parent dans `host`. */
export function openParentPanel(host: HTMLElement, deps: ParentDeps, opts: ParentPanelOptions = {}): ParentPanelHandle {
  let gate: { close(): void } | null = null;
  let panel: { destroy(reason: CloseReason): void } | null = null;
  let banner: { close(): void } | null = null;
  let notified = false;

  const notifyClose = (): void => {
    if (notified) return;
    notified = true;
    try {
      deps.onClose();
    } catch (e) {
      console.error(e);
    }
  };

  const showPanel = (): void => {
    panel = createPanel(host, deps, opts, {
      closed: () => {
        panel = null;
        notifyClose();
      },
      preview: (date, speed) => {
        panel?.destroy('preview');
        deps.onPreview(date, speed);
        banner = showPreviewBanner(host, {
          date,
          speed,
          onEnd: () => {
            banner = null;
            deps.onPreviewEnd();
          },
        });
      },
    });
  };

  if (opts.skipGate) showPanel();
  else {
    gate = openGate(host, {
      onSuccess: () => {
        gate = null;
        showPanel();
      },
      onCancel: () => {
        gate = null;
        notifyClose();
      },
    });
  }

  return {
    close(): void {
      gate?.close();
      gate = null;
      panel?.destroy('api');
      panel = null;
      banner?.close();
      banner = null;
      notifyClose();
    },
  };
}

type CloseReason = 'user' | 'idle' | 'preview' | 'api';

interface PanelHooks {
  closed(): void;
  preview(date: Date, speed: number): void;
}

function createPanel(host: HTMLElement, deps: ParentDeps, opts: ParentPanelOptions, hooks: PanelHooks): { destroy(reason: CloseReason): void } {
  const nowFn = opts.now ?? (() => new Date());
  const idleMs = opts.idleMs ?? PANEL_IDLE_MS;
  let saved: Config = deps.getConfig();
  let draft: Planning = normalizePlanning(saved.planning);
  let destroyed = false;
  let view: TabView | null = null;
  let viewTab: ParentTab | null = null;
  let lastInput = Date.now();
  let toastTimer = 0;
  let savedTimer = 0;

  const today = nowFn();
  const ui: UiState = {
    tab: opts.tab ?? 'planning',
    planningView: opts.planningView ?? 'modeles',
    tplId: saved.planning.week[dayKeyOf(today)] ?? Object.keys(saved.planning.templates)[0] ?? '',
    flashSlot: null,
    tester: { day: dayKeyOf(today), t: roundTo5(formatHHMM(today)), fast: false },
    exc: { from: ymd(today), to: ymd(today), template: noSchoolTemplate(saved.planning) ?? '', label: '' },
    sortie: { genre: 'courses', mot: '', from: ymd(today), to: ymd(today), t0: '14:00', t1: '16:00' },
    cal: { edition: false, url: '', cle: '', liste: null, choix: [], tout: false, occupe: false, erreur: '' },
    importPreview: null,
    scrollToPreview: false,
    pasteOpen: false,
    pasteText: '',
    exportText: null,
  };

  // Brouillon repris d'une fermeture automatique, si le planning enregistré n'a pas bougé depuis.
  let resumed = false;
  if (stash && samePlanning(stash.base, saved.planning) && !samePlanning(stash.planning, saved.planning)) {
    draft = stash.planning;
    ui.tplId = stash.tplId;
    resumed = true;
  }
  stash = null;

  // --- Structure
  const savedFlag = h('span', { class: 'pp-saved', attrs: { 'aria-live': 'polite' } }, [icon(ICONS.ok), 'Enregistré']);
  const closeBtn = button([icon(ICONS.fermer), 'Fermer'], () => requestClose(), 'pp-btn pp-close');
  const header = h('header', { class: 'pp-header' }, [
    bunnyArt('pp-header-mark'),
    h('div', {}, [
      h('h1', { class: 'pp-title', text: 'Réglages des parents' }),
      h('p', { class: 'pp-subtitle', text: 'Fermeture automatique après 5 minutes sans toucher.' }),
    ]),
    h('div', { class: 'pp-header-spacer' }),
    savedFlag,
    closeBtn,
  ]);
  const tabButtons = new Map<ParentTab, HTMLButtonElement>();
  const nav = h('nav', { class: 'pp-tabs', attrs: { role: 'tablist', 'aria-label': 'Rubriques' } });
  for (const t of TAB_DEFS) {
    const b = button([icon(t.icon), h('span', { class: 'pp-tab-label', text: t.label })], () => {
      if (ui.tab === t.id) return;
      ui.tab = t.id;
      render();
    }, 'pp-tab', { role: 'tab', 'data-tab': t.id });
    tabButtons.set(t.id, b);
    nav.append(b);
  }
  const content = h('div', { class: 'pp-content', attrs: { role: 'tabpanel' } });
  const savebarText = h('div', { class: 'pp-savebar-text' });
  const discardBtn = button([icon(ICONS.retour), 'Annuler les modifications'], () => discardPlanning(), 'pp-btn pp-btn-soft pp-discard');
  const saveBtn = button([icon(ICONS.ok), 'Enregistrer'], () => savePlanning(), 'pp-btn pp-btn-primary pp-btn-big');
  const savebar = h('div', { class: 'pp-savebar' }, [savebarText, discardBtn, saveBtn]);
  const main = h('main', { class: 'pp-main' }, [content, savebar]);
  const idleWarn = h('div', { class: 'pp-idle-warn', attrs: { role: 'status', hidden: true } });
  const root = h('div', { class: 'pp-root parent-panel', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Réglages des parents' } }, [
    header,
    nav,
    main,
    idleWarn,
  ]);
  const sheets = new SheetLayer(root);
  let toastEl: HTMLElement | null = null;

  // --- Contexte des onglets
  const ctx: PanelCtx = {
    deps,
    ui,
    sheets,
    now: nowFn,
    saved: () => saved,
    draft: () => draft,
    isDirty,
    setDraft(p, rerender = true) {
      draft = p;
      if (rerender) render();
      else updateChrome();
    },
    saveSettings(fn, message, rerender = false) {
      const next = fn(saved);
      if (!persist(next)) return;
      if (message) toast(message);
      else flashSaved();
      if (rerender) render();
      else updateChrome();
    },
    applyNow(fn, message) {
      const wasDirty = isDirty();
      const np = fn(saved.planning);
      if (validatePlanning(np).errorCount > 0) {
        toast('Impossible : le planning enregistré contient des erreurs.');
        return;
      }
      if (!persist({ ...saved, planning: clonePlanning(np) })) return;
      draft = wasDirty ? normalizePlanning(fn(draft)) : normalizePlanning(np);
      render();
      toast(message);
    },
    savePlanning,
    discardPlanning,
    replaceConfig(c, message) {
      const before = saved;
      if (!persist(c)) return;
      draft = normalizePlanning(c.planning);
      render();
      toast(message, {
        label: 'Annuler',
        run: () => {
          if (!persist(before)) return;
          draft = normalizePlanning(before.planning);
          render();
          toast('C’est annulé.');
        },
      });
    },
    restorePrevious() {
      let restored: Config | null = null;
      try {
        if (deps.restorePrevious) restored = deps.restorePrevious();
        else if (restorePreviousKV(window.localStorage)) {
          restored = loadConfig(window.localStorage).config;
          deps.saveConfig(restored);
        }
      } catch (e) {
        console.error(e);
        restored = null;
      }
      if (!restored) {
        toast('Rien à annuler.');
        return;
      }
      saved = restored;
      draft = normalizePlanning(restored.planning);
      render();
      toast('La configuration précédente est rétablie.');
    },
    render,
    toast,
    startPreview(date, speed) {
      hooks.preview(date, speed);
    },
  };

  function isDirty(): boolean {
    return !samePlanning(draft, saved.planning);
  }

  /** Enregistre et applique ; renvoie false (avec un message) si l'app a refusé. */
  function persist(c: Config): boolean {
    try {
      deps.saveConfig(c);
      saved = c;
      return true;
    } catch (e) {
      console.error(e);
      toast(`Impossible d’enregistrer : ${e instanceof Error ? e.message : 'erreur inconnue'}.`);
      return false;
    }
  }

  function savePlanning(): void {
    const v = validatePlanning(draft);
    if (v.errorCount > 0) {
      toast('Corrigez d’abord les erreurs en rouge.');
      return;
    }
    if (!persist({ ...saved, planning: clonePlanning(draft) })) return;
    draft = normalizePlanning(saved.planning);
    render();
    toast(v.warningCount ? 'Planning enregistré (avec des avertissements en orange).' : 'Planning enregistré.');
  }

  function discardPlanning(): void {
    const before = draft;
    draft = normalizePlanning(saved.planning);
    render();
    toast('Modifications annulées.', {
      label: 'Rétablir',
      run: () => {
        draft = before;
        render();
      },
    });
  }

  // --- Rendu
  function render(): void {
    if (destroyed) return;
    const sameTab = viewTab === ui.tab;
    const scroll = sameTab ? content.scrollTop : 0;
    try {
      view = buildTab(ui.tab);
    } catch (e) {
      console.error(e);
      view = { nodes: [h('p', { class: 'pp-issue is-err', text: 'Cet onglet n’a pas pu s’afficher.' })] };
    }
    viewTab = ui.tab;
    content.replaceChildren(...view.nodes);
    content.setAttribute('aria-label', TAB_DEFS.find((t) => t.id === ui.tab)?.label ?? '');
    content.scrollTop = scroll;
    updateChrome();
  }

  function buildTab(tab: ParentTab): TabView {
    switch (tab) {
      case 'planning':
        return planningTab(ctx);
      case 'voix':
        return voiceTab(ctx);
      case 'lapin':
        return bunnyTab(ctx);
      case 'ecran':
        return screenTab(ctx);
      case 'tester':
        return testerTab(ctx);
      case 'sauvegarde':
        return backupTab(ctx);
      case 'diagnostic':
        return diagnosticTab(ctx);
    }
  }

  /** Onglets, pastilles et barre d'enregistrement (sans redessiner le contenu). */
  function updateChrome(): void {
    const dirty = isDirty();
    const v = validatePlanning(draft);
    let update = false;
    try {
      update = deps.updateAvailable();
    } catch {
      update = false;
    }
    for (const [id, b] of tabButtons) {
      const on = id === ui.tab;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      const wantDot = (id === 'planning' && dirty) || (id === 'ecran' && update);
      let d = b.querySelector('.pp-tab-dot');
      if (wantDot && !d) {
        d = h('span', { class: 'pp-tab-dot', attrs: { 'aria-label': id === 'planning' ? 'non enregistré' : 'mise à jour' } });
        b.append(d);
      } else if (!wantDot && d) d.remove();
    }
    const showBar = ui.tab === 'planning';
    savebar.hidden = !showBar;
    root.classList.toggle('has-savebar', showBar);
    savebar.classList.toggle('is-dirty', dirty);
    savebar.classList.toggle('has-err', dirty && v.errorCount > 0);
    const plural = (n: number, w: string): string => `${n} ${w}${n > 1 ? 's' : ''}`;
    let text: string;
    let ico: string;
    if (!dirty) {
      text = 'Planning enregistré : c’est celui que suit l’horloge.';
      ico = ICONS.ok;
    } else if (v.errorCount > 0) {
      text = `${plural(v.errorCount, 'erreur')} à corriger avant d’enregistrer.`;
      ico = ICONS.erreur;
    } else {
      text = `Modifications non enregistrées${v.warningCount ? ` (${plural(v.warningCount, 'avertissement')})` : ''}.`;
      ico = ICONS.info;
    }
    savebarText.replaceChildren(icon(ico), h('span', { text }));
    saveBtn.disabled = !dirty || v.errorCount > 0;
    discardBtn.disabled = !dirty;
    discardBtn.hidden = !dirty;
  }

  function toast(message: string, action?: ToastAction): void {
    window.clearTimeout(toastTimer);
    toastEl?.remove();
    const el = h('div', { class: `pp-toast${action ? '' : ' is-solo'}`, attrs: { role: 'status' } }, [
      h('span', { text: message }),
      action
        ? button(action.label, () => {
            el.remove();
            toastEl = null;
            action.run();
          }, 'pp-btn')
        : null,
    ]);
    toastEl = el;
    root.append(el);
    toastTimer = window.setTimeout(() => {
      el.remove();
      if (toastEl === el) toastEl = null;
    }, action ? 8000 : 4500);
  }

  function flashSaved(): void {
    window.clearTimeout(savedTimer);
    savedFlag.classList.add('is-shown');
    savedTimer = window.setTimeout(() => savedFlag.classList.remove('is-shown'), 1800);
  }

  // --- Fermeture
  function requestClose(): void {
    if (!isDirty()) {
      destroy('user');
      return;
    }
    const v = validatePlanning(draft);
    sheets.open(
      'Planning non enregistré',
      [
        h('p', {
          class: 'pp-sheet-text',
          text:
            v.errorCount > 0
              ? `Vos modifications du planning contiennent ${v.errorCount > 1 ? `${v.errorCount} erreurs` : 'une erreur'} : elles ne peuvent pas être enregistrées telles quelles.`
              : 'Voulez-vous enregistrer vos modifications du planning avant de fermer ?',
        }),
      ],
      [
        button('Continuer', () => sheets.cancel(), 'pp-btn pp-btn-big'),
        button('Fermer sans enregistrer', () => {
          sheets.close();
          draft = normalizePlanning(saved.planning);
          destroy('user');
        }, 'pp-btn pp-btn-danger pp-btn-big'),
        v.errorCount > 0
          ? null
          : button([icon(ICONS.ok), 'Enregistrer et fermer'], () => {
              sheets.close();
              savePlanning();
              destroy('user');
            }, 'pp-btn pp-btn-primary pp-btn-big'),
      ],
      { small: true, stack: true },
    );
  }

  function destroy(reason: CloseReason): void {
    if (destroyed) return;
    destroyed = true;
    window.clearInterval(tick);
    window.clearTimeout(toastTimer);
    window.clearTimeout(savedTimer);
    if (reason !== 'user' && isDirty()) stash = { base: normalizePlanning(saved.planning), planning: draft, tplId: ui.tplId };
    sheets.close();
    root.remove();
    hooks.closed();
  }

  // --- Inactivité (5 min) et rafraîchissement du Diagnostic
  const markInput = (): void => {
    lastInput = Date.now();
    if (!idleWarn.hidden) idleWarn.hidden = true;
  };
  for (const type of ['pointerdown', 'keydown', 'input', 'wheel', 'touchstart'] as const) {
    root.addEventListener(type, markInput, { capture: true, passive: true });
  }
  content.addEventListener('scroll', markInput, { passive: true });
  let lastDiag = 0;
  const tick = window.setInterval(() => {
    const idle = Date.now() - lastInput;
    if (idle >= idleMs) {
      destroy('idle');
      return;
    }
    if (idle >= idleMs - IDLE_WARN_MS) {
      idleWarn.hidden = false;
      idleWarn.textContent = `Fermeture automatique dans ${Math.ceil((idleMs - idle) / 1000)} s : touchez l’écran pour rester.`;
    }
    if (view?.refresh && Date.now() - lastDiag >= DIAG_REFRESH_MS) {
      lastDiag = Date.now();
      view.refresh();
    }
  }, 1000);

  root.addEventListener('keydown', (e) => {
    // Les raccourcis de l'app (debug) ne doivent pas capter la saisie du panneau.
    e.stopPropagation();
    if (e.key === 'Escape') {
      if (sheets.isOpen) sheets.cancel();
      else requestClose();
    }
  });
  root.addEventListener('contextmenu', (e) => e.stopPropagation());

  host.append(root);
  render();
  if (resumed) toast('Vos modifications du planning non enregistrées ont été reprises.');

  return { destroy };
}
