import { activity, fillName } from '../core/activities/registry';
import type { ActivityId } from '../core/activities/types';
import { sayDelay, sayTime, timeWords } from '../core/sayTime';
import type { Resolved } from '../core/schedule/types';

/**
 * Phrases dites par la voix (fonctions pures, testées sous Node).
 * Les phrases d'annonce et de rappel viennent du registre des activités ({nom} = nom du lapin).
 */

/** Activités pendant lesquelles le rappel commence par « On commence à ranger les jouets. » */
const TOYS: readonly ActivityId[] = ['jouer', 'jouer_dehors'];

/** Ajoute un point final si la phrase n'a pas déjà sa ponctuation. */
function sentence(s: string): string {
  const t = s.trim();
  return /[.!?…]$/.test(t) ? t : `${t}.`;
}

/** Annonce d'une activité : « C’est l’heure de se brosser les dents. En haut, en bas, partout ! » */
export function announceText(id: ActivityId | string, nom: string): string {
  return fillName(activity(id).phrase, nom);
}

/**
 * Rappel 5 minutes avant `nextId` : « Dans cinq minutes, on se brosse les dents. »
 * Précédé de « On commence à ranger les jouets. » si l'activité en cours est un jeu.
 * null si l'activité suivante n'a pas de rappel.
 */
export function reminderText(nextId: ActivityId | string, currentId: ActivityId | string, nom: string): string | null {
  const rappel = activity(nextId).rappel;
  if (!rappel) return null;
  const base = sentence(`Dans cinq minutes, ${fillName(rappel, nom)}`);
  return (TOYS as readonly string[]).includes(currentId) ? `On commence à ranger les jouets. ${base}` : base;
}

/** Le lapin dort, la nuit ou à la sieste : on parle doucement. */
export function isResting(resolved: Resolved): boolean {
  return isNight(resolved) || resolved.current.activity === 'sieste';
}

/** Mode nuit : le lapin dort (de « dormir » au réveil). */
export function isNight(resolved: Resolved): boolean {
  return resolved.current.activity === 'dormir';
}

/**
 * Toucher de l'horloge : « Il est sept heures et quart. »
 * La nuit : « Chut… Lapinou dort. Le réveil, c’est à sept heures. »
 */
export function clockTouchText(now: Date, resolved: Resolved, nom: string): string {
  if (isNight(resolved)) {
    return `Chut… ${nom} dort. Le réveil, c’est à ${timeWords(resolved.next.start)}.`;
  }
  return sayTime(now);
}

/** Toucher de la bulle : « Ensuite : le dîner, dans vingt minutes. » */
export function bubbleTouchText(now: Date, resolved: Resolved): string {
  const next = activity(resolved.next.activity);
  const ms = Math.max(0, resolved.next.start.getTime() - now.getTime());
  return `Ensuite : ${next.groupe}, ${sayDelay(ms)}.`;
}

/** Toucher du badge : la phrase de l'activité en cours est répétée. */
export function badgeTouchText(resolved: Resolved, nom: string): string {
  return announceText(resolved.current.activity, nom);
}

/** Bienvenue, juste après « Touchez pour commencer ». */
export function welcomeText(resolved: Resolved, nom: string): string {
  if (isNight(resolved)) return `Bonsoir ! Chut… ${nom} fait dodo.`;
  return `Bonjour ! Je suis ${nom}. En ce moment : ${activity(resolved.current.activity).groupe}.`;
}
