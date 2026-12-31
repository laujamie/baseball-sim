import type { Speed } from "@eras/engine";

/** How a player's running compares with the league's, from box scores. */
export type SpeedSigns = {
  /** Relative rate of steal attempts. */
  steal: number;
  triples: number;
  /** Triples the league would hit with as many doubles and triples. */
  expectedTriples: number;
};

/** Extra bases taken against league rates in the same situations. */
export type AdvanceRecord = {
  chances: number;
  taken: number;
  /** Bases taken beyond the league rate, and the variance of that count. */
  surplus: number;
  variance: number;
};

// Fitted to every decade with play-by-play. The prior is the weight, in units
// of variance, on what steals and triples suggest. See
// docs/calibration.md#individual-speed.
const signWeights = { steal: 0.34, triples: 0.18 };
const priorTriples = 3;
const priorVariance = 16;

/** Speed suggested by steals and triples, before centering on the league. */
export function expectedSpeed({ steal, triples, expectedTriples }: SpeedSigns) {
  const tripleRatio =
    (triples + priorTriples) / (expectedTriples + priorTriples);
  return (
    signWeights.steal * Math.log(steal) +
    signWeights.triples * Math.log(tripleRatio)
  );
}

/** Move from the expected speed toward the player's own record. */
export function speedRating(
  expected: number,
  { surplus, variance }: Pick<AdvanceRecord, "surplus" | "variance">,
) {
  return (
    expected + (surplus - variance * expected) / (variance + priorVariance)
  );
}

/** Ratings by decade, then player. */
export type SpeedTables = Record<number, Record<number, Speed>>;
