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
  return counts.map((row) => {
    const statePA = events.reduce((sum, e) => sum + (row[e] ?? 0), 0);
    const weights = {} as Rates;
    for (const e of events) {
      const smoothedRatio =
        ((row[e] ?? 0) / era[e] + leaguePriorPA) / (statePA + leaguePriorPA);
      weights[e] =
        smoothedRatio *
        (["GO", "FO", "LO", "K"].includes(e) ? 1 : reachOddsMultiplier[decade]);
    }
    return weights;
  });
}
