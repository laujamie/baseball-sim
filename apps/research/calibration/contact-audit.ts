// Replay the same schedules and seeds with the fly-ground term switched off.
import { windows } from "@eras/data/windows";
import { schedule } from "@eras/data/node";
import { fill, season } from "@eras/game";

const count = Number(process.argv[2] ?? 8);
if (!Number.isSafeInteger(count) || count < 1)
  throw Error("Expected a positive number of season pairs per decade");
const games = schedule();
const team = "LAD";

function replay(era: (typeof windows)[number], seed: number) {
  const sim = season(era, games, team, fill(era.pool, team), seed);
  let runs = 0,
    hits = 0,
    homers = 0,
    pa = 0;
  sim.advance(sim.length, (boxes) => {
    for (const box of boxes) {
      runs += box.runs;
      for (const h of box.hitters) {
        hits += h.H;
        homers += h.HR;
        pa += h.PA;
      }
    }
  });
  return {
    runs: runs / (2 * era.calendars[sim.year].games.length),
    hits: hits / pa,
    homers: homers / pa,
  };
}

for (const era of windows) {
  const baseline: typeof era = JSON.parse(
    JSON.stringify(era, (key, value) =>
      key === "flyGroundBalance" ? undefined : value,
    ),
  );
  const pairs = Array.from({ length: count }, (_, i) => {
    const seed = 300000 + i;
    return { before: replay(baseline, seed), after: replay(era, seed) };
  });
  for (const metric of ["runs", "hits", "homers"] as const) {
    const mean = (values: number[]) =>
      values.reduce((a, b) => a + b, 0) / count;
    const before = mean(pairs.map((p) => p.before[metric]));
    const after = mean(pairs.map((p) => p.after[metric]));
    const change = after - before;
    const se =
      count > 1
        ? Math.sqrt(
            mean(
              pairs.map(
                (p) => (p.after[metric] - p.before[metric] - change) ** 2,
              ),
            ) /
              (count - 1),
          )
        : undefined;
    console.log(era.d, metric, { before, after, change, se });
  }
}
