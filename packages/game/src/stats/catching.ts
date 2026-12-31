import type { Card, Era } from "@eras/data";

// Approximate league averages and run values, used only to describe and
// compare catchers. Games play out every pitch and steal.
const starts = 130;
const battersPerGame = 38;
const passesPerGame = 0.35;
const stealAttemptsPerGame = 0.9;
const caughtRate = 0.3;
const runs = { strikeout: 0.3, walk: 0.55, pass: 0.27, caught: 0.6 };
/** Matches the engine's weight on a catcher's arm. */
const armWeight = 0.75;

/** Runs a full-time hitter adds with each additional point of OPS (1.000). */
export const runsPerOPS = 230;

/** Runs a catcher saves over 130 starts, compared with an average one. */
export function catchingRuns(card: Card, { era }: Pick<Era, "era">) {
  if (card.role !== "bat" || !card.positions.includes("C")) return;
  const defense = card.tendencies.catcher;
  if (!defense?.receiving) return;
  const { K, BB, passes } = defense.receiving;
  const batters = starts * battersPerGame;
  const caughtOdds =
    (caughtRate / (1 - caughtRate)) * defense.caughtOdds ** armWeight;
  const caught = caughtOdds / (1 + caughtOdds) - caughtRate;
  return (
    batters * era.K * (K - 1) * runs.strikeout -
    batters * era.BB * (BB - 1) * runs.walk -
    starts * passesPerGame * (passes - 1) * runs.pass +
    starts * stealAttemptsPerGame * caught * runs.caught
  );
}
