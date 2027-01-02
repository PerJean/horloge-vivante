import type { AppEvents, ChangeEvt, ReminderEvt } from '../app/Ticker';
import type { Emitter } from '../core/events';
import { rappelSlotMin, shouldAnnounce, shouldRemind } from '../core/schedule/resolve';
import type { Config, Resolved } from '../core/schedule/types';
import type { ChimeKind, ChimeResult } from './chime';
import {
  announceText,
  badgeTouchText,
  bubbleTouchText,
  clockTouchText,
  isResting,
  reminderText,
  welcomeText,
} from './phrases.fr';
import type { SpeakResult } from './voice';

/**
 * Annonces vocales : écoute `activity:change` et `activity:reminder` (émis par le Ticker),
 * décide (logique PURE `decide`) puis joue carillon → 250 ms → phrase.
 * Réagit aussi aux touchers de l'horloge, de la bulle et du badge (une réaction toutes les 4 s).
 */

const MIN = 60_000;
/** Un changement découvert en retard n'est annoncé que s'il date de moins de 2 min. */
export const STALE_MS = 2 * MIN;
/** Silence de nuit : à partir de « dormir » + 1 min. */
export const NIGHT_GRACE_MS = 1 * MIN;
/** Volume de la phrase du dodo et de celle de la sieste. */
export const SLEEP_VOLUME = 0.6;
/** Volume des réactions la nuit et pendant la sieste. */
export const NIGHT_TOUCH_VOLUME = 0.5;
/** Une réaction au toucher toutes les 4 s au plus. */
export const TOUCH_COOLDOWN_MS = 4000;
/** Pause entre la fin du carillon et la phrase (iOS baisse le son du carillon sinon). */
export const CHIME_TO_VOICE_MS = 250;

export type AnnouncerEvent = ({ type: 'activity:change' } & ChangeEvt) | ({ type: 'activity:reminder' } & ReminderEvt);

export interface Decision {
  chime: ChimeKind | null;
  text: string | null;
  /** Multiplicateur du volume réglé (0,6 pour la phrase du dodo). */
  volume: number;
  /** Pourquoi (journal et Diagnostic) : « annonce », « rappel », « nuit », « annonce:false »… */
  why: string;
}

const SILENT = (why: string): Decision => ({ chime: null, text: null, volume: 0, why });

/**
 * Que dire pour cet événement ? (pure : aucune horloge, aucun DOM)
 *  - changement : carillon d'annonce + phrase du registre ({nom}) ;
 *  - rappel : carillon de rappel + « Dans cinq minutes, … » (précédé de « On commence à ranger
 *    les jouets. » si l'on joue), seulement si le créneau en cours dure ≥ 30 min (10 min avant une sortie) ;
 *  - silence : voix coupée, créneau `annonce: false`, nuit (de dormir + 1 min au réveil, sauf
 *    l'annonce du réveil si `announceWake`), rappel pendant la sieste, changement découvert
 *    plus de 2 min après coup (sauf en aperçu).
 */
export function decide(evt: AnnouncerEvent, config: Config, now: Date): Decision {
  if (!config.voice.enabled) return SILENT('voix coupée');
  const nom = config.bunnyName;
  const r = evt.resolved;

  if (evt.type === 'activity:change') {
    const cur = evt.current;
    const age = now.getTime() - cur.start.getTime();
    // Demandé à l'instant par un parent : on le dit, même si l'activité retrouvée a commencé il y a longtemps.
    const voulu = evt.reason === 'avance';
    if (evt.reason !== 'preview' && !voulu && age > STALE_MS) return SILENT('changement ancien');
    if (!voulu && !shouldAnnounce(cur)) return SILENT('annonce:false');
    const isWake = cur.activity === 'reveil' || evt.prev?.activity === 'dormir';
    if (isWake && !config.voice.announceWake) return SILENT('réveil silencieux');
    // Pendant la nuit (le lapin dort depuis plus d'une minute) : rien, sauf le réveil.
    if (cur.activity === 'dormir' && age > NIGHT_GRACE_MS && evt.reason !== 'preview') return SILENT('nuit');
    const volume = isResting(r) ? SLEEP_VOLUME : 1;
    return { chime: 'annonce', text: announceText(cur, nom), volume, why: 'annonce' };
  }

  // Rappel 5 min avant.
  if (!config.voice.reminder5min) return SILENT('rappels coupés');
  const slot = r.end.getTime() - r.current.start.getTime();
  if (slot < rappelSlotMin(evt.next)) return SILENT('créneau court');
  if (r.current.activity === 'dormir' && now.getTime() - r.current.start.getTime() > NIGHT_GRACE_MS) return SILENT('nuit');
  // Le rappel réveillerait les enfants 5 min avant la fin de la sieste.
  if (r.current.activity === 'sieste') return SILENT('sieste');
  if (!shouldRemind(evt.next)) return SILENT('rappel:false');
  const text = reminderText(evt.next, r.current, nom);
  if (!text) return SILENT('pas de rappel');
  return { chime: 'rappel', text, volume: 1, why: 'rappel' };
}

export type TouchTarget = 'clock' | 'bubble' | 'badge';

/** Phrase dite au toucher d'un widget (pure). */
export function touchText(target: TouchTarget, now: Date, resolved: Resolved, config: Config): string {
  switch (target) {
    case 'clock':
      return clockTouchText(now, resolved, config.bunnyName);
    case 'bubble':
      return bubbleTouchText(now, resolved);
    case 'badge':
      return badgeTouchText(resolved, config.bunnyName);
  }
}

/** Ce dont l'annonceur a besoin (le carillon et la voix réels, ou des doublures en test). */
export interface AnnouncerDeps {
  chime: { play(kind: ChimeKind, factor?: number): Promise<ChimeResult> };
  voice: {
    say(text: string, opts?: { volume?: number; interrupt?: boolean }): Promise<SpeakResult>;
    hasVoice(): boolean;
  };
  getConfig(): Config;
  /** Heure courante (simulée en aperçu). */
  now(): Date;
  /** true pendant que l'écran parent est ouvert : aucune annonce. */
  isSilenced?(): boolean;
  /** Horloge réelle en ms (anti-rebond des touchers). */
  realNow?(): number;
  log?(msg: string): void;
  /** Pause (tests). */
  sleep?(ms: number): Promise<void>;
}

export class Announcer {
  /** Dernière phrase dite (ou en cours) : pour le Diagnostic et la vitrine. */
  lastText: string | null = null;
  private lastTouch = Number.NEGATIVE_INFINITY;
  private seq = 0;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(private readonly deps: AnnouncerDeps) {
    this.sleep = deps.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  }

  /** S'abonne aux événements du Ticker. Renvoie la fonction de désabonnement. */
  attach(bus: Emitter<AppEvents>): () => void {
    const offs = [
      bus.on('activity:change', (e) => void this.handle({ type: 'activity:change', ...e })),
      bus.on('activity:reminder', (e) => void this.handle({ type: 'activity:reminder', ...e })),
    ];
    return () => offs.forEach((off) => off());
  }

  /** Décide puis joue (carillon, 250 ms, phrase). Renvoie la décision. */
  async handle(evt: AnnouncerEvent): Promise<Decision> {
    const config = this.deps.getConfig();
    const d = this.deps.isSilenced?.() ? SILENT('écran parent ouvert') : decide(evt, config, this.deps.now());
    this.deps.log?.(`annonce : ${d.why}${d.text ? ` — ${d.text}` : ''}`);
    if (d.chime) await this.play(d, config);
    return d;
  }

  private async play(d: Decision, config: Config): Promise<void> {
    const my = ++this.seq;
    if (d.text) this.lastText = d.text;
    if (d.chime) {
      await this.deps.chime.play(d.chime, d.volume);
      await this.sleep(CHIME_TO_VOICE_MS);
    }
    // Une annonce plus récente a pris le relais pendant le carillon : on ne dit pas l'ancienne.
    if (my !== this.seq) return;
    if (d.text && this.deps.voice.hasVoice()) {
      await this.deps.voice.say(d.text, { volume: config.voice.volume * d.volume, interrupt: true });
    }
  }

  /**
   * Réaction au toucher d'un widget. Renvoie la phrase dite, ou null (anti-rebond de 4 s,
   * voix coupée, écran parent ouvert). Sans voix française : un petit carillon de rappel.
   */
  react(target: TouchTarget, resolved: Resolved): string | null {
    const config = this.deps.getConfig();
    if (!config.voice.enabled || this.deps.isSilenced?.()) return null;
    const t = this.deps.realNow?.() ?? Date.now();
    if (t - this.lastTouch < TOUCH_COOLDOWN_MS) return null;
    this.lastTouch = t;
    const text = touchText(target, this.deps.now(), resolved, config);
    const factor = isResting(resolved) ? NIGHT_TOUCH_VOLUME : 1;
    this.lastText = text;
    this.deps.log?.(`toucher ${target} : ${text}`);
    if (this.deps.voice.hasVoice()) {
      void this.deps.voice.say(text, { volume: config.voice.volume * factor });
    } else {
      void this.deps.chime.play('rappel', factor);
    }
    return text;
  }

  /** Bienvenue après « Touchez pour commencer » : carillon (déjà joué par le toucher) puis phrase. */
  async welcome(resolved: Resolved, opts: { chimeAlreadyPlayed?: boolean } = {}): Promise<void> {
    const config = this.deps.getConfig();
    if (!config.voice.enabled) return;
    const text = welcomeText(resolved, config.bunnyName);
    const factor = isResting(resolved) ? NIGHT_TOUCH_VOLUME : 1;
    this.lastText = text;
    const my = ++this.seq;
    if (!opts.chimeAlreadyPlayed) await this.deps.chime.play('annonce', factor);
    else await this.sleep(1800);
    await this.sleep(CHIME_TO_VOICE_MS);
    if (my !== this.seq) return;
    if (this.deps.voice.hasVoice()) await this.deps.voice.say(text, { volume: config.voice.volume * factor });
  }
}
