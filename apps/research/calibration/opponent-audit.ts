import { members, seasonCode } from "@eras/data";
import {
  isMainThread,
  Worker,
  workerData,
  parentPort,
} from "node:worker_threads";
import { blendedOpponents } from "../baselines/opponents.ts";
import { annualRates, history, schedule, seasonRecords } from "@eras/data/node";
import { fill, season } from "@eras/game";
import type { simulate } from "@eras/engine";

const count = Number(process.argv[2] ?? 500);
const year = Number(process.argv[3] ?? 2024);
const team = "LAD";
if (!Number.isSafeInteger(count) || count < 1 || !annualRates[year])
  throw Error("Expected a positive season count and a supported year");
const active = members(year);
const actual = seasonRecords(year);
const workers = Math.min(5, count);
const models = ["blended", "individual"] as const;
function totals() {
  return {
    runs: 0,
    wins: {} as Record<string, number>,
    players: {} as Record<string, number[]>,
  };
}
type Totals = ReturnType<typeof totals>;
function observe(result: Totals, boxes: ReturnType<typeof simulate>["boxes"]) {
  for (const box of boxes) {
    result.runs += box.runs;
    if (box.name === seasonCode(team, year)) continue;
    function add(
      name: string,
      role: string,
      n: number,
      homers: number,
      k: number,
    ) {
      const line = (result.players[[box.name, role, name].join("/")] ??= [
        0, 0, 0, 0,
      ]);
      line[0]++;
      line[1] += n;
      line[2] += homers;
      line[3] += k;
    }
    for (const h of box.hitters) if (h.PA) add(h.name, "bat", h.PA, h.HR, h.K);
    for (const [i, p] of box.pitchers.entries())
      if (p.BF) add(p.name, i ? "rp" : "sp", p.BF, p.HR, p.K);
  }
}
async function run(worker: number) {
  const { windows } = await import("@eras/data/windows");
  const era = { ...windows.find((w) => w.seasons[year])!, draws: [year] };
  const blended = {
    ...era,
    legends: Object.fromEntries(blendedOpponents(era.d, era.era)[year]),
  };
  const roster = fill(era.pool, team);
  const games = schedule();
  const results = { blended: totals(), individual: totals() };
  for (let i = worker; i < count; i += workers) {
    for (const model of models) {
      const total = results[model];
      const sim = season(
        model === "blended" ? blended : era,
        games,
        team,
        roster,
        i + 1,
        model === "blended",
      );
      sim.advance(sim.length, (boxes) => observe(total, boxes));
      for (const c of sim.standings())
        total.wins[c.name] = (total.wins[c.name] ?? 0) + c.w;
    }
  }
  return results;
}
function summarize(parts: Totals[], shared: Set<string>) {
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  const sum = (get: (part: Totals) => number) =>
    parts.reduce((n, p) => n + get(p), 0) / count;
  const wins = (code: string) => sum((p) => p.wins[seasonCode(code, year)]);
  const opponents = active.filter((c) => c !== team);
  const lines = history
    .filter(
      (r) => r.year === year && r.team !== team && active.includes(r.team),
    )
    .map((r) => {
      const key = [seasonCode(r.team, year), r.role, r.name].join("/");
      const [g, pa, hr, k] = [0, 1, 2, 3].map((i) =>
        sum((p) => p.players[key]?.[i] ?? 0),
      );
      return {
        ...r,
        shared: shared.has(key),
        g,
        volume: pa,
        hrRate: hr / pa,
        kRate: k / pa,
      };
    });
  function usage(role: string) {
    const rows = lines.filter((r) => r.role === role);
    return {
      represented: rows.filter((r) => r.g).length,
      total: rows.length,
      mae: mean(
        rows.map((r) =>
          Math.abs(role === "bat" ? r.volume - r.pa : r.g - r.games),
        ),
      ),
    };
  }
  const hitters = lines.filter(
    (r) => r.role === "bat" && r.pa >= 200 && r.volume && r.shared,
  );
  const pitchers = lines.filter(
    (r) => r.role !== "bat" && r.pa >= 150 && r.volume && r.shared,
  );
  return {
    runs:
      sum((p) => p.runs) /
      active.reduce((n, c) => n + actual.schedules[c].length, 0),
    userWins: wins(team),
    winMAE: mean(opponents.map((c) => Math.abs(wins(c) - actual.wins[c]))),
    hitters: usage("bat"),
    starters: usage("sp"),
    relievers: usage("rp"),
    hr600MAE: mean(hitters.map((r) => 600 * Math.abs(r.hrRate - r.HR / r.pa))),
    bats: hitters.length,
    kPctMAE: mean(pitchers.map((r) => 100 * Math.abs(r.kRate - r.K / r.pa))),
    arms: pitchers.length,
  };
}
if (isMainThread) {
  const results = await Promise.all(
    Array.from(
      { length: workers },
      (_, i) =>
        new Promise<Awaited<ReturnType<typeof run>>>((resolve, reject) => {
          new Worker(new URL(import.meta.url), {
            workerData: i,
            argv: process.argv.slice(2),
          })
            .on("error", reject)
            .on("message", resolve);
        }),
    ),
  );
  const shared = new Set(
    Object.keys(results[0].blended.players).filter((key) =>
      models.every((model) => results.some((r) => r[model].players[key]?.[1])),
    ),
  );
  console.log(
    JSON.stringify(
      {
        year,
        count,
        actualRuns: annualRates[year].runs / (2 * annualRates[year].games),
        ...Object.fromEntries(
          models.map((model) => [
            model,
            summarize(
              results.map((r) => r[model]),
              shared,
            ),
          ]),
        ),
      },
      null,
      2,
    ),
  );
} else parentPort!.postMessage(await run(workerData));
