import type { TransitionData } from "@eras/engine";
import { getOrAdd, increment } from "./collections.ts";
import type { RunningSeason } from "./running-season.ts";

/** Pool seasons into the engine's tables, listing common plays first. */
export function poolTables(seasons: Pick<RunningSeason, "tables">[]) {
  const pooled: RunningSeason["tables"] = new Map();
  for (const { tables } of seasons)
    for (const [key, plays] of tables)
      for (const [play, count] of plays)
        increment(
          getOrAdd(pooled, key, () => new Map()),
          play,
          count,
        );
  return Object.fromEntries(
    Array.from(pooled, ([key, plays]) => [
      key,
      [...plays]
        .sort(([, a], [, b]) => b - a)
        .map(([play, count]) => [count, ...JSON.parse(play)]),
    ]),
  ) as TransitionData;
}
