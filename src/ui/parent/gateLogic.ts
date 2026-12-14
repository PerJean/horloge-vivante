/**
 * Barrière enfants : logique pure (testée sous Node).
 * Une multiplication avec des facteurs de 6 à 9, deux essais, puis 30 s de pause.
 */

export const GATE_TRIES = 2;
export const GATE_LOCK_MS = 30_000;
/** Les produits vont de 36 à 81 : deux chiffres suffisent. */
export const GATE_MAX_DIGITS = 2;

export interface GateState {
  a: number;
  b: number;
  /** Chiffres tapés. */
  input: string;
  /** Essais restants avant la pause. */
  triesLeft: number;
  /** Fin de la pause (ms depuis l'époque), ou null. */
  lockedUntil: number | null;
}

export type GateResult = 'ok' | 'faux' | 'pause' | 'vide';

/** Facteur entre 6 et 9 inclus. */
function factor(rng: () => number): number {
  return 6 + Math.min(3, Math.floor(rng() * 4));
}

export function newGate(rng: () => number = Math.random, lockedUntil: number | null = null): GateState {
  return { a: factor(rng), b: factor(rng), input: '', triesLeft: GATE_TRIES, lockedUntil };
}

export function isLocked(s: GateState, now: number): boolean {
  return s.lockedUntil !== null && now < s.lockedUntil;
}

/** Secondes de pause restantes (arrondi au-dessus), 0 si pas de pause. */
export function lockSecondsLeft(s: GateState, now: number): number {
  return isLocked(s, now) ? Math.ceil(((s.lockedUntil as number) - now) / 1000) : 0;
}

export function typeDigit(s: GateState, d: number, now: number): GateState {
  if (isLocked(s, now) || s.input.length >= GATE_MAX_DIGITS || d < 0 || d > 9) return s;
  return { ...s, input: s.input + String(Math.trunc(d)) };
}

export function eraseDigit(s: GateState): GateState {
  return s.input ? { ...s, input: s.input.slice(0, -1) } : s;
}

/** Après la pause : nouvelle question, essais remis à zéro. */
export function unlockIfDue(s: GateState, now: number, rng: () => number = Math.random): GateState {
  if (s.lockedUntil !== null && now >= s.lockedUntil) return newGate(rng, null);
  return s;
}

/**
 * Valide la réponse tapée.
 * - bonne réponse → 'ok'
 * - mauvaise, il reste un essai → 'faux' (nouvelle question)
 * - mauvaise, plus d'essai → 'pause' (30 s), nouvelle question après la pause
 */
export function submitGate(
  s: GateState,
  now: number,
  rng: () => number = Math.random,
): { state: GateState; result: GateResult } {
  if (isLocked(s, now)) return { state: s, result: 'pause' };
  if (!s.input) return { state: s, result: 'vide' };
  if (Number(s.input) === s.a * s.b) return { state: { ...s, input: '' }, result: 'ok' };
  const triesLeft = s.triesLeft - 1;
  if (triesLeft <= 0) {
    return { state: { ...newGate(rng, now + GATE_LOCK_MS), triesLeft: 0 }, result: 'pause' };
  }
  return { state: { ...newGate(rng, null), triesLeft }, result: 'faux' };
}
