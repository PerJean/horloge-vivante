// Tous les tests tournent dans le fuseau de la famille, pour que les changements d'heure soient testés pour de vrai.
process.env.TZ = 'Europe/Paris';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    setupFiles: ['tests/unit/setup.ts'],
  },
});
