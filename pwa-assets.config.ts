import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

/**
 * Icônes de l'application, générées UNE FOIS en local (les PNG sont commités) :
 *   npm run icons      (= pwa-assets-generator)
 * Source : public/icon-source.svg (tête de Lapinou sur un cadran crème).
 * Produit dans public/ : pwa-64x64.png, pwa-192x192.png, pwa-512x512.png,
 * maskable-icon-512x512.png, apple-touch-icon-180x180.png, favicon.ico.
 *
 * Le dessin tient déjà dans la zone sûre des icônes « maskable » (cercle de 40 %) :
 * on réduit donc la marge (10 %, 3 % pour l'icône Apple) et on remplit le fond en crème (#F6EEE3), pas en blanc.
 */
const CREAM = '#F6EEE3';

export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, padding: 0.1, resizeOptions: { background: CREAM } },
    apple: { ...minimal2023Preset.apple, padding: 0.03, resizeOptions: { background: CREAM } },
  },
  images: ['public/icon-source.svg'],
});
