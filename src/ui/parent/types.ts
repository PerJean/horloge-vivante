import type { Calendrier } from '../../app/Calendrier';
import type { Config } from '../../core/schedule/types';

/** Onglets de l'écran parent (aussi utilisés par ?tab= dans la vitrine). */
export const PARENT_TABS = ['planning', 'voix', 'lapin', 'ecran', 'tester', 'sauvegarde', 'diagnostic'] as const;
export type ParentTab = (typeof PARENT_TABS)[number];

export function isParentTab(x: unknown): x is ParentTab {
  return typeof x === 'string' && (PARENT_TABS as readonly string[]).includes(x);
}

/** Une voix de synthèse telle que l'app la présente au panneau. */
export interface VoiceChoice {
  uri: string;
  name: string;
  lang: string;
}

/** Une entrée du journal (les 200 derniers événements). */
export interface LogEntry {
  /** Horodatage : ISO, ou millisecondes depuis l'époque. */
  t: string | number;
  msg: string;
  level?: 'info' | 'warn' | 'error';
}

/**
 * État de l'app pour l'onglet Diagnostic. Fourni par l'app (fonction `diagnostics()`).
 * Tout est facultatif sauf l'essentiel : un champ inconnu s'affiche « — ».
 */
export interface DiagnosticInfo {
  /** Lancée comme app installée (display-mode standalone ou navigator.standalone). */
  standalone: boolean;
  /** Verrou d'écran (Wake Lock). */
  wakeLock: { supported: boolean; active: boolean };
  /** Voix françaises disponibles (nom, langue, locale ou réseau). */
  frenchVoices: { name: string; lang: string; local: boolean }[];
  /** Voix bloquée par le navigateur (attend un toucher). */
  voiceBlocked?: boolean;
  /** Service worker prêt : l'app marche sans réseau. */
  offlineReady: boolean;
  /** Version de l'app (__APP_VERSION__). */
  version: string;
  /** Version ou état du service worker, si connu. */
  serviceWorker?: string | null;
  /** navigator.storage.persisted() ; null = inconnu. */
  persistentStorage: boolean | null;
  online?: boolean;
  /** Intl.DateTimeFormat().resolvedOptions().timeZone */
  timeZone: string;
  /** Images par seconde réelles (moyenne récente). */
  fps: number | null;
  /** renderer.info de three.js. */
  renderer: { calls: number; triangles: number; geometries: number; textures: number } | null;
  /** performance.memory (Chrome seulement), en Mo. */
  memory: { usedMB: number; totalMB?: number; limitMB?: number } | null;
  /** Temps depuis le démarrage de la page, en millisecondes. */
  uptimeMs: number;
  /** Dernier redémarrage doux de la 3D (ISO), si connu. */
  lastSoftRestart?: string | null;
  /** Journal : les 200 derniers événements, du plus ancien au plus récent. */
  log: LogEntry[];
}

/** Ce que l'app fournit au panneau parent. */
export interface ParentDeps {
  /** Configuration enregistrée actuelle. */
  getConfig(): Config;
  /** Enregistre (storage.saveConfig) ET applique la configuration à l'app. */
  saveConfig(c: Config): void;
  /** « Tester une heure » : simuler l'horloge à `date`, à la vitesse `speed` (1 ou 60). */
  onPreview(date: Date, speed: number): void;
  /** Fin de l'aperçu : revenir à l'heure réelle. */
  onPreviewEnd(): void;
  /** Le panneau (ou la barrière) vient de se fermer : reprendre la 3D, compter comme un toucher. */
  onClose(): void;
  /** État de l'app pour l'onglet Diagnostic (appelé toutes les 2 s tant que l'onglet est affiché). */
  diagnostics(): DiagnosticInfo;
  /** Dire `text` avec la voix `voiceURI` (null = meilleure voix française), au volume et à la vitesse réglés. */
  testVoice(text: string, voiceURI: string | null): void;
  /** Voix disponibles (toutes langues : le panneau met le français en premier). */
  listVoices(): VoiceChoice[];
  /** Applique la mise à jour en attente (updateSW(true)). */
  restartWithUpdate(): void;
  /** Une nouvelle version attend un redémarrage. */
  updateAvailable(): boolean;
  /** Version affichée. */
  version: string;
  /**
   * Facultatif : annule la dernière sauvegarde (storage.restorePrevious), applique et renvoie
   * la configuration restaurée, ou null s'il n'y a rien à restaurer.
   * Absent : le panneau passe par localStorage (restorePrevious + loadConfig) puis saveConfig.
   */
  restorePrevious?(): Config | null;
  /** Calendrier externe (src/app/Calendrier.ts). Absent : la carte n'est pas montrée. */
  calendrier?: Pick<Calendrier, 'etat' | 'enregistrer' | 'actualiser'>;
}

export interface ParentPanelOptions {
  /** Onglet ouvert au départ (défaut : planning). */
  tab?: ParentTab;
  /** Sous-partie de l'onglet Planning ouverte au départ. */
  planningView?: PlanningView;
  /** Ne pas montrer la barrière enfants (dev, tests). */
  skipGate?: boolean;
  /** Horloge (tests et vitrine). Défaut : () => new Date(). */
  now?: () => Date;
  /** Délai d'inactivité avant fermeture automatique (défaut 5 min). */
  idleMs?: number;
}

export type PlanningView = 'modeles' | 'semaine' | 'sorties' | 'exceptions';

export interface ParentPanelHandle {
  close(): void;
}
