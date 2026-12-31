import { averagePlayer, matchup } from "@eras/engine";
import type { Card, Era } from "../index.ts";
import { translateCard } from "./translation.ts";

// Share of cards in the same role that rank at or above each cost.
const tiers = [
  [0.05, 5],
  [0.15, 4],
  [0.35, 3],
  [0.65, 2],
] as const;

// Approximate run value of each way to reach base, relative to an out.
function runs(card: Card, { d, era }: Era) {
  const c = translateCard(card, d);
  const r =
    c.role === "bat"
      ? matchup(era, c, averagePlayer)
      : matchup(era, averagePlayer, c);
  return (
    0.69 * (r.BB + r.HBP) +
    0.88 * r["1B"] +
    1.23 * r["2B"] +
    1.58 * r["3B"] +
    2 * r.HR
  );
}

/** Price every card from 1 to 5 by its projection in each league era. */
export function addCosts(windows: Era[]) {
  const cards = windows.flatMap((w) => w.pool);
  for (const role of ["bat", "sp", "rp"]) {
    const group = cards.filter((c) => c.role === role);
    const best = role === "bat" ? -1 : 1;
    for (const era of windows) {
      const ranked = group
        .map((c) => ({ c, value: best * runs(c, era) }))
        .sort((a, b) => a.value - b.value);
      for (const [i, { c }] of ranked.entries()) {
        const tier = tiers.find(([share]) => i < share * ranked.length);
        c.costs[era.d] = tier?.[1] ?? 1;
      }
    }
  }
  return windows;
}
