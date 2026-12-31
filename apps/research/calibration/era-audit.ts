import { blendedOpponents } from "../baselines/opponents.ts";
import { measures } from "./measures.ts";
import { poolTables, readRunningSeason } from "@eras/data/import";
import { codes, schedule, decades, loadDecade } from "@eras/data/node";
import {
  rotationSize,
  automaticRunnerFrom,
  runnerRules,
  eraRules,
  simulate,
  seeded,
  drawSeed,
  type Rules,
  manage,
  type History,
} from "@eras/engine";
import { writeFileSync } from "node:fs";
import {
  isMainThread,
  Worker,
  parentPort,
  workerData,
} from "node:worker_threads";
// The previous rules used the 2025 season for every era.
async function previousRules() {
  return runnerRules(poolTables([await readRunningSeason(2025)]));
}

const n = Number(process.argv[2] ?? 100);
const offset = Number(process.argv[3] ?? 1000);
if (
  !Number.isSafeInteger(n) ||
  n < 1 ||
  !Number.isSafeInteger(offset) ||
  offset < 0
)
  throw Error(
    "Expected a positive season count and a non-negative seed offset",
  );
const games = schedule();
async function replayRepresentativeLeague(d: number, variant: string) {
  const { era, draws, running, actual } = loadDecade(d);
  const rivals = blendedOpponents(d, era);
  async function variantRules() {
    if (variant === "previous") return previousRules();
    if (variant === "running") return runnerRules(running.tables);
    return eraRules(running, d);
  }
  const base = await variantRules();
  const totals = {
    runs: 0,
    pa: 0,
    games: 0,
    stealPlays: 0,
    caughtPlays: 0,
    runnerOuts: 0,
    gdp: 0,
    firstSingles: 0,
    firstThird: 0,
    secondSingles: 0,
    secondHome: 0,
    firstDoubles: 0,
    firstHome: 0,
  };
  const counts: Record<string, number> = {};
  const rules: Rules = {
    ...base,
    automaticRunner: d >= automaticRunnerFrom,
    transition(event, bases, outs, batter, random, needed, tactics, situation) {
      const move = base.transition(
        event,
        bases,
        outs,
        batter,
        random,
        needed,
        tactics,
        situation,
      );
      if (event !== "run") {
        totals.pa++;
        counts[event] = (counts[event] ?? 0) + 1;
      }
      if (!move) return;
      if (move.tag?.startsWith("sb")) totals.stealPlays++;
      if (move.tag?.startsWith("cs")) totals.caughtPlays++;
      if (move.dp) totals.gdp++;
      if (event === "run") totals.runnerOuts += move.outs - outs;
      if (event === "1B" && bases[0]) {
        totals.firstSingles++;
        if (move.bases[2] === bases[0]) totals.firstThird++;
      }
      if (event === "1B" && bases[1]) {
        totals.secondSingles++;
        if (move.scored.includes(bases[1])) totals.secondHome++;
      }
      if (event === "2B" && bases[0]) {
        totals.firstDoubles++;
        if (move.scored.includes(bases[0])) totals.firstHome++;
      }
      return move;
    },
  };
  let pitches = 0;
  const seasons = [];
  for (let i = 0; i < n; i++) {
    const rng = seeded(100000 + offset + i);
    const year = draws[Math.floor(((i + 0.5) * draws.length) / n)];
    const teams = rivals[year];
    const clubs = new Map(
      codes.map((code) => [
        code,
        {
          history: new Map() as History,
          rotation: Math.floor(rng() * rotationSize),
        },
      ]),
    );
    const start = totals.runs;
    for (const { away, home, day } of games) {
      const sides = [away, home].map((code) => {
        const t = teams.get(code)!,
          c = clubs.get(code)!;
        return manage(
          { ...t, starter: t.rotation[c.rotation++ % rotationSize] },
          c.history,
          day,
          drawSeed(rng),
          undefined,
          { year, postseason: false },
        );
      });
      const { boxes } = simulate(
        [sides[0].team, sides[1].team],
        era,
        drawSeed(rng),
        false,
        rules,
      );
      for (const [j, b] of boxes.entries()) {
        sides[j].finish(b.pitchers);
        totals.runs += b.runs;
        for (const line of b.pitchers) pitches += line.pitches;
      }
      totals.games++;
    }
    seasons.push({ year, runs: (totals.runs - start) / (games.length * 2) });
  }
  const pitchStats: Record<string, number> = {};
  const historical: Record<string, number> = {};
  if (rules.pitchCounts) {
    const totalsByCount = rules.pitchCounts.map((row) =>
      Object.values(row).reduce((sum, n) => sum + n, 0),
    );
    historical.pitchesPerPA =
      totalsByCount.reduce((sum, n) => sum + n, 0) / totalsByCount[0];
    pitchStats.pitchesPerPA = pitches / totals.pa;
  }
  return {
    d,
    variant,
    counts,
    actual: { ...measures(actual), ...historical },
    sim: { ...measures(totals), ...pitchStats },
    seasons,
  };
}
if (isMainThread) {
  const results = await Promise.all(
    // The comparison baselines cover the original pitch-tracked eras.
    decades
      .filter((d) => d >= 2000)
      .flatMap((d) =>
        ["previous", "running", "calibrated"].map(
          (variant) =>
            new Promise<Awaited<ReturnType<typeof replayRepresentativeLeague>>>(
              (resolve, reject) => {
                new Worker(new URL(import.meta.url), {
                  workerData: { d, variant },
                  argv: process.argv.slice(2),
                })
                  .on("error", reject)
                  .on("message", resolve);
              },
            ),
        ),
      ),
  );
  writeFileSync(
    new URL("era-audit.json", import.meta.url),
    JSON.stringify({ n, offset, results }),
  );
  for (const r of results)
    console.log(
      r.d,
      r.variant,
      ...Object.keys(r.sim).map((k) => {
        const metric = k as keyof typeof r.sim;
        return (
          k + " " + r.sim[metric].toFixed(4) + "/" + r.actual[metric].toFixed(4)
        );
      }),
    );
} else
  parentPort!.postMessage(
    await replayRepresentativeLeague(workerData.d, workerData.variant),
  );
