// Planche-contact des scènes clés de la journée (une capture par heure clé, puis une planche).
// Usage : node scripts/shots.mjs [url_de_base] [dossier]
//   url_de_base : serveur Vite ou preview (défaut http://localhost:5173)
//   dossier     : défaut shots/planche
// Produit <dossier>/<heure>-<activité>.png et <dossier>/planche.png.
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const base = process.argv[2] ?? 'http://localhost:5173';
const dir = process.argv[3] ?? 'shots/planche';
mkdirSync(dir, { recursive: true });

const SCENES = [
  ['2027-01-11T06:30', 'Lundi 06:30'],
  ['2027-01-11T07:05', 'Lundi 07:05'],
  ['2027-01-11T07:20', 'Lundi 07:20'],
  ['2027-01-11T07:50', 'Lundi 07:50'],
  ['2027-01-11T10:05', 'Lundi 10:05'],
  ['2027-01-11T11:00', 'Lundi 11:00'],
  ['2027-01-11T12:30', 'Lundi 12:30'],
  ['2027-01-11T16:45', 'Lundi 16:45'],
  ['2027-01-11T17:30', 'Lundi 17:30'],
  ['2027-01-11T18:30', 'Lundi 18:30'],
  ['2027-01-11T19:15', 'Lundi 19:15'],
  ['2027-01-11T19:50', 'Lundi 19:50'],
  ['2027-01-11T20:05', 'Lundi 20:05'],
  ['2027-01-11T20:20', 'Lundi 20:20'],
  ['2027-01-11T23:00', 'Lundi 23:00'],
  ['2027-01-13T12:15', 'Mercredi 12:15'],
  ['2027-01-13T13:17', 'Mercredi 13:17'],
  ['2027-01-13T13:31', 'Mercredi 13:31'],
  ['2027-01-13T14:30', 'Mercredi 14:30'],
  ['2027-01-17T09:45', 'Dimanche 09:45'],
  ['2027-01-17T12:30', 'Dimanche 12:30'],
];

const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const files = new Array(SCENES.length);
/** Capture les scènes de la file, l'une après l'autre ; trois pages se partagent la file. */
let suivante = 0;
async function capture() {
  const page = await browser.newPage({ viewport: { width: 1180, height: 820 }, timezoneId: 'Europe/Paris', locale: 'fr-FR' });
  while (suivante < SCENES.length) {
    const i = suivante++;
    const [at, label] = SCENES[i];
    await page.goto(`${base}/?test=1&snap=1&freeze=1&at=${at}`);
    await page.waitForFunction(() => window.__horloge?.ready === true, null, { timeout: 60_000 });
    await page.waitForTimeout(1500);
    const st = await page.evaluate(() => window.__horloge.getState());
    const file = `${dir}/${at.replace(/[:]/g, '')}-${st.activity}.png`;
    await page.screenshot({ path: file });
    files[i] = { file, label: `${label} · ${st.activity}` };
    console.log(`${label} → ${st.activity} (${st.world.anchor})`);
  }
  await page.close();
}
await Promise.all([capture(), capture(), capture()]);

// Planche : une page HTML qui assemble les captures, capturée à son tour.
const cols = 4;
const cellW = 420;
const cellH = Math.round((cellW * 820) / 1180);
const cells = files
  .map(({ file, label }) => {
    const b64 = readFileSync(resolve(file)).toString('base64');
    return `<figure><img src="data:image/png;base64,${b64}"><figcaption>${label}</figcaption></figure>`;
  })
  .join('');
const page = await browser.newPage();
const html = `<!doctype html><meta charset="utf-8"><style>
  body{margin:0;padding:16px;background:#F6EEE3;font:600 15px system-ui;color:#3b3550}
  main{display:grid;grid-template-columns:repeat(${cols},${cellW}px);gap:12px}
  figure{margin:0} img{width:${cellW}px;height:${cellH}px;border-radius:10px;display:block}
  figcaption{padding:4px 2px}
</style><main>${cells}</main>`;
const rows = Math.ceil(files.length / cols);
await page.setViewportSize({ width: cols * (cellW + 12) + 20, height: rows * (cellH + 40) + 30 });
await page.setContent(html);
await page.screenshot({ path: `${dir}/planche.png`, fullPage: true });
await browser.close();
console.log(`planche : ${dir}/planche.png`);
