import { events, type Rates } from "@eras/engine";

// Estimated from 40 representative schedules per period (seeds 100000–39).
const reachOddsMultiplier: Record<number, number> = {
  2000: 0.991,
  2010: 0.99,
  2020: 0.987,
};

const leaguePriorPA = 100;
export function situationWeights(counts: Rates[], era: Rates, decade: number) {
  if (counts.length !== 24 || !reachOddsMultiplier[decade])
    throw Error("Missing situational rates");
  const reachAdjustment = reachOddsMultiplier[decade];
  return counts.map((row) => {
    const statePA = events.reduce((sum, e) => sum + (row[e] ?? 0), 0);
    const weights = {} as Rates;
    // Add 100 league-average plate appearances to pull sparse states toward 1.
    const smoothedPA = statePA + leaguePriorPA;
    for (const event of events) {
      const observed = row[event] ?? 0;
      const equivalentPA = observed / era[event];
      const relativeFrequency = (equivalentPA + leaguePriorPA) / smoothedPA;
      const isOut = ["GO", "FO", "LO", "K"].includes(event);
      weights[event] = relativeFrequency * (isOut ? 1 : reachAdjustment);
    }
    return weights;
  });
}
