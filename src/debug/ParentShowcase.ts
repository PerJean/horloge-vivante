/**
 * Vitrine de l'écran parent (parent-dev.html) : dépendances factices, config en mémoire.
 * Paramètres : voir parent-dev.html (?tab=…, ?gate=1, ?sheet=…, ?banner=1…).
 */
import { defaultConfig } from '../core/schedule/defaults';
import type { Config } from '../core/schedule/types';
import type { EtatCalendrier } from '../app/Calendrier';
import { sortiesDuCalendrier, type Evenement } from '../core/schedule/calendrier';
import { formatHHMM } from '../core/time/civil';
import { buildExport } from '../ui/parent/backup';
import { previewLabel } from '../ui/parent/format';
import { isParentTab, openParentPanel, showPreviewBanner, type DiagnosticInfo, type LogEntry, type ParentDeps, type VoiceChoice } from '../ui/parent/ParentPanel';
import { forcePictoDots } from '../ui/parent/picto';
import type { PlanningView } from '../ui/parent/types';

const q = new URLSearchParams(location.search);
const app = document.getElementById('app') as HTMLElement;

/** Heure de la vitrine : ?now=2026-12-14T19:30 (locale), sinon l'heure réelle. */
function parseNow(): () => Date {
  const s = q.get('now');
  const m = s ? /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(s) : null;
  if (!m) return () => new Date();
  const fixed = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  return () => new Date(fixed.getTime());
}
const now = parseNow();
if (q.get('pictos') === '0') forcePictoDots(true);

// --- Faux état de l'app
let config: Config = { ...defaultConfig(), updatedAt: new Date(2026, 11, 10, 21, 4).toISOString() };
let previous: Config | null = null;
if (q.get('exc') === '1') {
  config.planning.exceptions = [
    { from: '2026-12-19', to: '2027-01-03', template: 'vacances', label: 'Vacances de Noël' },
    { from: '2026-10-17', to: '2026-11-01', template: 'vacances', label: 'Toussaint' },
    { from: '2027-02-13', to: '2027-03-01', template: 'vacances', label: 'Vacances d’hiver' },
  ];
  config.planning.sorties = [
    { id: 's1', genre: 'courses', de: '2026-12-12T10:00', a: '2026-12-12T11:30' },
    { id: 's2', genre: 'docteur', de: '2026-12-16T14:00', a: '2026-12-16T15:00' },
    { id: 's3', genre: 'vacances', mot: 'La mer', de: '2027-02-13T09:00', a: '2027-02-20T18:00' },
  ];
}
const t0 = Date.now() - (3 * 86_400_000 + 4 * 3_600_000 + 12 * 60_000);
const log: LogEntry[] = [];
function addLog(msg: string, level?: LogEntry['level']): void {
  log.push({ t: Date.now(), msg, ...(level ? { level } : {}) });
  if (log.length > 200) log.shift();
}
// Journal factice (le plus ancien d'abord).
const base = new Date(2026, 11, 13, 6, 58).getTime();
const fakeLog: [number, string, LogEntry['level']?][] = [
  [0, 'Démarrage à froid, version 0.1.0+dev'],
  [1, 'Voix française choisie : Amélie (fr-FR, locale)'],
  [2, 'Wake Lock acquis'],
  [120, 'activity:change reveil (tick)'],
  [121, 'Annonce : « Bonjour ! C’est l’heure de se réveiller. »'],
  [135, 'activity:change petit_dej (tick)'],
  [402, 'Wake Lock perdu (visibilitychange)', 'warn'],
  [403, 'Wake Lock acquis'],
  [650, 'Contexte WebGL perdu', 'error'],
  [651, 'Contexte WebGL restauré, scène reconstruite'],
  [1202, 'Redémarrage doux de la 3D (03:00)'],
];
for (const [min, msg, level] of fakeLog) log.push({ t: base + min * 60_000, msg, ...(level ? { level } : {}) });

const voices: VoiceChoice[] =
  q.get('novoice') === '1'
    ? [
        { uri: 'en-gb-daniel', name: 'Daniel', lang: 'en-GB' },
        { uri: 'en-us-samantha', name: 'Samantha', lang: 'en-US' },
      ]
    : [
        { uri: 'fr-fr-amelie', name: 'Amélie', lang: 'fr-FR' },
        { uri: 'fr-fr-thomas', name: 'Thomas', lang: 'fr-FR' },
        { uri: 'fr-fr-audrey-premium', name: 'Audrey (premium)', lang: 'fr-FR' },
        { uri: 'fr-ca-amelie', name: 'Amélie', lang: 'fr-CA' },
        { uri: 'en-gb-daniel', name: 'Daniel', lang: 'en-GB' },
        { uri: 'de-de-anna', name: 'Anna', lang: 'de-DE' },
      ];

function diagnostics(): DiagnosticInfo {
  const fr = voices.filter((v) => v.lang.startsWith('fr'));
  return {
    standalone: false,
    wakeLock: { supported: true, active: true },
    frenchVoices: fr.map((v) => ({ name: v.name, lang: v.lang, local: true })),
    voiceBlocked: false,
    offlineReady: true,
    version: '0.1.0+dev',
    serviceWorker: 'actif (0.1.0+dev)',
    persistentStorage: true,
    online: navigator.onLine,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    fps: 23.7 + Math.random(),
    renderer: { calls: 74, triangles: 61_480, geometries: 48, textures: 3 },
    memory: { usedMB: 86.4, limitMB: 2048 },
    uptimeMs: Date.now() - t0,
    lastSoftRestart: new Date(2026, 11, 14, 3, 0).toISOString(),
    log: [...log],
  };
}

// --- Fond : une fausse scène, pour voir le panneau par-dessus et pouvoir le rouvrir.
const backdrop = document.createElement('div');
backdrop.className = 'pp-demo-back';
const backTitle = document.createElement('p');
const backTime = document.createElement('p');
const openBtn = document.createElement('button');
openBtn.type = 'button';
openBtn.textContent = 'Ouvrir l’écran parent';
backdrop.append(backTitle, backTime, openBtn);
app.append(backdrop);
const style = document.createElement('style');
style.textContent = `.pp-demo-back{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;
background:radial-gradient(circle at 50% 40%,#fff8ee,#e9dcc8);color:#3a3a4a;font:500 22px Fredoka,system-ui,sans-serif;text-align:center}
.pp-demo-back p{margin:0}.pp-demo-back button{font:600 22px Fredoka,system-ui,sans-serif;min-height:64px;padding:0 28px;border-radius:999px;border:2px solid #d8c9b6;background:#fff;color:#3a3a4a}`;
document.head.append(style);
let simText = '';
setInterval(() => {
  backTitle.textContent = `Horloge vivante (scène factice) — ${config.bunnyName}`;
  backTime.textContent = simText || `Heure réelle : ${formatHHMM(now())}`;
}, 500);

let previewStart = 0;
let previewDate: Date | null = null;
let previewSpeed = 1;
setInterval(() => {
  if (!previewDate) return;
  const sim = new Date(previewDate.getTime() + (Date.now() - previewStart) * previewSpeed);
  simText = `Aperçu simulé : ${previewLabel(sim)} (×${previewSpeed})`;
}, 250);

let cal: EtatCalendrier = { reglages: null, sorties: [], ignores: [], lu: null, erreur: null };
if (q.get('cal') === '1') {
  const evt = (titre: string, de: string, a: string, journee = false): Evenement => ({ titre, de: new Date(de), a: new Date(a), journee });
  cal = {
    ...cal,
    reglages: { url: 'https://maison.exemple.fr', cle: 'fausse', calendriers: ['calendar.famille'], tout: false },
    lu: now(),
    ...sortiesDuCalendrier([
      evt('Piscine', '2026-12-16T10:00', '2026-12-16T11:30'),
      evt('Rdv dentiste', '2026-12-18T17:00', '2026-12-18T18:00'),
      evt('Réunion', '2026-12-17T09:00', '2026-12-17T10:00'),
      evt('Vacances de Noël', '2026-12-19T00:00', '2027-01-04T00:00', true),
      evt('Week-end chez mamie', '2026-12-26T00:00', '2026-12-28T00:00', true),
    ], false),
  };
}

const deps: ParentDeps = {
  getConfig: () => structuredClone(config),
  saveConfig: (c) => {
    previous = config;
    config = { ...structuredClone(c), updatedAt: new Date().toISOString() };
    addLog('Configuration enregistrée');
    console.info('[vitrine] saveConfig', config);
  },
  onPreview: (date, speed) => {
    previewDate = date;
    previewSpeed = speed;
    previewStart = Date.now();
    addLog(`Aperçu ${previewLabel(date)} ×${speed}`);
  },
  onPreviewEnd: () => {
    previewDate = null;
    simText = '';
    addLog('Fin de l’aperçu');
  },
  onClose: () => {
    addLog('Écran parent fermé');
    console.info('[vitrine] onClose');
  },
  diagnostics,
  testVoice: (text, uri) => {
    console.info('[vitrine] testVoice', uri, text);
    addLog(`Test de voix (${uri ?? 'automatique'}) : ${text}`);
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'fr-FR';
      u.rate = config.voice.rate;
      u.volume = config.voice.volume;
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    } catch {
      /* pas de synthèse vocale ici */
    }
  },
  listVoices: () => voices,
  restartWithUpdate: () => {
    addLog('Redémarrage avec la nouvelle version demandé');
    location.reload();
  },
  updateAvailable: () => q.get('update') === '1',
  version: '0.1.0+dev',
  // ?cal=1 : calendrier déjà relié. Sinon, le formulaire ; la connexion, elle, est réelle.
  calendrier: {
    etat: () => cal,
    enregistrer: async (r) => void (cal = { ...cal, reglages: r }),
    actualiser: async () => void (cal = { ...cal, lu: now() }),
  },
  restorePrevious: () => {
    if (!previous) return null;
    const c = previous;
    previous = config;
    config = c;
    return structuredClone(c);
  },
};

const tabParam = q.get('tab');
const viewParam = q.get('view');
const gate = q.get('gate');

function open(): void {
  openParentPanel(app, deps, {
    ...(isParentTab(tabParam) ? { tab: tabParam } : {}),
    ...(viewParam === 'modeles' || viewParam === 'semaine' || viewParam === 'sorties' || viewParam === 'exceptions' ? { planningView: viewParam as PlanningView } : {}),
    skipGate: !gate,
    now,
    ...(q.get('idle') ? { idleMs: Number(q.get('idle')) } : {}),
  });
}
openBtn.addEventListener('click', open);

// --- Mises en situation pour les captures
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
function click(sel: string, text?: string): boolean {
  const els = [...document.querySelectorAll<HTMLElement>(sel)];
  const el = text ? els.find((e) => e.textContent?.includes(text)) : els[0];
  el?.click();
  return Boolean(el);
}
function clickLabel(label: string): boolean {
  const el = document.querySelector<HTMLElement>(`[aria-label="${label}"]`);
  el?.click();
  return Boolean(el);
}

async function stage(): Promise<void> {
  if (q.get('banner') === '1') {
    deps.onPreview(new Date(2026, 11, 16, 12, 0), 60);
    showPreviewBanner(app, { date: new Date(2026, 11, 16, 12, 0), speed: 60, onEnd: deps.onPreviewEnd });
    return;
  }
  open();
  await sleep(50);
  if (gate === 'pause') {
    for (let i = 0; i < 2; i++) {
      clickLabel('1');
      clickLabel('Valider');
      await sleep(30);
    }
  }
  if (q.get('dirty') === '1') {
    document.querySelectorAll<HTMLInputElement>('.pp-slot .pp-switch-input')[0]?.click();
    await sleep(30);
  }
  if (q.get('error') === '1') {
    // Met la 3e activité à la même heure que la 2e : conflit.
    const times = document.querySelectorAll<HTMLElement>('.pp-slot .pp-time');
    const target = times[1]?.textContent ?? '07:15';
    times[2]?.click();
    await sleep(30);
    const [hh, mm] = target.split(':').map(Number);
    clickLabel(`${hh ?? 7} h`);
    clickLabel(`${mm ?? 15} minutes`);
    click('.pp-sheet-actions .pp-btn-primary');
    await sleep(30);
  }
  switch (q.get('sheet')) {
    case 'activite':
      click('.pp-act');
      break;
    case 'heure':
      if (!click('.pp-time-pick')) click('.pp-slot .pp-time');
      break;
    case 'copier':
      click('.pp-btn', 'Copier vers');
      await sleep(20);
      document.querySelector<HTMLInputElement>('.pp-check input')?.click();
      break;
    case 'nouveau':
      click('.pp-chip.is-add');
      break;
    case 'reset':
      click('.pp-btn', 'Réinitialiser');
      break;
    case 'fermer':
      document.querySelectorAll<HTMLInputElement>('.pp-slot .pp-switch-input')[0]?.click();
      await sleep(20);
      click('.pp-close');
      break;
    case 'import': {
      const other: Config = structuredClone(config);
      other.bunnyName = 'Pompon';
      other.planning.exceptions.push({ from: '2026-12-19', to: '2027-01-03', template: 'vacances', label: 'Vacances de Noël' });
      click('.pp-btn', 'Coller le texte');
      await sleep(20);
      const area = document.querySelector<HTMLTextAreaElement>('.pp-paste textarea');
      if (area) {
        area.value = buildExport(other, now()).json;
        area.dispatchEvent(new Event('input'));
        click('.pp-paste .pp-btn-primary');
      }
      break;
    }
  }
}

void stage().then(async () => {
  await document.fonts.ready;
  // ?scroll=N : fait défiler le contenu de l'onglet (en-tête collant, bas de page).
  const scroll = Number(q.get('scroll') ?? 0);
  if (scroll > 0) document.querySelector('.pp-content')?.scrollTo(0, scroll);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  window.__ready = true;
});
