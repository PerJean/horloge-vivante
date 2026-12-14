/**
 * Onglet Diagnostic : état de l'app (rafraîchi toutes les 2 s), réglages conseillés
 * de la tablette, journal des 200 derniers événements, rapport à copier.
 * Indispensable : un iPad ne se débogue pas depuis Windows sans Mac.
 */
import type { PanelCtx, TabView } from '../ctx';
import { button, h, icon, ICONS } from '../dom';
import { diagnosticReport, diagnosticRows, formatLogTime, type DiagRow } from '../format';
import type { DiagnosticInfo, LogEntry } from '../types';
import { copyText } from './backupTab';

export const TABLET_TIPS: { title: string; items: string[] }[] = [
  {
    title: 'iPad',
    items: [
      'Réglages > Luminosité et affichage > Verrouillage automatique : Jamais.',
      'Réglages > Accessibilité > Accès guidé : activé (avec un code), puis triple-clic sur le bouton latéral dans l’app.',
      'Dans l’Accès guidé > Verrouillage automatique : Jamais.',
      'Concentration «\u00a0Ne pas déranger\u00a0» pour éviter les notifications.',
      'Mises à jour d’iPadOS : téléchargement sans installation automatique.',
    ],
  },
  {
    title: 'Android',
    items: [
      'Options pour les développeurs > Rester activé (écran allumé pendant la charge).',
      'Réglages > Sécurité > Épinglage d’application, puis épingler l’horloge.',
      'Ne pas déranger activé, sons de l’horloge autorisés pour ce site.',
      'Limite de charge à 80–85 % si la tablette le propose.',
      'Voix Google française installée hors connexion.',
    ],
  },
];

function safeInfo(ctx: PanelCtx): DiagnosticInfo | null {
  try {
    return ctx.deps.diagnostics();
  } catch (e) {
    console.error(e);
    return null;
  }
}

function rowEl(r: DiagRow): HTMLLIElement {
  return h('li', {}, [
    h('span', { class: `pp-diag-state is-${r.state}`, attrs: { 'aria-label': r.state === 'ok' ? 'bon' : r.state === 'bad' ? 'problème' : r.state === 'warn' ? 'attention' : 'information' } }),
    h('span', { class: 'pp-diag-label', text: r.label }),
    h('span', { class: 'pp-diag-value' }, [r.value, r.hint ? h('div', { class: 'pp-diag-hint', text: r.hint }) : null]),
  ]);
}

function logLine(e: LogEntry): HTMLDivElement {
  return h('div', { class: e.level === 'warn' ? 'is-warn' : e.level === 'error' ? 'is-error' : '' }, [
    h('time', { text: formatLogTime(e.t) }),
    e.msg,
  ]);
}

export function diagnosticTab(ctx: PanelCtx): TabView {
  const rows = h('ul', { class: 'pp-diag', attrs: { 'aria-live': 'off' } });
  const log = h('div', { class: 'pp-log', attrs: { role: 'log', 'aria-label': 'Journal des événements', tabindex: 0 } });
  const logTitle = h('h3', { class: 'pp-h3', text: 'Journal' });
  let lastKey = '';

  const refresh = (): void => {
    const info = safeInfo(ctx);
    if (!info) {
      rows.replaceChildren(h('li', {}, [h('span', { class: 'pp-diag-state is-bad' }), h('span', { class: 'pp-diag-label', text: 'Diagnostic' }), h('span', { text: 'Indisponible.' })]));
      return;
    }
    rows.replaceChildren(...diagnosticRows(info).map(rowEl));
    // Journal : on ne le redessine que s'il a changé (garde la position de défilement).
    const last = info.log[info.log.length - 1];
    const key = `${info.log.length}|${last ? String(last.t) : ''}|${last?.msg ?? ''}`;
    if (key !== lastKey) {
      lastKey = key;
      const entries = info.log.slice(-200).reverse();
      logTitle.textContent = `Journal (${entries.length} derniers événements, le plus récent en haut)`;
      log.replaceChildren(...(entries.length ? entries.map(logLine) : [h('div', { text: 'Aucun événement.' })]));
    }
  };
  refresh();

  const copy = button([icon(ICONS.copier), 'Copier le rapport'], () => {
    const info = safeInfo(ctx);
    if (!info) return;
    const text = diagnosticReport(info, new Date());
    void copyText(text).then((ok) => {
      if (ok) ctx.toast('Rapport copié : collez-le dans un message.');
      else {
        ctx.ui.exportText = null;
        const area = h('textarea', { class: 'pp-textarea', attrs: { readonly: true, rows: 10, 'aria-label': 'Rapport de diagnostic' } });
        area.value = text;
        ctx.sheets.open('Rapport de diagnostic', [h('p', { class: 'pp-sheet-text', text: 'Sélectionnez le texte et copiez-le.' }), area], []);
        area.select();
      }
    });
  }, 'pp-btn pp-btn-big');
  const voice = button([icon(ICONS.ecouter), 'Tester la voix'], () => {
    ctx.deps.testVoice(`Bonjour ! Je suis ${ctx.saved().bunnyName}. Tout va bien.`, ctx.saved().voice.voiceURI);
  }, 'pp-btn pp-btn-big');

  const tips = h(
    'div',
    { class: 'pp-tips' },
    TABLET_TIPS.map((t) =>
      h('div', { class: 'pp-card' }, [
        h('h4', { class: 'pp-h4', text: t.title }),
        h('ul', {}, t.items.map((i) => h('li', { text: i }))),
      ]),
    ),
  );

  return {
    nodes: [
      h('div', { class: 'pp-tab-head' }, [
        h('div', {}, [
          h('h2', { class: 'pp-h2', text: 'Diagnostic' }),
          h('p', { class: 'pp-lead', text: 'Si quelque chose ne marche pas (voix muette, écran qui s’éteint), regardez ici. Mis à jour toutes les 2 secondes.' }),
        ]),
      ]),
      h('div', { class: 'pp-row' }, [voice, copy]),
      rows,
      h('section', {}, [
        h('h3', { class: 'pp-h3', text: 'Pour que l’écran reste allumé jour et nuit' }),
        h('p', { class: 'pp-muted', text: 'Le navigateur ne peut pas tout garantir : ces réglages de la tablette sont la vraie sécurité.' }),
        tips,
      ]),
      h('section', {}, [logTitle, log]),
    ],
    refresh,
  };
}
