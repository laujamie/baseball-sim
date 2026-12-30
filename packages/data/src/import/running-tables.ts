import type { TransitionData } from "@eras/engine";
import { getOrAdd, increment } from "./collections.ts";
import type { RunningSeason } from "./running-season.ts";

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
  const mostCommonFirst = ([, a]: [string, number], [, b]: [string, number]) =>
    b - a;
  return Object.fromEntries(
    Array.from(pooled, ([key, plays]) => [
      key,
      [...plays]
        .sort(mostCommonFirst)
        .map(([play, count]) => [count, ...JSON.parse(play)]),
    ]),
  ) as TransitionData;
}
