/**
 * Does speed help outfielders turn balls in play into outs? Compare each
 * pitcher's results with different outfielders behind him, then measure what
 * range is worth in simulated runs.
 *
 * The information used here was obtained free of charge from and is copyrighted
 * by Retrosheet. Interested parties may contact Retrosheet at
 * "www.retrosheet.org".
 */
import {
  advancementYears,
  decadeOf,
  getOrAdd,
  playerId,
  readSource,
  runParallel,
} from "@eras/data/import";
import { rangeEffect } from "@eras/engine";
import {
  type OutfieldGroup,
  outfieldPositions,
  readOutfieldSeason,
} from "./outfield-season.ts";
import { rangeValue } from "./speed-value.ts";

const valueDecades = [1910, 1950, 2000, 2020];
const values = runParallel(
  new URL("speed-value.ts", import.meta.url),
  rangeValue,
  valueDecades,
);
const seasons = await Promise.all(
  runParallel(
    new URL("outfield-season.ts", import.meta.url),
    readOutfieldSeason,
    advancementYears,
  ),
);
const speeds = readSource("speed");

/** Outs added per ball in play for each point of speed, with a standard error. */
function fitSpeed(includes: (year: number, group: OutfieldGroup) => boolean) {
  // Errors are clustered by pitcher and season.
  const clusters = new Map<string, { spread: number; product: number }>();
  let balls = 0;
  let outs = 0;
  for (const [i, groups] of seasons.entries()) {
    const year = advancementYears[i];
    const ratings = speeds[decadeOf(year)];
    for (const group of groups) {
      if (!includes(year, group)) continue;
      const rows = group.records.flatMap((record) => {
        const speed = ratings[playerId(record.fielder)]?.rating;
        return speed === undefined ? [] : [{ ...record, speed }];
      });
      const total = { balls: 0, outs: 0, speed: 0 };
      for (const row of rows) {
        total.balls += row.balls;
        total.outs += row.outs;
        total.speed += row.balls * row.speed;
      }
      balls += total.balls;
      outs += total.outs;
      if (rows.length < 2) continue;
      const cluster = getOrAdd(clusters, year + group.pitcher, () => ({
        spread: 0,
        product: 0,
      }));
      for (const row of rows) {
        const speed = row.speed - total.speed / total.balls;
        cluster.spread += row.balls * speed ** 2;
        cluster.product +=
          speed * (row.outs - (row.balls * total.outs) / total.balls);
      }
    }
  }
  let spread = 0;
  let product = 0;
  for (const cluster of clusters.values()) {
    spread += cluster.spread;
    product += cluster.product;
  }
  const slope = product / spread;
  let squares = 0;
  for (const cluster of clusters.values())
    squares += (cluster.product - slope * cluster.spread) ** 2;
  return { slope, error: Math.sqrt(squares) / spread, outRate: outs / balls };
}

function report(
  label: string,
  includes: (year: number, group: OutfieldGroup) => boolean,
) {
  const { slope, error, outRate } = fitSpeed(includes);
  const engine = rangeEffect * outRate * (1 - outRate);
  console.log(
    label.padEnd(14),
    `${(100 * slope).toFixed(2)} (SE ${(100 * error).toFixed(2)})`,
    `engine ${(100 * engine).toFixed(2)}`,
  );
}
console.log("Outs per 100 balls in play for each point of speed");
report("All seasons", () => true);
report("1910–66", (year) => year < 1967);
report("2000–26", (year) => year >= 2000);
for (const position of outfieldPositions)
  report(position, (_, group) => group.position === position);

console.log(
  "\nRuns saved per outfielder per 162 games for each point of range",
);
for (const [i, value] of (await Promise.all(values)).entries())
  console.log(
    valueDecades[i],
    value.runs.toFixed(1),
    `(SE ${value.error.toFixed(1)})`,
  );
