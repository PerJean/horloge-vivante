import { defineConfig, devices } from '@playwright/test';

/**
 * Tests de bout en bout sur la version construite (build + preview).
 * WebGL logiciel (SwiftShader) : les captures sont comparées avec une tolérance.
 */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.02 } },
  // Chaque test ouvre sa propre page : 4 à la fois en local (le rendu logiciel est gourmand), 2 ailleurs.
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173',
    timezoneId: 'Europe/Paris',
    locale: 'fr-FR',
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
  },
  projects: [
    { name: 'paysage', use: { ...devices['Desktop Chrome'], viewport: { width: 1180, height: 820 } } },
    { name: 'portrait', use: { ...devices['Desktop Chrome'], viewport: { width: 820, height: 1180 } } },
  ],
  webServer: {
    command: 'npx vite build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
