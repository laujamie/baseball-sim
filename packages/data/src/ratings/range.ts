import { rangeEffect, type Rates } from "@eras/engine";

/** Players in the outfield at once. */
export const outfielders = 3;

/** Hits an outfield prevents on each ball in play, given its combined range. */
export function hitsPrevented(range: number, era: Rates) {
  const hits = era["1B"] + era["2B"] + era["3B"];
  const rate = hits / (hits + era.GO + era.FO + era.LO);
  return rangeEffect * range * rate * (1 - rate);
}
