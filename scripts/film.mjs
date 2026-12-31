// Film d'une scène : N images à intervalle régulier, assemblées sur UNE seule planche légendée
// (clip joué, étape de transition, heure). Pratique pour relire un geste ou une mise en scène entière.
//
// Usage : node scripts/film.mjs "<url>" <sortie.png> [nombre=12] [intervalle_ms=2000] [zoom=0] [LxH=1180x820]
//   Variable TOUCHE=<ms> : touche le lapin une fois à cet instant (réaction au toucher en plein geste).
//   zoom : 0 = image entière ; 1 = cadrage serré sur le lapin (carré) ; 2 = encore plus serré.
//
// Le rechargement à chaud de Vite est neutralisé : modifier un fichier pendant la prise ne relance pas la page.
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { chromium } from '@playwright/test';

const [url, out, n = '12', every = '2000', zoom = '0', size = '1180x820'] = process.argv.slice(2);
if (!url || !out) {
  console.error('Usage : node scripts/film.mjs "<url>" <sortie.png> [nombre] [intervalle_ms] [zoom 0|1|2] [LxH]');
  process.exit(1);
}
const [w, h] = size.split('x').map(Number);
mkdirSync(dirname(out), { recursive: true });

const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: w, height: h }, timezoneId: 'Europe/Paris', locale: 'fr-FR' });
await page.routeWebSocket(/.*/, () => {});
const errors = [];
page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(`[error] ${m.text()}`);
});
await page.goto(url, { waitUntil: 'load' });
await page.waitForFunction(() => window.__horloge?.ready === true, null, { timeout: 60_000 });
await page.waitForTimeout(400);

const cells = [];
const t0 = Date.now();
const toucheA = process.env.TOUCHE ? Number(process.env.TOUCHE) : null;
let touche = false;
for (let i = 0; i < Number(n); i++) {
  const wait = t0 + i * Number(every) - Date.now();
  if (wait > 0) await page.waitForTimeout(wait);
  const { st, at } = await page.evaluate(() => ({
    st: window.__horloge.getState(),
    at: window.__horloge.bunnyOnScreen(),
  }));
  if (toucheA !== null && !touche && Date.now() - t0 >= toucheA && at) {
    touche = true;
    console.log('(touché)', await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName, at));
    await page.mouse.click(at.x, at.y);
  }
  let clip;
  if (Number(zoom) > 0 && at) {
    const side = Math.min(w, h, Number(zoom) === 1 ? 560 : 380);
    clip = {
      x: Math.max(0, Math.min(w - side, at.x - side / 2)),
      y: Math.max(0, Math.min(h - side, at.y - side / 2)),
      width: side,
      height: side,
    };
  }
  const png = (await page.screenshot({ clip })).toString('base64');
  const s = (Date.now() - t0) / 1000;
  const label = `${s.toFixed(1)} s · ${st.world.clip}${st.world.step ? ` · ${st.world.step}` : ''}`;
  cells.push(`<figure><img src="data:image/png;base64,${png}"><figcaption>${label}</figcaption></figure>`);
  console.log(label);
}

await page.close();
const cols = 4;
const sheet = await browser.newPage({ viewport: { width: 1520, height: 400 } });
await sheet.setContent(`<style>
  body{margin:8px;background:#fff;font:600 15px system-ui;display:grid;grid-template-columns:repeat(${cols},1fr);gap:8px}
  figure{margin:0} img{width:100%;display:block;border-radius:6px} figcaption{padding:2px 4px 4px;color:#222}
</style>${cells.join('')}`);
await sheet.screenshot({ path: out, fullPage: true });
console.log(`film : ${out}`);
if (errors.length) console.log(errors.slice(0, 10).join('\n'));
await browser.close();
