import { registerSW } from 'virtual:pwa-register';

/**
 * Service worker (vite-plugin-pwa, Workbox) : tout est précaché, l'app marche 100 % hors-ligne.
 *
 * Mises à jour : JAMAIS de rechargement automatique pendant que l'horloge tourne (après un
 * rechargement, la voix exige un nouveau toucher). Donc :
 *  - nouvelle version trouvée AVANT le premier toucher de « Touchez pour commencer »
 *    (démarrage à froid) → on l'applique tout de suite, c'est invisible ;
 *  - APRÈS → on la garde en attente : pastille dans l'écran parent, bouton « Redémarrer avec la
 *    nouvelle version » (`applyUpdate()`).
 * Vérification au démarrage, puis toutes les 6 h si l'appareil est en ligne.
 * En développement (`vite`), l'enregistrement ne fait rien.
 */

export interface PwaState {
  supported: boolean;
  registered: boolean;
  /** Tous les fichiers sont en cache : l'app marche sans réseau. */
  offlineReady: boolean;
  /** Une nouvelle version attend (pastille de l'écran parent). */
  updateReady: boolean;
  /** Adresse du script du service worker. */
  swUrl: string | null;
  lastCheck: number | null;
  error: string | null;
}

export interface PwaController {
  state(): PwaState;
  onChange(cb: (s: PwaState) => void): () => void;
  /** Recharge avec la nouvelle version (bouton de l'écran parent). */
  applyUpdate(): Promise<void>;
  /** Vérifie tout de suite s'il existe une nouvelle version. */
  checkForUpdate(): Promise<void>;
}

export interface PwaOptions {
  /** true dès que « Touchez pour commencer » a été touché. */
  hasStarted(): boolean;
  log?(msg: string): void;
  /** Intervalle de vérification (défaut 6 h). */
  updateIntervalMs?: number;
}

export function setupPwa(opts: PwaOptions): PwaController {
  const log = opts.log ?? (() => {});
  const listeners = new Set<(s: PwaState) => void>();
  let st: PwaState = {
    supported: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
    registered: false,
    offlineReady: false,
    updateReady: false,
    swUrl: null,
    lastCheck: null,
    error: null,
  };
  const patch = (p: Partial<PwaState>) => {
    st = { ...st, ...p };
    for (const cb of [...listeners]) cb({ ...st });
  };
  let registration: ServiceWorkerRegistration | undefined;
  let timer: ReturnType<typeof setInterval> | null = null;

  const check = async (): Promise<void> => {
    if (!registration || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
    try {
      await registration.update();
      patch({ lastCheck: Date.now() });
    } catch (err) {
      log(`pwa : vérification impossible (${err instanceof Error ? err.message : String(err)})`);
    }
  };

  const updateSW = st.supported
    ? registerSW({
        immediate: true,
        onOfflineReady() {
          log('pwa : prêt hors-ligne');
          patch({ offlineReady: true });
        },
        onNeedRefresh() {
          if (!opts.hasStarted()) {
            // Démarrage à froid : personne n'a encore touché l'écran, on peut recharger sans rien perdre.
            log('pwa : nouvelle version, application immédiate (démarrage à froid)');
            void updateSW(true);
          } else {
            log('pwa : nouvelle version en attente');
            patch({ updateReady: true });
          }
        },
        onRegisteredSW(swUrl, reg) {
          registration = reg;
          patch({ registered: true, swUrl });
          // Si le service worker contrôle déjà la page, l'app est prête hors-ligne.
          if (navigator.serviceWorker?.controller) patch({ offlineReady: true });
          void check();
          if (!timer) timer = setInterval(() => void check(), opts.updateIntervalMs ?? 6 * 3_600_000);
        },
        onRegisterError(err: unknown) {
          const msg = err instanceof Error ? err.message : String(err);
          log(`pwa : erreur d'enregistrement (${msg})`);
          patch({ error: msg });
        },
      })
    : async () => {};

  return {
    state: () => ({ ...st }),
    onChange(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    applyUpdate: () => updateSW(true),
    checkForUpdate: check,
  };
}
