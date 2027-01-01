/** Mois froids (0 = janvier) : de novembre à mars, on met un bonnet et une écharpe pour sortir. */
export function isWinterMonth(month: number): boolean {
  return month >= 10 || month <= 2;
}
