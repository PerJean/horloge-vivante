/** Contexte partagé par le panneau parent et ses onglets. */
import type { GenreSortie } from '../../core/activities/sorties';
import type { Config, DayKey, Planning } from '../../core/schedule/types';
import type { CalendrierHA } from '../../system/homeAssistant';
import type { ImportResult } from './backup';
import type { SheetLayer } from './sheets';
import type { ParentDeps, ParentTab, PlanningView } from './types';

/** État d'affichage (ce qui n'est pas la configuration). */
export interface UiState {
  tab: ParentTab;
  planningView: PlanningView;
  /** Modèle de journée affiché dans l'onglet Planning. */
  tplId: string;
  /** Heure du créneau tout juste ajouté (surligné un instant). */
  flashSlot: string | null;
  tester: { day: DayKey; t: string; fast: boolean };
  /** Formulaire « Ajouter une période ». */
  exc: { from: string; to: string; template: string; label: string };
  /** Formulaire « Ajouter une sortie ». */
  sortie: { genre: GenreSortie; mot: string; from: string; to: string; t0: string; t1: string };
  /** Carte « Calendrier Home Assistant ». */
  cal: { edition: boolean; url: string; cle: string; liste: CalendrierHA[] | null; choix: string[]; tout: boolean; occupe: boolean; erreur: string };
  /** Sauvegarde : aperçu d'import en attente de confirmation. */
  importPreview: ImportResult | null;
  /** Amener le résumé d'import à l'écran au prochain rendu. */
  scrollToPreview: boolean;
  /** Sauvegarde : zone « Coller le texte » ouverte. */
  pasteOpen: boolean;
  pasteText: string;
  /** Sauvegarde : texte d'export affiché (repli quand ni partage ni téléchargement). */
  exportText: string | null;
}

export interface ToastAction {
  label: string;
  run(): void;
}

/** Ce que rend un onglet : ses nœuds, et éventuellement un rafraîchissement périodique. */
export interface TabView {
  nodes: Node[];
  /** Appelé toutes les 2 s tant que l'onglet est affiché (Diagnostic). */
  refresh?(): void;
}

export interface PanelCtx {
  readonly deps: ParentDeps;
  readonly ui: UiState;
  readonly sheets: SheetLayer;
  now(): Date;
  /** Configuration enregistrée (celle que l'app utilise). */
  saved(): Config;
  /** Brouillon du planning (onglet Planning). */
  draft(): Planning;
  isDirty(): boolean;
  /** Remplace le brouillon ; `rerender` (défaut true) redessine l'onglet. */
  setDraft(p: Planning, rerender?: boolean): void;
  /**
   * Applique ET enregistre tout de suite un réglage hors planning.
   * Sans message : petit « Enregistré » discret. `rerender` (défaut false) redessine l'onglet.
   */
  saveSettings(fn: (c: Config) => Config, message?: string, rerender?: boolean): void;
  /** Action rapide appliquée au planning enregistré ET au brouillon (ex. « Aujourd'hui pas d'école »). */
  applyNow(fn: (p: Planning) => Planning, message: string): void;
  savePlanning(): void;
  discardPlanning(): void;
  /** Remplace toute la configuration (import, réinitialisation), avec « Annuler » dans le message. */
  replaceConfig(c: Config, message: string): void;
  /** « Annuler la dernière modification » (deps.restorePrevious, sinon localStorage). */
  restorePrevious(): void;
  render(): void;
  toast(message: string, action?: ToastAction): void;
  /** « Voir » : ferme le panneau et lance l'aperçu. */
  startPreview(date: Date, speed: number): void;
}
