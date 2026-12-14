// Séquence de captures (transitions du lapin) : node scripts/seq.mjs "<url>" <préfixe> <nombre> <intervalle_ms>
import { chromium } from '@playwright/test';
const [url, prefix, n = '8', every = '3000', w = '1180', h = '820'] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, timezoneId: 'Europe/Paris' });
const errors = [];
page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`[error] ${m.text()}`); });
await page.goto(url, { waitUntil: 'load' });
await page.waitForFunction(() => window.__horloge?.ready === true, null, { timeout: 30000 });
for (let i = 0; i < +n; i++) {
  const st = await page.evaluate(() => { const s = window.__horloge.getState(); return { now: s.now, act: s.activity, w: s.world, fps: Math.round(s.fps) }; });
  console.log(i, JSON.stringify(st));
  await page.screenshot({ path: `${prefix}-${String(i).padStart(2, '0')}.png` });
  await page.waitForTimeout(+every);
}
console.log(errors.slice(0, 20).join('\n'));
await browser.close();
