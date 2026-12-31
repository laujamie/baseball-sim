/**
 * Compare catchers by what happens to the same pitchers with someone else
 * behind the plate.
 *
 * The consolidated logs name each game's starting catcher in every season, so
 * one method covers all eras. The starter is credited with the whole game.
 */
import { openArchive } from "./archives.ts";
import { addTo, getOrAdd } from "./collections.ts";
import { readCsv, selectColumns } from "./csv.ts";
import { hasPlayer, readPlayerId } from "./players.ts";
import { type ReceivingSpread, receivingSpread } from "../ratings/catching.ts";
import { decadeOf, firstYear, lastYear } from "./seasons.ts";

/** One pitcher's season with one catcher. */
export type Battery = {
  year: number;
  pitcher: number;
  catcher: number;
  pa: number;
  K: number;
  BB: number;
  /** Batters who reached without a home run. */
  reached: number;
  passes: number;
  caught: number;
  attempts: number;
};
export type BatteryEvent = "K" | "BB" | "passes";
type Running = { caught: number; attempts: number; reached: number };
export type CatchingLogs = {
  batteries: Battery[];
  /** Steals against each starting catcher, keyed by year then player. */
  running: Map<number, Map<number, Running>>;
  /** Starts at catcher and at any fielding position, by decade then player. */
  starts: Map<number, Map<number, { catcher: number; all: number }>>;
};

const fielders = [2, 3, 4, 5, 6, 7, 8, 9].map((n) => `start_f${n}` as const);

export async function readCatchingLogs(): Promise<CatchingLogs> {
  const catchers = new Map<string, number>();
  const running: CatchingLogs["running"] = new Map();
  const starts: CatchingLogs["starts"] = new Map();

  const team = selectColumns(
    "gid team stattype gametype p_h p_hr p_w p_hbp p_sb p_cs",
    ...fielders,
  );
  const teamstats = await openArchive("teamstats");
  for (const row of readCsv(await teamstats.read("teamstats.csv"), team)) {
    if (!isRegular(row, team)) continue;
    const year = readYear(row.text(team.gid));
    if (year < firstYear || year > lastYear) continue;
    const players = getOrAdd(starts, decadeOf(year), () => new Map());
    for (const fielder of fielders) {
      if (!hasPlayer(row, team[fielder])) continue;
      const line = getOrAdd(players, readPlayerId(row, team[fielder]), () => ({
        catcher: 0,
        all: 0,
      }));
      line.all++;
      if (fielder === "start_f2") line.catcher++;
    }
    if (!hasPlayer(row, team.start_f2)) continue;
    const catcher = readPlayerId(row, team.start_f2);
    catchers.set(row.text(team.gid) + row.text(team.team), catcher);
    if (row.isEmpty(team.p_sb) || row.isEmpty(team.p_cs)) continue;
    const caught = row.integer(team.p_cs);
    addTo(
      getOrAdd(
        getOrAdd(running, year, () => new Map()),
        catcher,
        () => ({ caught: 0, attempts: 0, reached: 0 }),
      ),
      {
        caught,
        attempts: caught + row.integer(team.p_sb),
        reached:
          row.integer(team.p_h) -
          row.integer(team.p_hr) +
          row.integer(team.p_w) +
          row.integer(team.p_hbp),
      },
    );
  }

  const arm = selectColumns(
    "gid id team stattype gametype p_bfp p_k p_w p_iw p_hbp p_h p_hr p_wp p_pb",
    "p_sb p_cs",
  );
  const required = [arm.p_bfp, arm.p_k, arm.p_w, arm.p_h];
  const batteries = new Map<string, Battery>();
  const pitching = await openArchive("pitching");
  for (const row of readCsv(await pitching.read("pitching.csv"), arm)) {
    if (!isRegular(row, arm) || !hasPlayer(row, arm.id)) continue;
    const catcher = catchers.get(row.text(arm.gid) + row.text(arm.team));
    if (catcher === undefined || required.some((c) => row.isEmpty(c))) continue;
    const year = readYear(row.text(arm.gid));
    const pitcher = readPlayerId(row, arm.id);
    const battery = getOrAdd(
      batteries,
      `${year}/${pitcher}/${catcher}`,
      () => ({
        year,
        pitcher,
        catcher,
        pa: 0,
        K: 0,
        BB: 0,
        reached: 0,
        passes: 0,
        caught: 0,
        attempts: 0,
      }),
    );
    // Intentional walks say nothing about the battery.
    const intentional = row.integer(arm.p_iw);
    const walks = row.integer(arm.p_w) - intentional;
    battery.pa += row.integer(arm.p_bfp) - intentional;
    battery.K += row.integer(arm.p_k);
    battery.BB += walks;
    battery.reached +=
      row.integer(arm.p_h) -
      row.integer(arm.p_hr) +
      walks +
      intentional +
      row.integer(arm.p_hbp);
    battery.passes += row.integer(arm.p_wp) + row.integer(arm.p_pb);
    if (row.isEmpty(arm.p_sb) || row.isEmpty(arm.p_cs)) continue;
    battery.caught += row.integer(arm.p_cs);
    battery.attempts += row.integer(arm.p_cs) + row.integer(arm.p_sb);
  }
  return { batteries: [...batteries.values()], running, starts };
}

function isRegular(
  row: { equals(column: number, text: string): boolean },
  columns: { gametype: number; stattype: number },
) {
  return (
    row.equals(columns.gametype, "regular") &&
    row.equals(columns.stattype, "value")
  );
}

/** Four year digits follow the three-character home team. */
function readYear(game: string) {
  return Number(game.slice(3, 7));
}

const iterations = 60;

/**
 * Estimate each catcher's relative effect on an event with a mixed model.
 *
 * A result combines the pitcher's career level, how far that season strayed
 * from it, and the catcher. All three lean toward their expected values, so a
 * comparison within one season counts most. A pitcher who changed catchers
 * between seasons still helps, with less weight because the pitcher may have
 * changed too.
 *
 * Rates are relative to the league that year. Pass a `key` to rate groups
 * other than whole careers, such as one catcher in one decade.
 */
export function catcherEffects<Key = number>(
  batteries: Battery[],
  event: BatteryEvent,
  {
    key = (b) => b.catcher as Key,
    expected = () => 0,
    spread = receivingSpread[event],
  }: {
    key?: (battery: Battery) => Key;
    expected?: (key: Key) => number;
    spread?: ReceivingSpread;
  } = {},
) {
  const opportunities = event === "passes" ? "reached" : "pa";
  const rows = batteries.filter((b) => b[opportunities] > 0);
  const league = new Map<number, { events: number; chances: number }>();
  for (const b of rows)
    addTo(
      getOrAdd(league, b.year, () => ({ events: 0, chances: 0 })),
      { events: b[event], chances: b[opportunities] },
    );

  const pitchers = indexer<number>();
  const seasons = indexer<string>();
  const catchers = indexer<Key>();
  const pitcherOf: number[] = [];
  const season = rows.map((b) => {
    const index = seasons.index(b.year + "/" + b.pitcher);
    pitcherOf[index] = pitchers.index(b.pitcher);
    return index;
  });
  const catcher = rows.map((b) => catchers.index(key(b)));
  const prior = catchers.values().map(expected);
  // Weights are inverse variances of a rate relative to the league's.
  const weight: number[] = [];
  const result = rows.map((b) => {
    const { events, chances } = league.get(b.year)!;
    const rate = events / chances;
    weight.push(rate ? (b[opportunities] * rate) / (1 - rate) : 0);
    return rate ? b[event] / b[opportunities] / rate - 1 : 0;
  });

  const seasonWeight = totals(season, weight, seasons.size());
  const catcherWeight = totals(catcher, weight, catchers.size());
  const drift = 1 / spread.season ** 2;
  // What each season says about the pitcher's career, allowing for drift.
  const careerShare = seasonWeight.map((w) => (w * drift) / (w + drift));
  const careerWeight = totals(pitcherOf, careerShare, pitchers.size());
  const effect = Float64Array.from(prior);

  for (let iteration = 0; iteration < iterations; iteration++) {
    const level = new Float64Array(seasons.size());
    for (const [i, s] of season.entries())
      level[s] += weight[i] * (result[i] - effect[catcher[i]]);
    const career = new Float64Array(pitchers.size());
    for (const [s, pitcher] of pitcherOf.entries())
      career[pitcher] += (level[s] * drift) / (seasonWeight[s] + drift);
    for (const [pitcher, w] of careerWeight.entries())
      career[pitcher] /= w + 1 / spread.career ** 2;
    for (const [s, pitcher] of pitcherOf.entries())
      level[s] =
        (level[s] + drift * career[pitcher]) / (seasonWeight[s] + drift);

    const sums = new Float64Array(catchers.size());
    for (const [i, c] of catcher.entries())
      sums[c] += weight[i] * (result[i] - level[season[i]]);
    const certainty = 1 / spread.catcher ** 2;
    for (const [c, sum] of sums.entries())
      effect[c] = (sum + certainty * prior[c]) / (catcherWeight[c] + certainty);
  }
  return new Map(catchers.values().map((id, i) => [id, effect[i]]));
}

function indexer<Key>() {
  const positions = new Map<Key, number>();
  return {
    index: (key: Key) => getOrAdd(positions, key, () => positions.size),
    size: () => positions.size,
    values: () => [...positions.keys()],
  };
}

function totals(groups: number[], weights: ArrayLike<number>, size: number) {
  const sums = new Float64Array(size);
  for (const [i, group] of groups.entries()) sums[group] += weights[i];
  return sums;
}
