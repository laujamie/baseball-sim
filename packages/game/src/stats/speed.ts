import type { Card } from "@eras/data";

// Measured by pnpm audit:speed, and used only to describe and compare players.
// Games follow every runner.
const runsPerPoint = 10;

/** Runs a full-time player adds on the bases, compared with an average one. */
export function speedRuns(card: Card) {
  if (card.role !== "bat" || !card.tendencies.speed) return;
  return card.tendencies.speed.rating * runsPerPoint;
}
