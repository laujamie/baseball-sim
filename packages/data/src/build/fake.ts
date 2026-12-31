import {
  events,
  type CatcherDefense,
  type Speed,
  pitcherStyles,
  seeded,
  type Hand,
  type PitchCounts,
  type PitchProfile,
  type Rates,
  type RunningProfile,
  type StealDefense,
  type TransitionData,
} from "@eras/engine";
import { alignment, members, seasonCode } from "../membership.ts";
import type { AnnualLine, SplitCounts } from "../ratings/inputs.ts";
import { codes } from "../teams.ts";
import { schedule } from "./schedule.ts";

// Invented leagues in the same shape as the files the Retrosheet import writes.
// Real clubs and years keep the schedule and playoff rules honest. Players and
// statistics are made up, and every run produces the same numbers.
const firstYear = 1895;
const lastYear = 2026;
const franchises: string[] = [...codes, "BLN", "CL4", "LS3"];
const careerLength = 10;
const startsPerSeason = 60;

// Eight fielders, the DH, then a bench covering every position.
const fielding = [
  ["C"],
  ["1B"],
  ["2B"],
  ["3B"],
  ["SS"],
  ["OF"],
  ["OF"],
  ["OF"],
  ["1B"],
  ["C"],
  ["2B", "3B", "SS"],
  ["OF"],
  ["1B", "3B"],
];
const regulars = 9;
const substitutes: Record<number, number> = {
  0: 9,
  1: 12,
  2: 10,
  3: 10,
  4: 10,
  5: 11,
  6: 11,
  7: 11,
  8: 12,
};
const starterCount = 7;
const relieverCount = 10;
const firstStarter = 20;
const firstReliever = 40;

const round = (n: number, digits = 4) => Number(n.toFixed(digits));

function seasonLength(year: number) {
  const irregular: Record<number, number> = {
    1895: 133,
    1903: 139,
    1981: 110,
    1994: 114,
    2020: 60,
  };
  if (irregular[year]) return irregular[year];
  if (year < 1904) return 140;
  return year < 1962 ? 154 : 162;
}

function leagueRates(year: number) {
  const t = (year - firstYear) / (lastYear - firstYear);
  return {
    K: 0.09 + 0.13 * t,
    BB: 0.082,
    HBP: 0.01,
    "1B": 0.18 - 0.04 * t,
    "2B": 0.04 + 0.004 * t,
    "3B": 0.012 - 0.008 * t,
    HR: 0.006 + 0.025 * t,
  };
}
type Skill = ReturnType<typeof leagueRates>;

// Each roster slot turns over every ten years, at a different time from its
// neighbors. Every fourth player is traded to a paired club in mid-career.
function occupant(team: string, slot: number, year: number) {
  const elapsed = year - 1880 + ((slot * 3) % careerLength);
  const index = franchises.indexOf(team);
  const partner = franchises[index ^ 1];
  const traded =
    slot % 4 === 1 &&
    elapsed % careerLength >= careerLength / 2 &&
    members(year).includes(partner);
  const origin = traded ? index ^ 1 : index;
  return (
    (origin + 1) * 100_000 + slot * 100 + Math.floor(elapsed / careerLength)
  );
}

function person(id: number, pitcher: boolean) {
  const random = seeded(id);
  const roll = random();
  let hand: Hand = roll < 0.3 ? "L" : "R";
  if (!pitcher && roll > 0.9) hand = "B";
  const spread = (width: number) => 1 + (random() - 0.5) * width;
  const skill: Skill = {
    K: spread(0.6),
    BB: spread(0.6),
    HBP: spread(0.6),
    "1B": spread(0.2),
    "2B": spread(0.4),
    "3B": spread(0.8),
    HR: spread(pitcher ? 0.5 : 1.4),
  };
  return { name: "Player " + id, hand, skill };
}

function split(n: number, rates: Skill, random: () => number): SplitCounts {
  const count = (event: keyof Skill) =>
    Math.round(n * rates[event] * (0.9 + 0.2 * random()));
  const K = count("K"),
    BB = count("BB"),
    HBP = count("HBP");
  const SF = Math.round(n * 0.007);
  const hits = [count("1B"), count("2B"), count("3B"), count("HR")] as const;
  return [n, K, BB, HBP, ...hits, n - BB - HBP - SF, SF];
}

function stealDefense(random: () => number, prior: number): StealDefense {
  const attempts = Math.floor(random() * 60);
  const caught = Math.round(attempts * (0.15 + 0.3 * random()));
  const baseline = 0.3;
  const rate = (caught + prior * baseline) / (attempts + prior);
  return {
    attemptRatio: round(0.7 + 0.6 * random()),
    caught,
    attempts,
    caughtOdds: round((rate / (1 - rate)) * ((1 - baseline) / baseline)),
  };
}

function catcherDefense(random: () => number): CatcherDefense {
  const spread = (width: number) => round(1 + (random() - 0.5) * width);
  return {
    ...stealDefense(random, 60),
    receiving: {
      K: spread(0.06),
      BB: spread(0.1),
      passes: spread(0.4),
      starts: Math.floor(random() * 900),
    },
  };
}

function fakeSpeed(id: number, decade: number): Speed {
  const random = seeded(id * 11 + decade);
  const chances = Math.floor(random() * 250);
  return {
    rating: round((random() + random() - 1) * 0.8, 3),
    taken: Math.round(chances * (0.25 + 0.3 * random())),
    chances,
  };
}

// These describe a player's whole decade, so every club and role shares them.
function running(id: number, decade: number, catcher: boolean) {
  const random = seeded(id * 7 + decade);
  const attempts = Math.floor(random() ** 3 * 120);
  const stolen = Math.round(attempts * (0.55 + 0.35 * random()));
  const baseline = 0.7;
  const success = (stolen + 20 * baseline) / (attempts + 20);
  return {
    tendencies: {
      stolen,
      attempts,
      stealOdds: round((success / (1 - success)) * ((1 - baseline) / baseline)),
      steal: round(0.3 + attempts / 40, 3),
      bunt: round(0.5 + random(), 3),
      ...(catcher ? { catcher: catcherDefense(random) } : {}),
      speed: fakeSpeed(id, decade),
    },
    holdRunners: stealDefense(random, 20),
  };
}

type Usage = Pick<AnnualLine, "games" | "saves" | "holds" | "role">;
function annualLine(
  year: number,
  team: string,
  id: number,
  pa: number,
  usage: Usage,
  options: { catcher?: boolean; pitcherBatting?: boolean } = {},
): AnnualLine {
  const { role } = usage;
  const random = seeded(id * 211 + year * 3 + (role === "rp" ? 1 : 0));
  const pitcher = role !== "bat" || !!options.pitcherBatting;
  const { name, hand, skill } = person(id, pitcher);
  const league = leagueRates(year);
  // The default club is strong enough to reach the later playoff rounds.
  const edge = team === "LAD" ? 0.15 : 0;
  function rates(side: "L" | "R") {
    const same = hand === side || (hand === "B" && side === "R");
    const result = { ...league };
    for (const event of Object.keys(league) as (keyof Skill)[]) {
      const bad = event === "K";
      const platoon = same === (role !== "bat") ? 0.96 : 1.04;
      const favorable = role === "bat" ? !bad : bad;
      result[event] *= skill[event] * (bad ? 1 / platoon : platoon);
      result[event] *= favorable ? 1 + edge : 1 - edge;
      if (options.pitcherBatting) result[event] *= bad ? 1.6 : 0.5;
    }
    return result;
  }
  const lefties = Math.round(pa * (role === "bat" ? 0.28 : 0.42));
  const splits: [SplitCounts, SplitCounts] = [
    split(lefties, rates("L"), random),
    split(pa - lefties, rates("R"), random),
  ];
  const [, K, BB, HBP, singles, doubles, triples, HR] = splits[0].map(
    (n, i) => n + splits[1][i],
  );
  const decade = Math.floor(year / 10) * 10;
  const { tendencies, holdRunners } = running(id, decade, !!options.catcher);
  const base = {
    year,
    name,
    team,
    id,
    pa,
    hand,
    splits,
    K,
    BB,
    HBP,
    HR,
    hits: singles + doubles + triples + HR,
    doubles,
    triples,
    games: usage.games,
    saves: usage.saves,
    holds: usage.holds,
  };
  if (role === "bat") return { ...base, role, tendencies };
  return { ...base, role, holdRunners, pitches: Math.round(pa * 3.85) };
}

function club(team: string, year: number, pitchersBat: boolean) {
  const share = seasonLength(year) / 162;
  const bat = { games: 0, saves: 0, holds: 0, role: "bat" } as const;
  const lines: AnnualLine[] = [];
  const starters = Array.from({ length: starterCount }, (_, i) =>
    occupant(team, firstStarter + i, year),
  );
  // One club carries a player who both starts and bats every day.
  const twoWay = team === "LAA" && year >= 2010;
  const hitters = fielding.map((_, slot) =>
    twoWay && slot === regulars - 1 ? starters[0] : occupant(team, slot, year),
  );
  for (const [slot, id] of hitters.entries()) {
    const pa = Math.round((slot < regulars ? 610 - slot * 15 : 260) * share);
    lines.push(
      annualLine(year, team, id, pa, bat, {
        catcher: fielding[slot].includes("C"),
      }),
    );
  }
  const battersPerStart =
    34 - (12 * (year - firstYear)) / (lastYear - firstYear);
  for (const [i, id] of starters.entries()) {
    const games = Math.max(3, Math.round((i < 5 ? 30 - i : 9) * share));
    lines.push(
      annualLine(year, team, id, Math.round(games * battersPerStart), {
        games,
        saves: 0,
        holds: 0,
        role: "sp",
      }),
    );
    if (pitchersBat && !hitters.includes(id))
      lines.push(
        annualLine(year, team, id, games * 2, bat, { pitcherBatting: true }),
      );
  }
  const relievers = Array.from({ length: relieverCount }, (_, i) =>
    occupant(team, firstReliever + i, year),
  );
  // The last starter also works in relief.
  for (const [i, id] of [...relievers, starters.at(-1)!].entries()) {
    const games = Math.max(4, Math.round((64 - i * 4) * share));
    lines.push(
      annualLine(year, team, id, Math.round(games * 4.3), {
        games,
        saves: i === 0 ? Math.round(games / 2) : 0,
        holds: i === 1 || i === 2 ? Math.round(games / 3) : 0,
        role: "rp",
      }),
    );
  }
  const starts = Array.from({ length: startsPerSeason }, (_, game) => {
    const spot = game % 10 === 9;
    const starter = starters[spot ? 5 + (Math.floor(game / 10) % 2) : game % 5];
    const order = hitters.slice(0, regulars);
    const rested = game % regulars;
    order[rested] = hitters[substitutes[rested]];
    if (pitchersBat) order[regulars - 1] = starter;
    return [starter, ...order];
  });
  return { lines, starts };
}

function sum<T>(rows: T[], value: (row: T) => number) {
  return rows.reduce((total, row) => total + value(row), 0);
}
const outs = (r: AnnualLine) => r.pa - r.hits - r.BB - r.HBP;
const earnedRuns = (r: AnnualLine) =>
  Math.round(0.3 * (r.hits + r.BB + r.HBP) + 0.6 * r.HR);
const column = (r: AnnualLine, i: number) => r.splits[0][i] + r.splits[1][i];

function battedOuts(rest: number) {
  return { GO: rest * 0.48, FO: rest * 0.37, LO: rest * 0.15 };
}

function annualTotals(lines: AnnualLine[], games: number) {
  const bats = lines.filter((r) => r.role === "bat");
  const arms = lines.filter((r) => r.role !== "bat");
  const pa = sum(bats, (r) => r.pa);
  const known = {
    K: sum(bats, (r) => r.K) / pa,
    BB: sum(bats, (r) => r.BB) / pa,
    HBP: sum(bats, (r) => r.HBP) / pa,
    "1B": sum(bats, (r) => r.hits - r.HR - r.doubles - r.triples) / pa,
    "2B": sum(bats, (r) => r.doubles) / pa,
    "3B": sum(bats, (r) => r.triples) / pa,
    HR: sum(bats, (r) => r.HR) / pa,
  };
  const era: Rates = {
    ...known,
    ...battedOuts(1 - sum(Object.values(known), (n) => n)),
  };
  return {
    games,
    pa,
    era,
    outs: sum(arms, outs),
    er: sum(arms, earnedRuns),
    ab: sum(bats, (r) => column(r, 8)),
    sf: sum(bats, (r) => column(r, 9)),
    runs: games * 9,
  };
}

function compileCards(lines: AnnualLine[], decade: number) {
  const groups = new Map<string, AnnualLine[]>();
  for (const line of lines) {
    const key = [line.team, line.id, line.role].join("/");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(line);
  }
  const cards = [];
  const scorebook: Record<string, object> = {};
  for (const [key, rows] of groups) {
    const [first] = rows;
    // Pitchers' own batting lines never qualify for a card.
    if (first.role === "bat" && rows.every((r) => r.pa < 80)) continue;
    const total = (value: (row: AnnualLine) => number) => sum(rows, value);
    cards.push({
      decade,
      team: first.team,
      id: first.id,
      name: first.name,
      retro: "fake" + first.id,
      years: rows.map((r) => r.year),
      pa: total((r) => r.pa),
      totals: [
        total((r) => r.hits),
        total((r) => r.HR),
        total((r) => r.K),
        total((r) => r.BB),
        total((r) => r.hits + r.doubles + 2 * r.triples + 3 * r.HR),
      ],
      ...(first.role === "bat"
        ? { role: first.role, tendencies: first.tendencies }
        : {
            role: first.role,
            holdRunners: first.holdRunners,
            pitches: total((r) => (r.role === "bat" ? 0 : r.pitches)),
            g: total((r) => r.games),
            sv: total((r) => r.saves),
            holds: total((r) => r.holds),
          }),
    });
    scorebook[key] = {
      ab: total((r) => column(r, 8)),
      sf: total((r) => column(r, 9)),
      hbp: total((r) => r.HBP),
      outs: first.role === "bat" ? 0 : total(outs),
      // Early box scores often leave runs unclassified.
      er: decade < 1910 ? null : total(earnedRuns),
    };
  }
  return { cards, scorebook };
}

function fixtures(year: number): [number, string, string][] {
  const active = members(year);
  const american = new Set(
    Object.entries(alignment(year))
      .filter(([division]) => division.startsWith("AL"))
      .flatMap(([, clubs]) => clubs),
  );
  const isAL = (team: string) => american.has(seasonCode(team, year));
  const leagues =
    year >= 1997
      ? [active]
      : [active.filter(isAL), active.filter((team) => !isAL(team))];
  const openingDay = 90;
  return leagues
    .filter((league) => league.length)
    .flatMap((league) =>
      schedule(league).slice(0, (seasonLength(year) * league.length) / 2),
    )
    .sort((a, b) => a.day - b.day)
    .map(({ day, away, home }) => [openingDay + day, away, home]);
}

function postseasonHosts(year: number) {
  const hosts: Record<string, [string, string][]> = {};
  if (year >= 1903 && year !== 1904 && year !== 1994) {
    const [high, low] = year % 2 ? ["NYY", "SFG"] : ["SFG", "NYY"];
    hosts.worldseries = Array.from("HHAAA", (side) =>
      side === "H" ? [high, low] : [low, high],
    );
  }
  if (year >= 1969)
    hosts.lcs = [
      ["NYY", "ATH"],
      ["LAD", "PHI"],
    ];
  return hosts;
}

// Runner indices are 0 for the batter and 1–3 for the occupied bases.
function transitions() {
  const tables: TransitionData = {};
  for (let state = 0; state < 24; state++) {
    const before = Math.floor(state / 8);
    const on = [1, 2, 3].filter((base) => state & (1 << (base - 1)));
    const has = (base: number) => on.includes(base);
    // Moves map each surviving player to a base, with four meaning a run.
    function play(
      count: number,
      added: number,
      moves: Record<number, number>,
      tag = "",
    ): TransitionData[string][number] {
      if (before + added >= 3)
        return [count, 3 - before, [-1, -1, -1], [], 0, tag];
      const destinations = [-1, -1, -1];
      const scored: number[] = [];
      for (const player of [3, 2, 1, 0]) {
        const base = moves[player];
        if (base === undefined) continue;
        if (base === 4) scored.push(player);
        else destinations[base - 1] = player;
      }
      const rbi = tag === "wp" || tag === "gdp" ? 0 : scored.length;
      return [count, added, destinations, scored, rbi, tag];
    }
    const advance = (move: (base: number) => number) =>
      Object.fromEntries(on.map((base) => [base, Math.min(4, move(base))]));
    const hold = advance((base) => base);
    const up = advance((base) => base + 1);

    const run: TransitionData[string] = [[9000]];
    if (has(1) && !has(2)) {
      run.push(play(500, 0, { ...hold, 1: 2 }, "sb2"));
      const { 1: _caught, ...others } = hold;
      run.push(play(180, 1, others, "cs2"));
    }
    if (has(2) && !has(3)) {
      run.push(play(120, 0, { ...hold, 2: 3 }, "sb3"));
      const { 2: _caught, ...others } = hold;
      run.push(play(40, 1, others, "cs3"));
    }
    if (on.length) run.push(play(100, 0, up, "wp"));

    const singles = [
      play(400, 0, { ...advance((b) => (b === 1 ? 2 : 4)), 0: 1 }),
      play(300, 0, { ...up, 0: 1 }),
    ];
    if (has(1))
      singles.push(
        play(200, 0, { ...advance((b) => (b === 1 ? 3 : 4)), 0: 1 }),
      );

    const grounders = [play(600, 1, hold)];
    if (on.length && before < 2) {
      grounders.push(play(300, 1, up));
      grounders.push(play(40, 1, up, "sh"));
      if (has(1)) {
        const { 1: _out, ...others } = up;
        grounders.push(play(250, 2, others, "gdp"));
      }
    }
    const flies = [play(700, 1, hold)];
    if (has(3) && before < 2) flies.push(play(400, 1, { ...hold, 3: 4 }, "sf"));

    Object.assign(tables, {
      [state + ":run"]: run,
      [state + ":K"]: [play(1000, 1, hold)],
      [state + ":1B"]: singles,
      [state + ":2B"]: [
        play(600, 0, { ...advance((b) => (b === 1 ? 3 : 4)), 0: 2 }),
        play(400, 0, { ...advance(() => 4), 0: 2 }),
      ],
      [state + ":GO"]: grounders,
      [state + ":FO"]: flies,
      [state + ":LO"]: [play(1000, 1, hold)],
    });
  }
  return tables;
}

function runningTables(decade: number) {
  const tables = transitions();
  const known = leagueRates(decade);
  const league: Rates = {
    ...known,
    ...battedOuts(1 - sum(Object.values(known), (n) => n)),
  };
  const situations = Array.from({ length: 24 }, (_, state) => {
    const random = seeded(state);
    return Object.fromEntries(
      events.map((e) => [
        e,
        Math.round(20_000 * league[e] * (0.9 + 0.2 * random())),
      ]),
    ) as Rates;
  });
  // The later rules favor runners, but both periods add up to the full table.
  const period = (share: (count: number) => number): TransitionData =>
    Object.fromEntries(
      Object.entries(tables)
        .filter(([key]) => key.endsWith(":run"))
        .map(([key, rows]) => [
          key,
          rows.map(
            ([count, ...play]) =>
              [share(count), ...play] as (typeof rows)[number],
          ),
        ]),
    );
  const early = (count: number) =>
    Math.floor(count * (count > 1000 ? 0.5 : 0.4));
  const runnerPeriods: RunningProfile["runnerPeriods"] =
    decade === 2020
      ? { before2023: period(early), since2023: period((n) => n - early(n)) }
      : undefined;
  return { actual: {}, tables, situations, runnerPeriods };
}

function pitchTables(lines: AnnualLine[]) {
  const byStrikes = [
    { C: 2800, S: 800, F: 1100, X: 1400 },
    { C: 1400, S: 1200, F: 1700, X: 1900 },
    { C: 500, S: 1400, F: 2100, X: 2200 },
  ];
  const counts: PitchCounts[] = Array.from({ length: 12 }, (_, state) => ({
    B: state >= 9 ? 3000 : 3800,
    ...byStrikes[state % 3],
    H: 30,
  }));
  const profiles: Record<string, PitchProfile> = {};
  for (const { id, role } of lines) {
    const key = (role === "bat" ? "bat" : "arm") + "/" + id;
    if (profiles[key]) continue;
    const random = seeded(id * 13 + (role === "bat" ? 1 : 0));
    const near = () => round(0.9 + 0.2 * random(), 5);
    const effects = () =>
      Object.fromEntries(
        pitcherStyles.map((style) => [style, round(random() * 0.2 - 0.1)]),
      );
    profiles[key] = {
      B: near(),
      C: near(),
      S: near(),
      F: near(),
      X: near(),
      ground: near(),
      fly: near(),
      line: near(),
      flyGroundBalance: round(random() * 0.2 - 0.1, 7),
      ...(role === "bat"
        ? { KByStyle: effects(), BBByStyle: effects() }
        : { style: pitcherStyles[id % pitcherStyles.length] }),
    };
  }
  return { counts, profiles };
}

export function fakeSources() {
  const sources: Record<string, unknown> = {};
  const calendar: Record<number, object> = {};
  for (let decade = 1890; decade <= lastYear; decade += 10) {
    const history: AnnualLine[] = [];
    const rosters: Record<number, object> = {};
    const annual: Record<number, object> = {};
    const positions: Record<string, string[]> = {};
    const from = Math.max(firstYear, decade);
    for (let year = from; year < decade + 10 && year <= lastYear; year++) {
      const games = fixtures(year);
      calendar[year] = { games, hosts: postseasonHosts(year) };
      const american = Object.entries(alignment(year))
        .filter(([division]) => division.startsWith("AL"))
        .flatMap(([, clubs]) => clubs);
      const season: AnnualLine[] = [];
      const schedules: Record<string, number[][]> = {};
      for (const team of members(year)) {
        const designatedHitter =
          year === 2020 ||
          year >= 2022 ||
          (year >= 1973 && american.includes(seasonCode(team, year)));
        const { lines, starts } = club(team, year, !designatedHitter);
        season.push(...lines);
        schedules[team] = starts;
        for (const [slot, fields] of fielding.entries())
          positions[[decade, team, lines[slot].id].join("/")] = fields;
      }
      history.push(...season);
      rosters[year] = { schedules, wins: {} };
      annual[year] = annualTotals(season, games.length);
    }
    sources[decade + "s"] = {
      history,
      rosters,
      annual,
      positions,
      ...compileCards(history, decade),
    };
    sources[decade + "-running"] = runningTables(decade);
    if (decade >= 2000) sources[decade + "-pitches"] = pitchTables(history);
  }
  sources.calendar = calendar;
  return sources;
}
