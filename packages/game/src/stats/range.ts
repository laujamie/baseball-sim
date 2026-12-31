import type { Card } from "@eras/data";

// Measured by pnpm audit:range, and used only to describe and compare players.
const runsPerPoint = 15;

/** Runs a full-time outfielder saves, compared with an average one. */
export function rangeRuns(card: Card) {
  if (card.role !== "bat" || !card.positions.includes("OF")) return;
  return (card.tendencies.range ?? 0) * runsPerPoint;
}
