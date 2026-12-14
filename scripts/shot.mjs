// Capture d'écran d'une page (WebGL logiciel) pour vérifier un rendu sans tablette.
// Usage : node scripts/shot.mjs "<url>" <sortie.png> [largeur] [hauteur] [attente_ms]
// La page peut signaler qu'elle est prête avec window.__ready = true (sinon on attend le délai).
import { chromium } from '@playwright/test';

const [url, out, w = '1180', h = '820', wait = '1500'] = process.argv.slice(2);
if (!url || !out) {
  console.error('Usage : node scripts/shot.mjs "<url>" <sortie.png> [largeur] [hauteur] [attente_ms]');
  process.exit(2);
}
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: Number(w), height: Number(h) }, timezoneId: 'Europe/Paris' });
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`);
});
page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
await page.goto(url, { waitUntil: 'load' });
try {
  await page.waitForFunction(() => window.__ready === true || window.__horloge?.ready === true, null, { timeout: 20000 });
} catch {
  /* pas de signal : on attend simplement */
}
await page.waitForTimeout(Number(wait));
await page.screenshot({ path: out });
await browser.close();
if (errors.length) console.log(errors.slice(0, 20).join('\n'));
console.log(`capture : ${out}`);
