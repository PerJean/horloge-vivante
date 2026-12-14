/** Outils de dates « civiles » : on ne fait JAMAIS ±86 400 000 ms, à cause des changements d'heure. */

export function parseHHMM(t: string): { h: number; m: number } | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(t);
  if (!m) return null;
  return { h: Number(m[1]), m: Number(m[2]) };
}

export function minutesOf(t: string): number {
  const p = parseHHMM(t);
  return p ? p.h * 60 + p.m : 0;
}

export function formatHHMM(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Minuit local du jour de d. */
export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Minuit local du jour d + n (en jours civils). */
export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

/** Date locale du jour `day` à l'heure HH:MM. Sur un jour de passage à l'heure d'été, 02:30 devient 03:30. */
export function atTime(day: Date, t: string): Date {
  const p = parseHHMM(t) ?? { h: 0, m: 0 };
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), p.h, p.m);
}

export function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Graine déterministe d'un jour (pour les variantes d'animation). */
export function daySeed(d: Date): number {
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}
