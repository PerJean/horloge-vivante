/** Dire l'heure en français, comme à un enfant : « Il est sept heures et quart. » */

const NOMBRES = [
  'zéro', 'une', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix',
  'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf',
];
const DIZAINES: Record<number, string> = { 2: 'vingt', 3: 'trente', 4: 'quarante', 5: 'cinquante' };

/** Nombre de 0 à 59 en lettres (« une » au féminin pour les heures). */
export function nombre(n: number, feminin = true): string {
  if (n < 20) return n === 1 && !feminin ? 'un' : (NOMBRES[n] as string);
  const d = Math.floor(n / 10);
  const u = n % 10;
  const base = DIZAINES[d] as string;
  if (u === 0) return base;
  if (u === 1) return `${base} et ${feminin ? 'une' : 'un'}`;
  return `${base}-${NOMBRES[u] as string}`;
}

function heure(h24: number): { mot: string; masc: boolean } {
  const h = ((h24 % 24) + 24) % 24;
  if (h === 0) return { mot: 'minuit', masc: true };
  if (h === 12) return { mot: 'midi', masc: true };
  const h12 = h % 12;
  return { mot: h12 === 1 ? 'une heure' : `${nombre(h12)} heures`, masc: false };
}

/** « sept heures et quart », « midi et demi », « huit heures moins le quart », « neuf heures vingt ». */
export function timeWords(d: Date): string {
  const h = d.getHours();
  const m = d.getMinutes();
  if (m === 0) return heure(h).mot;
  if (m === 15) return `${heure(h).mot} et quart`;
  if (m === 30) {
    const H = heure(h);
    return `${H.mot} et ${H.masc ? 'demi' : 'demie'}`;
  }
  if (m === 45) return `${heure(h + 1).mot} moins le quart`;
  if (m > 30 && m % 5 === 0) return `${heure(h + 1).mot} moins ${nombre(60 - m, false)}`;
  return `${heure(h).mot} ${nombre(m, false)}`;
}

export function sayTime(d: Date): string {
  return `Il est ${timeWords(d)}.`;
}

/** « dans vingt minutes », « dans une heure », « dans une heure et quart »… */
export function sayDelay(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60_000));
  if (min < 60) return min === 1 ? 'dans une minute' : `dans ${nombre(min, false)} minutes`;
  const h = Math.floor(min / 60);
  const r = min % 60;
  const hs = h === 1 ? 'une heure' : `${nombre(Math.min(h, 59))} heures`;
  if (r < 8) return `dans ${hs}`;
  if (r < 23) return `dans ${hs} et quart`;
  if (r < 38) return `dans ${hs} et demie`;
  if (r < 53) return `dans ${h + 1 === 1 ? 'une heure' : `${nombre(h + 1)} heures`} moins le quart`;
  return `dans ${h + 1 === 1 ? 'une heure' : `${nombre(h + 1)} heures`}`;
}

/** Version courte pour les parents : « dans 20 min », « dans 1 h 15 ». */
export function shortDelay(ms: number): string {
  const min = Math.max(0, Math.round(ms / 60_000));
  if (min < 60) return `dans ${min} min`;
  const h = Math.floor(min / 60);
  const r = min % 60;
  return r ? `dans ${h} h ${String(r).padStart(2, '0')}` : `dans ${h} h`;
}
