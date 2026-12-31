import type { CatcherDefense } from "@eras/engine";

/** Starts at catcher and at any fielding position in the source decade. */
export type CatcherStarts = { catcher: number; all: number };

// Expected ratings before looking at a catcher's own results, fitted to every
// decade. Catchers with few starts, and players who mostly played elsewhere,
// did worse than regulars. See docs/calibration.md#catcher-defense.
const inexperience = { K: 0, BB: 0.04, passes: 0.42, caught: -0.8 };
const otherPosition = { K: -0.04, BB: 0.02, passes: 0.15, caught: -0.24 };
const halfExperienced = 20;

export function expectedCatching({ catcher, all }: CatcherStarts) {
  const inexperienced = 1 / (1 + catcher / halfExperienced);
  const elsewhere = all ? (1 - catcher / all) ** 2 : 1;
  const expected = (skill: keyof typeof inexperience) =>
    inexperience[skill] * inexperienced + otherPosition[skill] * elsewhere;
  return {
    K: expected("K"),
    BB: expected("BB"),
    passes: expected("passes"),
    /** Log odds of catching a runner. */
    caught: expected("caught"),
  };
}

/**
 * How much relative rates typically vary: between pitchers' careers, between
 * one pitcher's seasons, and between catchers with the same experience.
 */
export type ReceivingSpread = {
  career: number;
  season: number;
  catcher: number;
};
export const receivingSpread = {
  K: { career: 0.3, season: 0.2, catcher: 0.03 },
  BB: { career: 0.4, season: 0.2, catcher: 0.05 },
  passes: { career: 0.5, season: 0.3, catcher: 0.14 },
};
export const priorCatcherAttempts = 60;

// The share of a rating that held up in seasons it had not seen. Early
// catchers changed their pitchers' strikeouts and walks less predictably.
const carryover = {
  early: { K: 0.45, BB: 0.55, passes: 1 },
  modern: { K: 0.7, BB: 0.95, passes: 1 },
};
const firstModernDecade = 1970;

export function catcherCarryover(decade: number) {
  return decade < firstModernDecade ? carryover.early : carryover.modern;
}

export function odds(rate: number) {
  return rate / (1 - rate);
}

/** Relative odds of catching a runner, leaning on the expected rating. */
export function relativeCaughtOdds(
  { caught, attempts }: { caught: number; attempts: number },
  league: number,
  expected: number,
) {
  const expectedOdds = odds(league) * Math.exp(expected);
  const expectedRate = expectedOdds / (1 + expectedOdds);
  const rate =
    (caught + priorCatcherAttempts * expectedRate) /
    (attempts + priorCatcherAttempts);
  return odds(rate) / odds(league);
}

export type CatcherTable = {
  /** For anyone eligible at catcher who never started a game there. */
  untested: CatcherDefense;
  /** Keyed by player. */
  players: Record<number, CatcherDefense>;
};
