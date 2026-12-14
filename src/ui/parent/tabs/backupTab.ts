/**
 * Onglet Sauvegarde : export JSON (partage iPad, sinon téléchargement, sinon texte à copier),
 * import (fichier ou texte collé) avec aperçu et validation, réinitialisation, annulation.
 */
import { defaultConfig } from '../../../core/schedule/defaults';
import { buildExport, readImport, summarizeConfig } from '../backup';
import type { PanelCtx, TabView } from '../ctx';
import { button, h, icon, ICONS } from '../dom';
import { openConfirm } from '../sheets';
import { issueList } from './planningTab';

/** Copie dans le presse-papiers, avec repli sur la sélection du texte. */
export async function copyText(text: string, area?: HTMLTextAreaElement): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* repli ci-dessous */
  }
  if (!area) return false;
  area.focus();
  area.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  }
}

function isIosStandalone(): boolean {
  return (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** Export : partage de fichier si possible, sinon téléchargement, sinon texte affiché. */
async function doExport(ctx: PanelCtx): Promise<void> {
  const { filename, json } = buildExport(ctx.saved(), ctx.now());
  const nav = navigator as Navigator & { canShare?(d: ShareData): boolean };
  let file: File | null = null;
  try {
    file = new File([json], filename, { type: 'application/json' });
  } catch {
    file = null;
  }
  if (file && typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: 'Sauvegarde de l’horloge' });
      ctx.toast('Sauvegarde prête : choisissez «\u00a0Enregistrer dans Fichiers\u00a0» ou envoyez-la.');
      return;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
      // Partage refusé : on tente la suite.
    }
  }
  // Dans une app installée sur iPad, a[download] ouvre une page sans retour : on l'évite.
  if (!isIosStandalone() && 'download' in HTMLAnchorElement.prototype) {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = h('a', { attrs: { href: url, download: filename } });
    document.body.append(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    ctx.toast(`Fichier «\u00a0${filename}\u00a0» téléchargé.`);
    return;
  }
  ctx.ui.exportText = json;
  ctx.render();
}

export function backupTab(ctx: PanelCtx): TabView {
  const ui = ctx.ui;
  const nodes: Node[] = [
    h('div', {}, [
      h('h2', { class: 'pp-h2', text: 'Sauvegarde' }),
      h('p', { class: 'pp-lead', text: 'Le planning et les réglages restent sur cette tablette. Gardez-en une copie, ou passez-les sur une autre tablette.' }),
    ]),
  ];

  // --- Export
  const exportCard = h('section', { class: 'pp-card' }, [
    h('h3', { class: 'pp-h3', text: 'Exporter' }),
    h('p', { class: 'pp-muted', text: 'Un petit fichier «\u00a0horloge-vivante-sauvegarde-….json\u00a0» avec tout le planning et les réglages.' }),
    h('div', { class: 'pp-row' }, [
      button([icon(ICONS.partager), 'Exporter'], () => void doExport(ctx), 'pp-btn pp-btn-primary pp-btn-big'),
      button('Afficher le texte', () => {
        ui.exportText = ui.exportText ? null : buildExport(ctx.saved(), ctx.now()).json;
        ctx.render();
      }, 'pp-btn pp-btn-big'),
    ]),
  ]);
  if (ui.exportText) {
    const area = h('textarea', { class: 'pp-textarea', attrs: { readonly: true, 'aria-label': 'Texte de la sauvegarde', rows: 8 } });
    area.value = ui.exportText;
    const copy = button([icon(ICONS.copier), 'Copier'], () => {
      void copyText(area.value, area).then((ok) => ctx.toast(ok ? 'Texte copié.' : 'Sélectionnez le texte et copiez-le.'));
    }, 'pp-btn');
    exportCard.append(h('div', { class: 'pp-stack pp-export-text' }, [area, h('div', { class: 'pp-row' }, [copy])]));
  }
  nodes.push(exportCard);

  // --- Import
  const fileInput = h('input', { attrs: { type: 'file', accept: '.json,application/json,text/plain', 'aria-label': 'Choisir un fichier de sauvegarde' } });
  fileInput.addEventListener('change', () => {
    const f = fileInput.files?.[0];
    if (!f) return;
    void f.text().then((text) => {
      ui.importPreview = readImport(text);
      ui.pasteOpen = false;
      ui.scrollToPreview = true;
      ctx.render();
    });
  });
  const importCard = h('section', { class: 'pp-card' }, [
    h('h3', { class: 'pp-h3', text: 'Importer' }),
    h('p', { class: 'pp-muted', text: 'Vous verrez un résumé avant de remplacer quoi que ce soit.' }),
    h('div', { class: 'pp-row' }, [
      h('label', { class: 'pp-btn pp-btn-big pp-file' }, [icon(ICONS.fichier), 'Choisir un fichier', fileInput]),
      button([icon(ICONS.coller), 'Coller le texte'], () => {
        ui.pasteOpen = !ui.pasteOpen;
        ctx.render();
      }, `pp-btn pp-btn-big${ui.pasteOpen ? ' is-pressed' : ''}`, { 'aria-expanded': ui.pasteOpen ? 'true' : 'false' }),
    ]),
  ]);
  if (ui.pasteOpen) {
    const area = h('textarea', { class: 'pp-textarea', attrs: { 'aria-label': 'Texte de sauvegarde à importer', rows: 6, placeholder: 'Collez ici le texte de la sauvegarde…' } });
    area.value = ui.pasteText;
    const read = button([icon(ICONS.oeil), 'Lire le texte'], () => {
      ui.importPreview = readImport(area.value);
      // Texte valide : on replie la zone pour laisser la place au résumé.
      if (ui.importPreview.config) ui.pasteOpen = false;
      ui.scrollToPreview = true;
      ctx.render();
    }, 'pp-btn pp-btn-primary pp-btn-big', { disabled: !area.value.trim() });
    area.addEventListener('input', () => {
      ui.pasteText = area.value;
      read.disabled = !area.value.trim();
    });
    importCard.append(h('div', { class: 'pp-stack pp-paste' }, [area, h('div', { class: 'pp-row' }, [read])]));
  }
  const prev = ui.importPreview;
  let previewEl: HTMLElement | null = null;
  if (prev) {
    if (prev.config) {
      const cfg = prev.config;
      const dl = h('dl', { class: 'pp-summary' });
      for (const row of summarizeConfig(cfg)) dl.append(h('dt', { text: row.label }), h('dd', { text: row.value }));
      previewEl = h('div', { class: 'pp-import-preview' }, [
          h('p', { class: 'pp-setting-label', text: 'Contenu du fichier' }),
          dl,
          issueList(prev.issues.filter((i) => i.level === 'attention')),
          h('div', { class: 'pp-row' }, [
            button([icon(ICONS.ok), 'Remplacer ma configuration'], () => {
              ui.importPreview = null;
              ui.pasteText = '';
              ui.pasteOpen = false;
              ctx.replaceConfig(cfg, 'Configuration importée.');
            }, 'pp-btn pp-btn-primary pp-btn-big'),
            button('Annuler', () => {
              ui.importPreview = null;
              ctx.render();
            }, 'pp-btn pp-btn-big'),
          ]),
        ]);
    } else {
      previewEl = h('div', { class: 'pp-import-preview is-bad' }, [
          h('p', { class: 'pp-setting-label', text: 'Ce fichier ne peut pas être importé' }),
          issueList(prev.issues),
          h('div', { class: 'pp-row' }, [
            button('Fermer', () => {
              ui.importPreview = null;
              ctx.render();
            }, 'pp-btn pp-btn-big'),
          ]),
        ]);
    }
    importCard.append(previewEl);
    // Le résumé apparaît sous le pli : on l'amène à l'écran (une fois).
    if (ui.scrollToPreview) {
      ui.scrollToPreview = false;
      const el = previewEl;
      requestAnimationFrame(() => el.scrollIntoView({ block: 'nearest' }));
    }
  }
  nodes.push(importCard);

  // --- Réinitialiser / annuler
  nodes.push(
    h('section', { class: 'pp-card' }, [
      h('h3', { class: 'pp-h3', text: 'Revenir en arrière' }),
      h('div', { class: 'pp-settings' }, [
        h('div', { class: 'pp-setting' }, [
          h('div', { class: 'pp-setting-text' }, [
            h('div', { class: 'pp-setting-label', text: 'Annuler la dernière modification' }),
            h('div', { class: 'pp-setting-desc', text: 'Remet la configuration d’avant le dernier enregistrement (ou d’avant une réinitialisation).' }),
          ]),
          h('div', { class: 'pp-setting-ctl' }, [
            button([icon(ICONS.retour), 'Annuler'], () => ctx.restorePrevious(), 'pp-btn pp-btn-big'),
          ]),
        ]),
        h('div', { class: 'pp-setting' }, [
          h('div', { class: 'pp-setting-text' }, [
            h('div', { class: 'pp-setting-label', text: 'Réglages d’origine' }),
            h('div', { class: 'pp-setting-desc', text: 'Planning, prénom, voix et écran reviennent aux valeurs de départ.' }),
          ]),
          h('div', { class: 'pp-setting-ctl' }, [
            button('Réinitialiser…', () =>
              openConfirm(ctx.sheets, {
                title: 'Tout réinitialiser ?',
                text: [
                  h('p', { class: 'pp-sheet-text', text: 'Le planning (modèles, semaine, vacances), le prénom du lapin et tous les réglages reviendront aux valeurs d’origine.' }),
                  h('p', { class: 'pp-sheet-text pp-muted', text: 'Vous pourrez annuler juste après, ou plus tard avec «\u00a0Annuler la dernière modification\u00a0».' }),
                ],
                confirmLabel: 'Oui, tout réinitialiser',
                cancelLabel: 'Garder mes réglages',
                danger: true,
                onConfirm: () => ctx.replaceConfig(defaultConfig(), 'Réglages d’origine rétablis.'),
              }),
            'pp-btn pp-btn-danger pp-btn-big'),
          ]),
        ]),
      ]),
    ]),
  );
  return { nodes };
}
