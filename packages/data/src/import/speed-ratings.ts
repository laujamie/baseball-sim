/**
 * Rate every hitter's speed in each decade. Decades without play-by-play rely on steals and triples.
 *
 * The information used here was obtained free of charge from and is copyrighted
 * by Retrosheet. Interested parties may contact Retrosheet at
 * "www.retrosheet.org".
 */
import { restoreCoverage } from "../build/coverage.ts";
import { readSource } from "../build/source.ts";
import type { SpeedTables } from "../ratings/speed.ts";
import { readAdvancementSeason } from "./advancement-season.ts";
import { writeSource } from "./output.ts";
import { runParallel } from "./parallel.ts";
import { advancementYears, allDecades, decadeOf } from "./seasons.ts";
import { rateSpeed } from "./speed.ts";

const seasons = runParallel(
  new URL("advancement-season.ts", import.meta.url),
  readAdvancementSeason,
  advancementYears,
);
const tables: SpeedTables = {};
for (const decade of allDecades) {
  const input = readSource(`${decade}s`);
  restoreCoverage(input, decade);
  const recorded = await Promise.all(
    seasons.filter((_, i) => decadeOf(advancementYears[i]) === decade),
  );
  tables[decade] = rateSpeed(input, recorded);
  console.log(decade, Object.keys(tables[decade]).length, "runners");
}
writeSource("speed", tables);
