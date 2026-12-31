/**
 * Check the catcher model against Retrosheet. See docs/calibration.md.
 *
 *   pnpm audit:catchers            ratings, experience and throwing
 *   pnpm audit:catchers --workload hitting and throwing after heavy use
 */
import {
  type Battery,
  type BatteryEvent,
  catcherEffects,
  type CatchingLogs,
  decadeOf,
  getOrAdd,
  openArchive,
  readCatchingLogs,
  readCsv,
  selectColumns,
  sum,
} from "@eras/data/import";
import {
  expectedCatching,
  receivingSpread,
  relativeCaughtOdds,
} from "@eras/data/catching";
import { catcherFatigue, recoverWorkload } from "@eras/game/catchers";

const events = ["K", "BB", "passes"] as const;
const opportunities = (b: Battery, event: BatteryEvent) =>
  event === "passes" ? b.reached : b.pa;

type Point = { group: string | number; x: number; y: number; weight: number };

/**
 * Weighted slope of y on x within groups, with a standard error that allows
 * uneven noise. Groups absorb the quality of a pitcher or player-season.
 */
function slopeWithin(points: Point[]) {
  const groups = new Map<
    string | number,
    { x: number; y: number; w: number }
  >();
  for (const { group, x, y, weight } of points) {
    const total = getOrAdd(groups, group, () => ({ x: 0, y: 0, w: 0 }));
    total.x += weight * x;
    total.y += weight * y;
    total.w += weight;
  }
  const centered = points.map(({ group, x, y, weight }) => {
    const { x: sumX, y: sumY, w } = groups.get(group)!;
    return { x: x - sumX / w, y: y - sumY / w, weight };
  });
  const spread = sum(centered.map(({ x, weight }) => weight * x * x));
  const slope =
    sum(centered.map(({ x, y, weight }) => weight * x * y)) / spread;
  const noise = sum(
    centered.map(({ x, y, weight }) => (weight * x * (y - slope * x)) ** 2),
  );
  return { slope, error: Math.sqrt(noise) / spread, gain: slope ** 2 * spread };
}

const show = ({ slope, error }: { slope: number; error: number }) =>
  `${slope.toFixed(3)} ± ${error.toFixed(3)}`;

const decadeKey = (b: Battery) => decadeOf(b.year) + "/" + b.catcher;

/** A catcher's starts in the decade named by a `decadeKey`. */
function startsFor(logs: CatchingLogs, key: string) {
  const [decade, catcher] = key.split("/").map(Number);
  return logs.starts.get(decade)?.get(catcher) ?? { catcher: 0, all: 0 };
}

/** Ways to judge a pitcher, by how far a season may stray from the career. */
const baselines = {
  "careers and seasons": {},
  "single seasons": { season: 10 },
  "careers only": { season: 0.01 },
};

/**
 * Hide a tenth of all seasons at a time, rate each catcher on the rest, and
 * predict how the same pitchers did with different catchers in the hidden
 * ones. A slope of one means ratings hold in full. The gain is the squared
 * error the ratings remove, in units of the expected noise.
 */
function auditCarryover(logs: CatchingLogs) {
  const periods = [
    [1890, 1969],
    [1970, 1999],
    [2000, 2026],
  ];
  for (const event of events) {
    const expected = (key: string) =>
      expectedCatching(startsFor(logs, key))[event];
    for (const [baseline, change] of Object.entries(baselines)) {
      const everyone: (Point & { year: number })[] = [];
      const newPitchers: typeof everyone = [];
      for (let fold = 0; fold < 10; fold++) {
        const known = logs.batteries.filter((b) => b.year % 10 !== fold);
        const effects = catcherEffects(known, event, {
          key: decadeKey,
          expected,
          spread: { ...receivingSpread[event], ...change },
        });
        const together = new Set(known.map((b) => b.pitcher + "/" + b.catcher));
        const hidden = new Map<number, Battery[]>();
        for (const b of logs.batteries)
          if (b.year % 10 === fold && opportunities(b, event) > 0)
            getOrAdd(hidden, b.year, () => []).push(b);
        for (const [year, season] of hidden) {
          const mean =
            sum(season.map((b) => b[event])) /
            sum(season.map((b) => opportunities(b, event)));
          if (!mean) continue;
          for (const b of season) {
            const key = decadeKey(b);
            const effect = effects.get(key);
            if (effect === undefined) continue;
            const point = {
              year,
              group: year + "/" + b.pitcher,
              x: effect - expected(key),
              y: b[event] / opportunities(b, event) / mean - expected(key),
              weight: (opportunities(b, event) * mean) / (1 - mean),
            };
            everyone.push(point);
            if (!together.has(b.pitcher + "/" + b.catcher))
              newPitchers.push(point);
          }
        }
      }
      const line: Record<string, string> = {};
      for (const [first, last] of periods) {
        const inPeriod = ({ year }: { year: number }) =>
          year >= first && year <= last;
        const all = slopeWithin(everyone.filter(inPeriod));
        line[`${first}–${last}`] =
          `${show(all)}, new pitchers ${show(slopeWithin(newPitchers.filter(inPeriod)))}, gain ${all.gain.toFixed(0)}`;
      }
      console.log(event, "from", baseline, line);
    }
  }
}

/** Compare catchers by how often they started there and elsewhere. */
function auditExperience(logs: CatchingLogs) {
  function label(b: Battery): string {
    const { catcher, all } = startsFor(logs, decadeKey(b));
    if (catcher / all < 0.25) return "Mostly at other positions";
    if (catcher < 20) return "Under 20 starts";
    return catcher < 80 ? "20–79 starts" : "80 or more starts";
  }
  const members = new Map<string, Set<string>>();
  for (const b of logs.batteries)
    getOrAdd(members, label(b), () => new Set()).add(decadeKey(b));
  const rows = new Map<string, Record<string, string | number>>();
  for (const [name, { size }] of members) rows.set(name, { catchers: size });

  for (const event of events) {
    // Rate each group as if it were one catcher, without shrinking it.
    const spread = { ...receivingSpread[event], catcher: 10 };
    const observed = catcherEffects(logs.batteries, event, {
      key: label,
      spread,
    });
    // Replace every result with its expectation to compare like with like.
    const modeled = catcherEffects(
      logs.batteries.map((b) => ({
        ...b,
        [event]:
          0.1 *
          opportunities(b, event) *
          (1 + expectedCatching(startsFor(logs, decadeKey(b)))[event]),
      })),
      event,
      { key: label, spread },
    );
    const regular = "80 or more starts";
    for (const [name, row] of rows)
      row[event] =
        `${percent(observed.get(name)! - observed.get(regular)!)} (model ${percent(modeled.get(name)! - modeled.get(regular)!)})`;
  }

  const throwing = new Map<string, Throwing & { league: number }>();
  for (const decade of logs.starts.keys()) {
    const batteries = logs.batteries.filter((b) => decadeOf(b.year) === decade);
    const league = caughtRate(batteries);
    // The 1890s have no caught stealing records.
    if (!league) continue;
    for (const b of batteries) {
      const line = getOrAdd(throwing, label(b), () => ({
        caught: 0,
        attempts: 0,
        league: 0,
      }));
      line.caught += b.caught;
      line.attempts += b.attempts;
      line.league += b.attempts * league;
    }
  }
  for (const [name, row] of rows) {
    const { caught, attempts, league } = throwing.get(name)!;
    console.log(name, {
      ...row,
      caught: `${percent(caught / attempts)} against ${percent(league / attempts)}`,
    });
  }
}

const percent = (n: number) => (100 * n).toFixed(1) + "%";

type Throwing = { caught: number; attempts: number };

function pooledThrowing(
  batteries: Battery[],
  player: "catcher" | "pitcher" = "catcher",
) {
  const lines = new Map<number, Throwing>();
  for (const b of batteries) {
    const line = getOrAdd(lines, b[player], () => ({ caught: 0, attempts: 0 }));
    line.caught += b.caught;
    line.attempts += b.attempts;
  }
  return lines;
}

function caughtRate(lines: Iterable<Throwing>) {
  const all = [...lines];
  return sum(all.map((l) => l.caught)) / sum(all.map((l) => l.attempts));
}

/**
 * Rate pitchers and catchers on alternate seasons of a decade and predict the
 * others. The coefficients are the weights each rating deserves on log odds.
 */
function auditThrowing(logs: CatchingLogs, first: number, last: number) {
  const rows: { x: number[]; caught: number; attempts: number }[] = [];
  for (let decade = first; decade <= last; decade += 10) {
    for (const parity of [0, 1]) {
      const inDecade = logs.batteries.filter(
        (b) => decadeOf(b.year) === decade && b.attempts,
      );
      const rated = inDecade.filter((b) => b.year % 2 === parity);
      const league = caughtRate(rated);
      const catchers = pooledThrowing(rated);
      const pitchers = pooledThrowing(rated, "pitcher");
      const none = { caught: 0, attempts: 0 };
      for (const b of inDecade) {
        if (b.year % 2 === parity) continue;
        const rating = (line = none) =>
          Math.log(relativeCaughtOdds(line, league, 0));
        rows.push({
          x: [
            1,
            rating(pitchers.get(b.pitcher)),
            rating(catchers.get(b.catcher)),
          ],
          caught: b.caught,
          attempts: b.attempts,
        });
      }
    }
  }
  const [, pitcher, catcher] = logistic(rows);
  console.log(`${first}s–${last}s`, {
    pitcher: pitcher.toFixed(2),
    catcher: catcher.toFixed(2),
  });
}

/** Newton's method for a grouped logistic regression. */
function logistic(rows: { x: number[]; caught: number; attempts: number }[]) {
  const size = rows[0].x.length;
  let weights = Array<number>(size).fill(0);
  for (let step = 0; step < 10; step++) {
    const gradient = Array<number>(size).fill(0);
    const curvature = gradient.map(() => Array<number>(size).fill(0));
    for (const { x, caught, attempts } of rows) {
      const p = 1 / (1 + Math.exp(-sum(x.map((v, i) => v * weights[i]))));
      for (let i = 0; i < size; i++) {
        gradient[i] += x[i] * (caught - attempts * p);
        for (let j = 0; j < size; j++)
          curvature[i][j] += attempts * p * (1 - p) * x[i] * x[j];
      }
    }
    const change = solve(curvature, gradient);
    weights = weights.map((w, i) => w + change[i]);
  }
  return weights;
}

/** Gaussian elimination. The matrix is positive definite. */
function solve(matrix: number[][], right: number[]) {
  const rows = matrix.map((row, i) => [...row, right[i]]);
  for (let i = 0; i < rows.length; i++) {
    for (let j = 0; j < rows.length; j++) {
      if (i === j) continue;
      const factor = rows[j][i] / rows[i][i];
      rows[j] = rows[j].map((value, k) => value - factor * rows[i][k]);
    }
  }
  return rows.map((row, i) => row[rows.length] / row[i]);
}

/**
 * Follow each catcher's workload with the game's own rule, then compare games
 * within a player-season. Center fielders show how much of the change comes
 * from playing every day at any position.
 */
async function auditWorkload() {
  const teams = selectColumns(
    "gid team stattype gametype date number start_f2 start_f8 p_sb p_cs",
  );
  type Start = { game: string; day: number; order: number } & Throwing;
  const starts = {
    catcher: new Map<string, Start[]>(),
    center: new Map<string, Start[]>(),
  };
  const teamstats = await openArchive("teamstats");
  for (const row of readCsv(await teamstats.read("teamstats.csv"), teams)) {
    if (
      !row.equals(teams.gametype, "regular") ||
      !row.equals(teams.stattype, "value")
    )
      continue;
    const date = row.text(teams.date);
    const year = date.slice(0, 4);
    const day =
      Date.UTC(+year, +date.slice(4, 6) - 1, +date.slice(6)) / 86_400_000;
    if (+year < 1901 || !Number.isFinite(day)) continue;
    const known = !row.isEmpty(teams.p_sb) && !row.isEmpty(teams.p_cs);
    const caught = known ? row.integer(teams.p_cs) : 0;
    const start = {
      game: row.text(teams.gid),
      day,
      order: row.integer(teams.number),
      caught,
      attempts: known ? caught + row.integer(teams.p_sb) : 0,
    };
    for (const [position, column] of [
      ["catcher", teams.start_f2],
      ["center", teams.start_f8],
    ] as const)
      if (!row.isEmpty(column))
        getOrAdd(
          starts[position],
          year + "/" + row.text(column),
          () => [],
        ).push(start);
  }

  const bat = selectColumns(
    "gid id stattype gametype b_pa b_h b_d b_t b_hr b_w b_hbp",
  );
  const lines = new Map<string, { pa: number; value: number }>();
  const days = new Map<string, { pa: number; value: number }>();
  const batting = await openArchive("batting");
  for (const row of readCsv(await batting.read("batting.csv"), bat)) {
    if (
      !row.equals(bat.gametype, "regular") ||
      !row.equals(bat.stattype, "value")
    )
      continue;
    const [pa, hits, doubles, triples, homers, walks, hitBatters] = [
      bat.b_pa,
      bat.b_h,
      bat.b_d,
      bat.b_t,
      bat.b_hr,
      bat.b_w,
      bat.b_hbp,
    ].map((column) => row.integer(column));
    const value =
      0.7 * (walks + hitBatters) +
      0.88 * (hits - doubles - triples - homers) +
      1.25 * doubles +
      1.58 * triples +
      2.03 * homers;
    const game = row.text(bat.gid);
    lines.set(game + "/" + row.text(bat.id), { pa, value });
    const day = getOrAdd(days, game.slice(3, 11), () => ({ pa: 0, value: 0 }));
    day.pa += pa;
    day.value += value;
  }

  for (const [position, players] of Object.entries(starts)) {
    const hitting: Point[] = [];
    const throwing: Point[] = [];
    for (const [group, games] of players) {
      if (games.length < 60) continue;
      games.sort((a, b) => a.day - b.day || a.order - b.order);
      const id = group.slice(5);
      let workload = 0;
      games.forEach(({ game, day, caught, attempts }, i) => {
        if (i) workload = recoverWorkload(workload + 1, day - games[i - 1].day);
        const x = catcherFatigue(workload, false);
        const line = lines.get(game + "/" + id);
        const league = days.get(game.slice(3, 11));
        if (line?.pa && league)
          hitting.push({
            group,
            x,
            y: line.value / line.pa - league.value / league.pa,
            weight: line.pa,
          });
        if (attempts)
          throwing.push({ group, x, y: caught / attempts, weight: attempts });
      });
    }
    const rate =
      sum(throwing.map((p) => p.y * p.weight)) /
      sum(throwing.map((p) => p.weight));
    console.log(position, {
      "wOBA at full workload": show(slopeWithin(hitting)),
      ...(position === "catcher" && {
        "caught stealing at full workload": show(slopeWithin(throwing)),
        "average caught stealing": rate.toFixed(3),
      }),
    });
  }
}

if (process.argv.includes("--workload")) await auditWorkload();
else {
  const logs = await readCatchingLogs();
  console.log("Predicting hidden seasons from the rest of the decade");
  auditCarryover(logs);
  console.log(
    "\nCatchers by experience, relative to regulars with the same pitchers",
  );
  auditExperience(logs);
  console.log("\nWeights on relative caught-stealing odds");
  auditThrowing(logs, 1910, 1990);
  auditThrowing(logs, 2000, 2020);
}
