import { type Batter, neutralFactors, type Rates } from "./model.ts";

/**
 * How strongly each point of range lowers the log odds of a hit on a ball in
 * play. Compares the same pitchers with different outfielders. See
 * docs/calibration.md#outfield-range.
 */
export const rangeEffect = 0.02;
const baseOutStates = 24;

/** Combined range of the players in the outfield. */
export function outfieldRange(
  hitters: Batter[],
  order: number[],
  positions?: string[],
) {
  let range = 0;
  if (!positions) return range;
  for (let slot = 0; slot < positions.length; slot++)
    if (positions[slot] === "OF")
      range += hitters[order[slot]].tendencies.range ?? 0;
  return range;
}

/**
 * Turn hits into fly and line outs, or the reverse, in each base-out state.
 * Everything else keeps its share.
 */
export function withOutfield(
  era: Rates,
  situations: Rates[] | undefined,
  range: number,
) {
  if (!range) return situations;
  const hits = era["1B"] + era["2B"] + era["3B"];
  const airOuts = era.FO + era.LO;
  const outs = era.GO + airOuts;
  if (!airOuts || !hits) return situations;
  const odds = (hits / outs) * Math.exp(-rangeEffect * range);
  const hitScale = ((odds / (1 + odds)) * (hits + outs)) / hits;
  const outScale = 1 + (hits * (1 - hitScale)) / airOuts;
  return (situations ?? Array<Rates>(baseOutStates).fill(neutralFactors)).map(
    (rates) => ({
      ...rates,
      "1B": rates["1B"] * hitScale,
      "2B": rates["2B"] * hitScale,
      "3B": rates["3B"] * hitScale,
      FO: rates.FO * outScale,
      LO: rates.LO * outScale,
    }),
  );
}
