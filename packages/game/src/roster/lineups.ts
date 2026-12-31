import { lineupSize } from "@eras/engine";
import { catchingRuns, runsPerOPS } from "../stats/catching.ts";
import { projection, cardStats } from "../stats/player-stats.ts";
import { rangeRuns } from "../stats/range.ts";
import { speedRuns } from "../stats/speed.ts";
import { fits, type Era, type Pick } from "./rules.ts";
import { cardKey, complete, type Slot } from "./selection.ts";

export function order(rows: Slot[], era: Era, side?: "L" | "R") {
  const value = ({ c }: Slot) => {
    if (!c) return -1;
    const { H, BB, TB } = projection(c, era, side);
    return H + BB + TB;
  };
  return [
    ...rows.slice(0, lineupSize).sort((a, b) => value(b) - value(a)),
    ...rows.slice(lineupSize),
  ];
}

// Only the alternate hitting order is persisted. All arms and cards are shared.
export type Order = { key: string; pos: string }[];
export function hittingOrder(rows: Slot[]): Order {
  return rows.flatMap(({ pos, c }) =>
    c?.role === "bat" ? [{ pos, key: cardKey(c) }] : [],
  );
}
export function withOrder(base: Pick[], plan: Order) {
  const cards = new Map(
    base.filter((p) => p.c.role === "bat").map((p) => [cardKey(p.c), p.c]),
  );
  if (!Array.isArray(plan) || plan.length !== cards.size)
    throw Error("Invalid alternate lineup");
  const hitters = plan.map(({ key, pos }) => ({
    pos,
    c: cards.get(key) ?? null,
  }));
  return complete([
    ...hitters.slice(0, lineupSize),
    ...base.filter((p) => p.c.role !== "bat"),
    ...hitters.slice(lineupSize),
  ]);
}

// Maximum combined projected OPS subject to all nine defensive assignments.
// Speed, a catcher's glove and an outfielder's range count too, converted from
// runs to OPS.
export function optimize(base: Pick[], era: Era, side: "L" | "R") {
  const pool = base.filter((p) => p.c.role === "bat").map((p) => p.c);
  const values = pool.map((c) => cardStats(c, era, false, side).OPS);
  const catching = pool.map((c) => (catchingRuns(c, era) ?? 0) / runsPerOPS);
  const range = pool.map((c) => (rangeRuns(c) ?? 0) / runsPerOPS);
  function glove(hitter: number, position: string) {
    if (position === "C") return catching[hitter];
    return position === "OF" ? range[hitter] : 0;
  }
  const speed = pool.map((c) => (speedRuns(c) ?? 0) / runsPerOPS);
  const dp = new Map<number, { score: number; chosen: number[] }>([
    [0, { score: 0, chosen: [] }],
  ]);
  for (const [i, c] of pool.entries()) {
    // Snapshot before assigning this hitter so he cannot occupy two positions.
    const previous = new Map(dp);
    for (const [mask, state] of previous) {
      for (let j = 0; j < lineupSize; j++) {
        const next = mask | (1 << j);
        if (next === mask || !fits(c, base[j].pos)) continue;
        const score =
          state.score + values[i] + speed[i] + glove(i, base[j].pos);
        if (score <= (dp.get(next)?.score ?? -Infinity)) continue;
        const chosen = state.chosen.slice();
        chosen[j] = i;
        dp.set(next, { score, chosen });
      }
    }
  }
  const { chosen } = dp.get((1 << lineupSize) - 1)!;
  const starters = chosen
    .map((i, j) => ({ pos: base[j].pos, c: pool[i] }))
    .sort((a, b) => values[pool.indexOf(b.c)] - values[pool.indexOf(a.c)]);
  return complete([
    ...starters,
    ...base.filter((p) => p.c.role !== "bat"),
    ...pool
      .filter((_, i) => !chosen.includes(i))
      .map((c) => ({ pos: "BN", c })),
  ]);
}

// Reordering or promoting a hitter affects only the selected lineup. Replacing
// a player or moving an arm updates both, even when batting slots differ.
export function syncLineups(
  active: Pick[],
  other: Pick[],
  next: Slot[],
  side: "L" | "R",
  era: Era,
) {
  const changed = complete(next);
  const keys = new Set(changed.map((p) => cardKey(p.c)));
  const mirrored = other.map((p, i) => {
    if (p.c.role !== "bat") return changed[i];
    if (keys.has(cardKey(p.c))) return p;
    const slot = active.findIndex((a) => cardKey(a.c) === cardKey(p.c));
    return { ...p, c: changed[slot].c };
  });
  const opposite = mirrored.every((p) => fits(p.c, p.pos))
    ? complete(mirrored)
    : optimize(changed, era, side === "L" ? "R" : "L");
  const [right, left] =
    side === "L" ? [opposite, changed] : [changed, opposite];
  return { right, vsLeft: hittingOrder(left) };
}
