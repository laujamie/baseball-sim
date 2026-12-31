import { writeFileSync } from "node:fs";
import { hookSeasons } from "./hook-season.ts";
import {
  firstCompleteYear,
  firstYear,
  lastYear,
  yearsBetween,
} from "@eras/data/import";
import { annualRates, loadDecade } from "@eras/data/node";
import {
  bullpenSize,
  eraRules,
  manage,
  neutralFactors,
  neutralPlatoon,
  neutralStealDefense,
  neutralTendencies,
  seeded,
  simulate,
  pitchesPerBatter,
} from "@eras/engine";
import { readStarts, workloads } from "./starts.ts";

const player = { factors: neutralFactors, ...neutralPlatoon };
const lineup = Array.from({ length: 9 }, (_, i) => ({
  ...player,
  name: String(i),
  tendencies: neutralTendencies,
}));
function arm(id: number, pitchesPerGame: number) {
  return {
    ...player,
    id,
    name: String(id),
    holdRunners: neutralStealDefense,
    quality: 0,
    closer: 0,
    setup: 0,
    limit: Math.round(pitchesPerGame / pitchesPerBatter),
    pitchesPerGame,
  };
}
const bullpen = Array.from({ length: bullpenSize }, (_, i) => arm(i + 1, 20));
function mean(values: number[]) {
  return values.reduce((a, b) => a + b, 0) / values.length;
}
function upper(values: number[]) {
  return values.sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1];
}

const starts = await readStarts();
const hooks: Record<
  number,
  { ceiling: number; allowance: number; reduction: number }
> = {};
const output = [];
const errors: number[] = [];
let season: ReturnType<typeof hookSeasons> | undefined;
let rules: ReturnType<typeof eraRules> | undefined;
for (const year of yearsBetween(firstYear, lastYear)) {
  const decade = Math.floor(year / 10) * 10;
  if (!rules || year === decade)
    rules = eraRules(loadDecade(decade).running, decade);
  if (year >= firstCompleteYear && (!season || year === decade))
    season = hookSeasons(decade);
  const window = (size: number) =>
    yearsBetween(Math.max(firstYear, year - size + 1), year);
  const ceiling = upper(
    window(3).flatMap((y) =>
      starts
        .get(y)!
        .filter((s) => !s.postseason)
        .map((s) => s.pitches),
    ),
  );
  const samples = window(5).map((y) => workloads(starts.get(y)!));
  const drops = samples.flatMap((s) => s.drops);
  const matched = samples.flatMap((s) => s.matched);
  let allowance = 0;
  // Same pitcher workload draws and game seeds under each candidate policy.
  function replay(pool: number[], reduction: number | undefined, seed: number) {
    const random = seeded(seed);
    const pitches: number[] = [];
    for (let i = 0; i < 250; i++) {
      function side(j: number) {
        const starter = arm(0, pool[Math.floor(random() * pool.length)]);
        return manage(
          { name: String(j), lineup, starter, bullpen },
          new Map(),
          1,
          seed + 500 + i * 2 + j,
          undefined,
          {
            year,
            postseason: reduction !== undefined,
            hook: { ceiling, allowance, reduction: reduction ?? 0 },
          },
        ).team;
      }
      const { boxes } = simulate(
        [side(0), side(1)],
        annualRates[year].era,
        seed + i,
        false,
        rules,
      );
      for (const b of boxes) pitches.push(b.pitchers[0].pitches);
    }
    return pitches;
  }
  const observed = drops.length ? mean(drops) : 0;
  const seed = year * 10000;
  // Historical averages include starts cut short by the other hook rules.
  // Give the target back the mean shortfall measured with those rules active.
  const regular = samples.at(-1)!.regular;
  if (season) {
    const low = mean(season(year, seed + 3000, ceiling, 0));
    const high = mean(season(year, seed + 3000, ceiling, 16));
    if (high <= low) throw Error("Invalid allowance response " + year);
    allowance = Math.max(
      0,
      Math.round((16 * (mean(regular) - low)) / (high - low)),
    );
  } else {
    const baseline = replay(regular, undefined, seed + 3000);
    allowance = Math.max(0, Math.round(mean(regular) - mean(baseline)));
  }
  let reduction = 0,
    simulated = 0;
  if (drops.length) {
    const paired = mean(replay(matched, undefined, seed));
    const zero = paired - mean(replay(matched, 0, seed));
    const full = paired - mean(replay(matched, 16, seed));
    if (full <= zero) throw Error("Invalid hook response " + year);
    reduction = Math.round(
      Math.max(0, (16 * (observed - zero)) / (full - zero)),
    );
    simulated =
      mean(replay(matched, undefined, seed + 1000)) -
      mean(replay(matched, reduction, seed + 1000));
  }
  hooks[year] = { ceiling, allowance, reduction };

  const check = season
    ? season(year, year, ceiling, allowance)
    : replay(regular, undefined, seed + 2000);
  if (season) errors.push(mean(check) - mean(regular));
  output.push({
    year,
    ceiling,
    sim95: upper(check),
    allowance,
    actualMean: mean(regular).toFixed(1),
    simMean: mean(check).toFixed(1),
    matched: drops.length,
    observed: observed.toFixed(1),
    reduction,
    simulated: simulated.toFixed(1),
  });
}
console.table(output);
console.log("Full-season validation", {
  seasons: errors.length,
  meanError: mean(errors),
  meanAbsoluteError: mean(errors.map(Math.abs)),
  maximumAbsoluteError: Math.max(...errors.map(Math.abs)),
});
if (process.argv.includes("--export"))
  writeFileSync(
    new URL("../../../packages/engine/src/manager/hooks.json", import.meta.url),
    JSON.stringify(hooks, null, 2) + "\n",
  );
