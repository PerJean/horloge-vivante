import { expect, test, type Page } from '@playwright/test';

/**
 * Tests de bout en bout sur la version construite : à chaque heure clé, le lapin est dans la bonne
 * pièce, sur la bonne ancre, en train de faire la bonne activité. Les captures sont jointes au
 * rapport (pour les relire), pas comparées au pixel : le rendu logiciel varie un peu d'une machine à
 * l'autre.
 */

interface WorldState {
  activity: string | null;
  anchor: string | null;
  room: string | null;
  moving: boolean;
  clip: string | null;
  shot: string | null;
}
interface AppState {
  now: string;
  activity: string | null;
  next: string | null;
  world: WorldState;
}

async function open(page: Page, query: string): Promise<AppState> {
  await page.goto(`/?test=1&${query}`);
  await page.waitForFunction(() => window.__horloge?.ready === true, null, { timeout: 60_000 });
  return state(page);
}

function state(page: Page): Promise<AppState> {
  return page.evaluate(() => (window.__horloge as unknown as { getState(): AppState }).getState());
}

const CASES: [at: string, activity: string, anchor: string, room: string][] = [
  ['2027-01-11T06:30', 'dormir', 'ch.dodo', 'chambre'],
  ['2027-01-11T07:20', 'petit_dej', 'cui.chaise', 'cuisine'],
  ['2027-01-11T07:50', 'habiller', 'ch.armoire', 'chambre'],
  ['2027-01-11T10:05', 'ecole', 'eco.cour', 'ecole_cour'],
  ['2027-01-11T11:00', 'ecole', 'eco.pupitre', 'ecole_classe'],
  ['2027-01-11T12:30', 'cantine', 'eco.cantine', 'ecole_cantine'],
  ['2027-01-11T16:45', 'gouter', 'cui.chaise', 'cuisine'],
  ['2027-01-11T17:30', 'jouer', 'sal.tapis', 'salon'],
  ['2027-01-11T18:30', 'lire', 'sal.fauteuil', 'salon'],
  ['2027-01-11T19:15', 'diner', 'cui.chaise', 'cuisine'],
  ['2027-01-11T19:50', 'pyjama', 'ch.armoire', 'chambre'],
  ['2027-01-11T20:05', 'dents', 'sdb.lavabo', 'sdb'],
  ['2027-01-11T20:20', 'histoire', 'ch.lit_assis', 'chambre'],
  ['2027-01-11T23:00', 'dormir', 'ch.dodo', 'chambre'],
  ['2027-01-13T12:15', 'dejeuner', 'cui.chaise', 'cuisine'],
  ['2027-01-13T14:30', 'jouer_dehors', 'jar.balancoire', 'jardin'],
  ['2027-01-13T13:17', 'jouer_dehors', 'jar.potager', 'jardin'],
  ['2027-01-17T09:45', 'eglise', 'egl.banc', 'eglise'],
];

test.describe('le lapin au bon endroit', () => {
  for (const [at, act, anchor, room] of CASES) {
    test(`${at} → ${act}`, async ({ page }, info) => {
      const s = await open(page, `snap=1&freeze=1&at=${at}`);
      expect(s.activity).toBe(act);
      expect(s.world.activity).toBe(act);
      expect(s.world.anchor).toBe(anchor);
      expect(s.world.room).toBe(room);
      expect(s.world.moving).toBe(false);
      await info.attach(`${at}-${act}`, { body: await page.screenshot(), contentType: 'image/png' });
    });
  }
});

/** Activités en option, absentes du planning par défaut : on les force. */
const OPTIONS: [at: string, activity: string, anchor: string, room: string, shot: string][] = [
  ['2027-01-11T17:30', 'bain', 'sdb.bain', 'sdb', 'SDB_BAIN'],
  ['2027-01-13T13:30', 'sieste', 'ch.dodo', 'chambre', 'SIESTE'],
];

test.describe('activités en option', () => {
  for (const [at, act, anchor, room, shot] of OPTIONS) {
    test(act, async ({ page }, info) => {
      const s = await open(page, `snap=1&freeze=1&at=${at}&activity=${act}`);
      expect(s.world).toMatchObject({ activity: act, anchor, room, shot, moving: false });
      await info.attach(act, { body: await page.screenshot(), contentType: 'image/png' });
    });
  }
});

test('le soir, l’interface montre l’activité et la suivante', async ({ page }) => {
  await open(page, 'snap=1&freeze=1&at=2027-01-11T20:05');
  await expect(page.locator('#hud')).toContainText('Dents');
  await expect(page.locator('#hud')).toContainText('Histoire');
});

test('du réveil au petit-déjeuner : il marche jusqu’à la table', async ({ page }) => {
  test.setTimeout(120_000);
  await open(page, 'at=2027-01-11T07:14:52');
  expect((await state(page)).world.activity).toBe('reveil');
  await page.waitForFunction(
    () => {
      const s = (window.__horloge as unknown as { getState(): AppState }).getState();
      return s.world.moving;
    },
    null,
    { timeout: 30_000 },
  );
  await page.waitForFunction(
    () => {
      const s = (window.__horloge as unknown as { getState(): AppState }).getState();
      return s.world.activity === 'petit_dej' && !s.world.moving;
    },
    null,
    { timeout: 60_000 },
  );
  const s = await state(page);
  expect(s.world.anchor).toBe('cui.chaise');
});

test('toucher le lapin le fait rire', async ({ page }) => {
  await open(page, 'snap=1&freeze=1&at=2027-01-11T17:30');
  const box = await page.locator('#scene').boundingBox();
  if (!box) throw new Error('canvas absent');
  const p = await page.evaluate(() => (window.__horloge as unknown as { bunnyOnScreen(): { x: number; y: number } }).bunnyOnScreen());
  await page.mouse.click(box.x + p.x, box.y + p.y);
  const s = await state(page);
  expect(s.world.clip ?? '').toMatch(/^laugh/);
});

test('fonctionne hors-ligne après une première visite', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'paysage', 'une seule fois suffit');
  await open(page, 'snap=1&at=2027-01-11T20:05');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForFunction(() => window.__horloge?.ready === true, null, { timeout: 60_000 });
  await context.setOffline(true);
  await page.reload();
  await page.waitForFunction(() => window.__horloge?.ready === true, null, { timeout: 60_000 });
  const s = await state(page);
  expect(s.world.anchor).toBe('sdb.lavabo');
  await context.setOffline(false);
});
