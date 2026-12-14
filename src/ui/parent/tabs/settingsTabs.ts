/**
 * Onglets de réglages appliqués tout de suite : Voix et son, Lapin, Écran.
 * Chaque changement est enregistré (deps.saveConfig) dès qu'il est validé
 * (curseur relâché, interrupteur touché, nom tapé).
 */
import { activity, fillName } from '../../../core/activities/registry';
import { DEFAULT_BUNNY_NAME } from '../../../core/schedule/defaults';
import type { Config, Quality } from '../../../core/schedule/types';
import type { PanelCtx, TabView } from '../ctx';
import { button, h, icon, ICONS, toggle } from '../dom';
import { frNumber, NAME_MAX, sanitizeName, sortVoices } from '../format';
import { bunnyArt } from '../picto';

type Child = Node | string | null | undefined | false;

/** Ligne de réglage : libellé et description à gauche, contrôle à droite. */
export function setting(label: string, desc: string | null, ctl: Child | Child[], col = false): HTMLElement {
  const kids = Array.isArray(ctl) ? ctl : [ctl];
  return h('div', { class: `pp-setting${col ? ' is-col' : ''}` }, [
    h('div', { class: 'pp-setting-text' }, [
      h('div', { class: 'pp-setting-label', text: label }),
      desc ? h('div', { class: 'pp-setting-desc', text: desc }) : null,
    ]),
    h('div', { class: 'pp-setting-ctl' }, kids),
  ]);
}

interface RangeOpts {
  min: number;
  max: number;
  step: number;
  value: number;
  label: string;
  format(v: number): string;
  ends?: [string, string];
  /** Appelé au relâchement du curseur. */
  onCommit(v: number): void;
}

/** Curseur large (pouce de 36 px) avec sa valeur affichée. */
export function range(o: RangeOpts): HTMLElement {
  const input = h('input', {
    class: 'pp-range',
    attrs: { type: 'range', min: o.min, max: o.max, step: o.step, 'aria-label': o.label },
  });
  input.value = String(o.value);
  const val = h('span', { class: 'pp-value', text: o.format(o.value) });
  const paint = (): void => {
    const v = Number(input.value);
    val.textContent = o.format(v);
    input.style.setProperty('--p', `${((v - o.min) / (o.max - o.min)) * 100}%`);
    input.setAttribute('aria-valuetext', o.format(v));
  };
  input.addEventListener('input', paint);
  input.addEventListener('change', () => o.onCommit(Number(input.value)));
  paint();
  return h('div', { class: 'pp-range-block' }, [
    h('div', { class: 'pp-range-wrap' }, [input, val]),
    o.ends ? h('div', { class: 'pp-range-ends' }, [h('span', { text: o.ends[0] }), h('span', { text: o.ends[1] })]) : null,
  ]);
}

// ---------------------------------------------------------------------------
// Voix et son

export function voiceTab(ctx: PanelCtx): TabView {
  const c = ctx.saved();
  const v = c.voice;
  const set = (patch: Partial<Config['voice']>, msg?: string): void =>
    ctx.saveSettings((cfg) => ({ ...cfg, voice: { ...cfg.voice, ...patch } }), msg);

  const { french, others } = sortVoices(ctx.deps.listVoices());
  const select = h('select', { class: 'pp-select', attrs: { 'aria-label': 'Voix' } });
  select.append(h('option', { text: 'Automatique : la meilleure voix française', attrs: { value: '' } }));
  if (french.length) {
    const g = h('optgroup', { attrs: { label: 'Voix françaises' } });
    for (const x of french) g.append(h('option', { text: `${x.name} (${x.lang})`, attrs: { value: x.uri } }));
    select.append(g);
  }
  if (others.length) {
    const g = h('optgroup', { attrs: { label: 'Autres langues (déconseillé)' } });
    for (const x of others) g.append(h('option', { text: `${x.name} (${x.lang})`, attrs: { value: x.uri } }));
    select.append(g);
  }
  const known = [...french, ...others].some((x) => x.uri === v.voiceURI);
  if (v.voiceURI && !known) {
    select.append(h('option', { text: `${v.voiceURI} (absente de cet appareil)`, attrs: { value: v.voiceURI } }));
  }
  select.value = v.voiceURI ?? '';
  select.addEventListener('change', () => set({ voiceURI: select.value || null }, 'Voix choisie.'));

  const sample = fillName(`Bonjour ! C’est l’heure de se brosser les dents, comme {nom}.`, c.bunnyName);
  const test = button([icon(ICONS.ecouter), 'Tester'], () => ctx.deps.testVoice(sample, select.value || null), 'pp-btn pp-btn-big');

  const nodes: Node[] = [
    h('div', {}, [
      h('h2', { class: 'pp-h2', text: 'Voix et son' }),
      h('p', { class: 'pp-lead', text: `${c.bunnyName} annonce chaque activité avec un petit carillon, puis une phrase. La nuit, tout est silencieux.` }),
    ]),
  ];
  if (french.length === 0) {
    nodes.push(
      h('div', { class: 'pp-card is-warn' }, [
        h('strong', { text: 'Aucune voix française sur cet appareil.' }),
        h('p', { text: 'Le carillon sonnera seul. Pour avoir la voix : iPad > Réglages > Accessibilité > Contenu énoncé > Voix > Français. Android > Réglages > Synthèse vocale > Google > Installer les données vocales > Français (France).' }),
      ]),
    );
  }
  nodes.push(
    h('div', { class: 'pp-settings' }, [
      setting('Annonces vocales', 'Carillon et phrase à chaque nouvelle activité.', toggle(v.enabled, (on) => set({ enabled: on }, on ? 'Annonces activées.' : 'Annonces coupées.'), 'Annonces vocales', { showLabel: false })),
      setting(
        'Volume',
        null,
        range({
          min: 0, max: 100, step: 5, value: Math.round(v.volume * 100), label: 'Volume',
          format: (x) => `${x} %`, ends: ['Tout doux', 'Fort'],
          onCommit: (x) => set({ volume: x / 100 }),
        }),
        true,
      ),
      setting('Voix', 'Les voix «\u00a0améliorées\u00a0» ou «\u00a0premium\u00a0» sont les plus douces.', h('div', { class: 'pp-voice-pick' }, [select, test]), true),
      setting(
        'Vitesse',
        null,
        range({
          min: 0.8, max: 1.1, step: 0.05, value: v.rate, label: 'Vitesse de la voix',
          format: (x) => (Math.abs(x - 1) < 0.001 ? '1 (normale)' : frNumber(x)), ends: ['Plus lente', 'Plus rapide'],
          onCommit: (x) => set({ rate: Math.round(x * 100) / 100 }),
        }),
        true,
      ),
      setting('Rappel 5 minutes avant', '«\u00a0Dans cinq minutes, on se brosse les dents.\u00a0» Seulement pour les activités de 30 min ou plus.', toggle(v.reminder5min, (on) => set({ reminder5min: on }), 'Rappel 5 minutes avant', { showLabel: false })),
      setting('Annoncer le réveil', `«\u00a0Bonjour !\u00a0» le matin, quand ${c.bunnyName} se réveille.`, toggle(v.announceWake, (on) => set({ announceWake: on }), 'Annoncer le réveil', { showLabel: false })),
    ]),
  );
  return { nodes };
}

// ---------------------------------------------------------------------------
// Lapin

export function bunnyTab(ctx: PanelCtx): TabView {
  const c = ctx.saved();
  const input = h('input', {
    class: 'pp-input pp-name-input',
    attrs: { type: 'text', maxlength: NAME_MAX, 'aria-label': 'Nom du lapin', autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false', enterkeyhint: 'done' },
  });
  input.value = c.bunnyName;
  const counter = h('div', { class: 'pp-counter' });
  const sample = activity('habiller').phrase;
  const speech = h('div', { class: 'pp-speech' });
  let timer = 0;
  const current = (): string => sanitizeName(input.value) || DEFAULT_BUNNY_NAME;
  const paint = (): void => {
    counter.textContent = `${input.value.length} / ${NAME_MAX} caractères`;
    speech.textContent = `«\u00a0${fillName(sample, current())}\u00a0»`;
  };
  const commit = (): void => {
    window.clearTimeout(timer);
    const name = sanitizeName(input.value);
    if (!name || name === ctx.saved().bunnyName) return;
    ctx.saveSettings((cfg) => ({ ...cfg, bunnyName: name }), `Le lapin s’appelle maintenant ${name}.`);
  };
  input.addEventListener('input', () => {
    paint();
    window.clearTimeout(timer);
    timer = window.setTimeout(commit, 1200);
  });
  input.addEventListener('change', commit);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') input.blur();
  });
  paint();

  const listen = button([icon(ICONS.ecouter), 'Écouter'], () => {
    ctx.deps.testVoice(`Bonjour ! Je m’appelle ${current()}.`, ctx.saved().voice.voiceURI);
  }, 'pp-btn pp-btn-big');
  const reset = button('Rétablir «\u00a0Lapinou\u00a0»', () => {
    window.clearTimeout(timer);
    ctx.saveSettings((cfg) => ({ ...cfg, bunnyName: DEFAULT_BUNNY_NAME }), `Le lapin s’appelle de nouveau ${DEFAULT_BUNNY_NAME}.`, true);
  }, 'pp-btn pp-btn-ghost', { disabled: c.bunnyName === DEFAULT_BUNNY_NAME });

  return {
    nodes: [
      h('div', {}, [
        h('h2', { class: 'pp-h2', text: 'Le lapin' }),
        h('p', { class: 'pp-lead', text: 'Son prénom est dit dans les annonces. Choisissez-le avec les enfants !' }),
      ]),
      h('div', { class: 'pp-bunny' }, [
        bunnyArt('pp-bunny-art'),
        h('div', { class: 'pp-bunny-form' }, [
          h('label', { class: 'pp-field' }, [h('span', { class: 'pp-field-label', text: 'Prénom' }), h('div', { class: 'pp-name-row' }, [input, listen])]),
          counter,
          h('p', { class: 'pp-time-label', text: 'Exemple d’annonce' }),
          speech,
          h('div', { class: 'pp-row pp-bunny-actions' }, [reset]),
        ]),
      ]),
      h('p', { class: 'pp-muted pp-small', text: 'Astuce : si la voix prononce mal le prénom, essayez une autre orthographe («\u00a0Lapinoo\u00a0», «\u00a0Lapi-nou\u00a0») et appuyez sur «\u00a0Écouter\u00a0».' }),
    ],
  };
}

// ---------------------------------------------------------------------------
// Écran

const QUALITIES: { id: Quality; label: string; desc: string }[] = [
  { id: 'auto', label: 'Auto', desc: 'S’adapte à la tablette (conseillé).' },
  { id: 'eco', label: 'Économie', desc: 'Moins de chaleur et de batterie, 24 h/24.' },
  { id: 'belle', label: 'Belle', desc: 'Plus de détails, chauffe davantage.' },
];

export function screenTab(ctx: PanelCtx): TabView {
  const c = ctx.saved();
  const d = c.display;
  const set = (patch: Partial<Config['display']>, msg?: string): void =>
    ctx.saveSettings((cfg) => ({ ...cfg, display: { ...cfg.display, ...patch } }), msg);

  const quality = h(
    'div',
    { class: 'pp-quality', attrs: { role: 'radiogroup', 'aria-label': 'Qualité 3D' } },
    QUALITIES.map((q) =>
      button([h('strong', { text: q.label }), h('span', { text: q.desc })], () => {
        ctx.saveSettings((cfg) => ({ ...cfg, display: { ...cfg.display, quality: q.id } }), `Qualité : ${q.label}.`, true);
      }, d.quality === q.id ? 'is-on' : '', { role: 'radio', 'aria-checked': d.quality === q.id ? 'true' : 'false' }),
    ),
  );

  const update = ctx.deps.updateAvailable();
  const versionCard = h('div', { class: `pp-card${update ? ' is-accent' : ''} pp-version` }, [
    h('div', { class: 'pp-version-text' }, [
      h('div', { class: 'pp-setting-label', text: `Version ${ctx.deps.version}` }),
      h('div', {
        class: 'pp-setting-desc',
        text: update
          ? 'Une nouvelle version est prête. Après le redémarrage, touchez l’écran une fois pour réactiver la voix.'
          : 'C’est la dernière version connue. Les mises à jour s’installent au prochain démarrage.',
      }),
    ]),
    update
      ? button([icon(ICONS.maj), 'Redémarrer avec la nouvelle version'], () => ctx.deps.restartWithUpdate(), 'pp-btn pp-btn-primary pp-btn-big')
      : h('span', { class: 'pp-badge-ok' }, [icon(ICONS.ok), 'À jour']),
  ]);

  return {
    nodes: [
      h('div', {}, [
        h('h2', { class: 'pp-h2', text: 'Écran' }),
        h('p', { class: 'pp-lead', text: 'Ce qui s’affiche autour de la maison, et la qualité de la 3D.' }),
      ]),
      h('div', { class: 'pp-settings' }, [
        setting(
          'Assombrir la nuit',
          'Voile sombre pendant le dodo, pour ne pas éclairer la pièce.',
          range({
            min: 0, max: 80, step: 5, value: Math.round(d.nightDim * 100), label: 'Assombrissement de nuit',
            format: (x) => `${x} %`, ends: ['Aucun', 'Très sombre'],
            onCommit: (x) => set({ nightDim: x / 100 }),
          }),
          true,
        ),
        setting('Heure en chiffres', '«\u00a019:42\u00a0» sous les aiguilles de l’horloge.', toggle(d.showDigital, (on) => set({ showDigital: on }), 'Heure en chiffres', { showLabel: false })),
        setting('Minutes pour apprendre', '5, 10, 15… autour du cadran (masque les pictos de l’anneau).', toggle(d.showMinuteNumbers, (on) => set({ showMinuteNumbers: on }), 'Minutes pour apprendre', { showLabel: false })),
        setting('Qualité de la 3D', null, quality, true),
      ]),
      versionCard,
    ],
  };
}
