// Rebuild the supplement for the December 2026 release from verified local
// Retrosheet archives. The affected batting and pitching samples end in 1956.
import { writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { coverageFile, extractCoverage } from "../build/coverage.ts";
import { runParallel } from "./parallel.ts";
import { readSeason } from "./season.ts";
import { buildDecade } from "./decade.ts";
import { allDecades, yearsInDecade } from "./seasons.ts";

const data: Record<number, ReturnType<typeof extractCoverage>> = {};
for (const decade of allDecades.filter((d) => d < 1960)) {
  const years = yearsInDecade(decade);
  const seasons = await Promise.all(
    runParallel(new URL("season.ts", import.meta.url), readSeason, years),
  );
  data[decade] = extractCoverage(buildDecade(decade, seasons));
}
writeFileSync(coverageFile, gzipSync(JSON.stringify(data), { level: 9 }));
