import type { Batter, StealDefense } from "@eras/engine";
import type { DecadeFile, RetroCard } from "../build/source-files.ts";
import type { AnnualLine } from "../ratings/inputs.ts";
import { addTo, getOrAdd } from "./collections.ts";
import { round } from "./numbers.ts";
import {
  type AttemptRate,
  type PlayerRole,
  type PlayTotals,
  splitKey,
} from "./play-totals.ts";
import { emptyStats, type PlayerStats } from "./player-stats.ts";
import { playerId } from "./players.ts";
import type { Season, SeasonStint } from "./season.ts";

/** Qualify for a card by reaching these totals in any one season. */
const minimumPlateAppearances = 200;
const minimumWork = {
  sp: { games: 10, outs: 80 * 3 },
  rp: { games: 20, outs: 30 * 3 },
};
/** Relief outings were rare before 1910. */
const earlyReliefWork = { games: 4, outs: 10 * 3 };

// League-average opportunities added to steady small samples.
const priorAttempts = 20;
const priorSteals = 5;
const priorBunts = 3;
const priorCatcherAttempts = 60;
const priorPitcherAttempts = 20;
/** Used when a decade has no caught stealing records. */
const typicalStealSuccess = 0.7;
const typicalCaughtRate = 0.3;

/** Combine a decade's seasons into player cards and annual stat lines. */
export function buildDecade(decade: number, seasons: Season[]): DecadeFile {
  const ratings = new RunningRatings(seasons);
  const careers = groupCareers(seasons);
  const cards: RetroCard[] = [];
  const scorebook: DecadeFile["scorebook"] = {};
  const positions: DecadeFile["positions"] = {};
  for (const career of careers.values()) {
    const { team, player, role, years } = career;
    const id = playerId(player);
    if (career.positions.size)
      positions[[decade, team, id].join("/")] = [
        ...(positions[[decade, team, id].join("/")] ?? []),
        ...career.positions,
      ];
    if (!years.some(({ stats }) => qualifies(role, stats, decade))) continue;
    const stats = career.stats;
    cards.push({
      ...describeRole(role, player, stats, ratings),
      decade,
      team,
      id,
      retro: player,
      name: years[years.length - 1].name,
      years: years.map(({ year }) => year),
      pa: stats.pa,
      totals: [
        stats.hits,
        stats.homers,
        stats.strikeouts,
        stats.walks,
        stats.hits + stats.doubles + 2 * stats.triples + 3 * stats.homers,
      ],
    });
    const incomplete = incompleteStats(stats, role);
    scorebook[[team, id, role].join("/")] = {
      ...(incomplete.length && { incomplete }),
      ab: stats.atBats,
      sf: stats.sacrificeFlies,
      hbp: stats.hitByPitch,
      outs: stats.outs,
      er:
        stats.unclassifiedRuns || stats.unknownRunGames
          ? null
          : stats.earnedRuns,
    };
  }
  for (const [key, names] of Object.entries(positions))
    positions[key] = [...new Set(names)].sort();

  return {
    scorebook,
    history: seasons.flatMap(({ year, stints }) =>
      groupByTeam(stints).map((stint) => annualLine(year, stint, ratings)),
    ),
    rosters: Object.fromEntries(seasons.map((s) => [s.year, s.records])),
    annual: Object.fromEntries(seasons.map((s) => [s.year, s.totals])),
    cards,
    positions,
  };
}

function incompleteStats(s: PlayerStats, role: PlayerRole) {
  const fields: Record<string, number> = {
    H: s.hitPA,
    BB: s.walkPA,
    HR: s.homerPA,
    HBP: s.hbpPA,
  };
  if (role === "bat")
    Object.assign(fields, {
      AB: s.abPA,
      SF: s.flyPA,
      "2B": s.doublePA,
      "3B": s.triplePA,
    });
  else fields.K = s.trackedStrikeoutPA;
  return Object.keys(fields).filter((key) => fields[key] < s.pa);
}

type Career = {
  team: string;
  player: string;
  role: PlayerRole;
  years: { year: number; name: string; stats: PlayerStats }[];
  stats: PlayerStats;
  positions: Set<string>;
};

/** Pool each player's seasons with one franchise in one role. */
function groupCareers(seasons: Season[]) {
  const careers = new Map<string, Career>();
  for (const { year, stints } of seasons) {
    for (const stint of groupByTeam(stints)) {
      const { team, player, role, name, stats } = stint;
      const career = getOrAdd(careers, splitKey(team, player, role), () => ({
        team,
        player,
        role,
        years: [],
        stats: emptyStats(),
        positions: new Set<string>(),
      }));
      if (career.years.at(-1)?.year === year)
        throw Error(`${player} appears twice for ${team} in ${year}`);
      career.years.push({ year, name, stats });
      addTo(career.stats, stats);
      for (const position of stint.positions) career.positions.add(position);
    }
  }
  return careers;
}

/** List clubs in order of first appearance, keeping each club's players together. */
function groupByTeam(stints: SeasonStint[]) {
  const teams = new Map<string, SeasonStint[]>();
  for (const stint of stints) getOrAdd(teams, stint.team, () => []).push(stint);
  return [...teams.values()].flat();
}

function qualifies(role: PlayerRole, stats: PlayerStats, decade: number) {
  if (role === "bat") return stats.pa >= minimumPlateAppearances;
  const { games, outs } =
    role === "rp" && decade < 1910 ? earlyReliefWork : minimumWork[role];
  return stats.games >= games && stats.outs >= outs;
}

function describeRole(
  role: PlayerRole,
  player: string,
  stats: PlayerStats,
  ratings: RunningRatings,
) {
  if (role === "bat") return { role, tendencies: ratings.tendencies(player) };
  return {
    role,
    holdRunners: ratings.pitcher(player),
    pitches: stats.pitches,
    g: stats.games,
    sv: stats.saves,
    holds: stats.holds,
  };
}

function annualLine(
  year: number,
  { player, stats, role, ...stint }: SeasonStint,
  ratings: RunningRatings,
): AnnualLine {
  const {
    walkPA,
    hbpPA,
    homerPA,
    hitPA,
    doublePA,
    triplePA,
    balls,
    missingK,
    inPlayHits,
    doubleChances,
    knownDoubles,
    tripleChances,
    knownTriples,
  } = stats;
  const partial = [walkPA, hbpPA, homerPA, hitPA, doublePA, triplePA].some(
    (n) => n < stats.pa,
  );
  const usage =
    role === "bat"
      ? { role, tendencies: ratings.tendencies(player) }
      : { role, holdRunners: ratings.pitcher(player), pitches: stats.pitches };
  return {
    ...usage,
    year,
    name: stint.name,
    games: stats.games,
    saves: stats.saves,
    holds: stats.holds,
    team: stint.team,
    id: playerId(player),
    pa: stats.pa,
    hand: stint.hand,
    splits: stint.splits,
    K: stats.strikeouts,
    trackedStrikeoutPA: stats.trackedStrikeoutPA,
    ...(partial && {
      coverage: {
        walkPA,
        hbpPA,
        homerPA,
        balls,
        missingK,
        inPlayHits,
        doubleChances,
        knownDoubles,
        tripleChances,
        knownTriples,
      },
    }),
    BB: stats.walks,
    HBP: stats.hitByPitch,
    HR: stats.homers,
    hits: stats.hits,
    doubles: stats.doubles,
    triples: stats.triples,
  };
}

type StealRecord = { caught: number; allowed: number };

/** Steal and bunt ratings, pooled across every club a player had in a decade. */
class RunningRatings {
  private readonly runners = new Map<string, PlayerStats>();
  private readonly league = emptyStats();
  private readonly stealSuccess: number;
  private readonly pitchers: Map<string, StealDefense>;
  private readonly catchers: Map<string, StealDefense>;

  constructor(seasons: Season[]) {
    const pitching = new Map<string, StealRecord>();
    const catching = new Map<string, StealRecord>();
    const noRecord = () => ({ caught: 0, allowed: 0 });
    for (const { stints, catching: games } of seasons) {
      for (const { role, player, stats } of stints) {
        if (role === "bat") {
          addTo(getOrAdd(this.runners, player, emptyStats), stats);
          addTo(this.league, stats);
        } else {
          addTo(getOrAdd(pitching, player, noRecord), {
            caught: stats.caughtStealing,
            allowed: stats.stealsAllowed,
          });
        }
      }
      for (const { catcher, caught, allowed } of games)
        addTo(getOrAdd(catching, catcher, noRecord), { caught, allowed });
    }
    const { trackedSteals, trackedAttempts } = this.league;
    this.stealSuccess =
      trackedSteals > 0 && trackedSteals < trackedAttempts
        ? trackedSteals / trackedAttempts
        : typicalStealSuccess;
    this.pitchers = rateDefenders(
      pitching,
      poolAttempts(seasons, "P"),
      priorPitcherAttempts,
    );
    this.catchers = rateDefenders(
      catching,
      poolAttempts(seasons, "C"),
      priorCatcherAttempts,
    );
  }

  pitcher(player: string) {
    return this.pitchers.get(player)!;
  }

  tendencies(player: string): Batter["tendencies"] {
    const { league, stealSuccess } = this;
    const runner = this.runners.get(player)!;
    const expectedAttempts =
      (runner.stealChances * league.stealAttempts) / (league.stealChances || 1);
    const expectedBunts =
      (runner.buntPA * league.sacrificeBunts) / (league.buntPA || 1);
    const success =
      (runner.trackedSteals + priorAttempts * stealSuccess) /
      (runner.trackedAttempts + priorAttempts);
    const catcher = this.catchers.get(player);
    return {
      ...(catcher && { catcher }),
      stolen: runner.trackedSteals,
      attempts: runner.trackedAttempts,
      stealOdds: round(odds(success) / odds(stealSuccess), 4),
      steal: round(
        (runner.stealAttempts + priorSteals) / (expectedAttempts + priorSteals),
        3,
      ),
      bunt: round(
        (runner.sacrificeBunts + priorBunts) / (expectedBunts + priorBunts),
        3,
      ),
    };
  }
}

function odds(rate: number) {
  return rate / (1 - rate);
}

function poolAttempts(
  seasons: Season[],
  position: keyof PlayTotals["stealAttempts"],
) {
  const pooled = new Map<string, AttemptRate>();
  for (const { stealAttempts } of seasons)
    for (const [player, rate] of stealAttempts[position])
      addTo(
        getOrAdd(pooled, player, () => ({ actual: 0, expected: 0 })),
        rate,
      );
  return pooled;
}

function rateDefenders(
  records: Map<string, StealRecord>,
  attemptRates: Map<string, AttemptRate>,
  prior: number,
) {
  const total = { caught: 0, allowed: 0 };
  for (const record of records.values()) addTo(total, record);
  const league =
    total.caught && total.allowed
      ? total.caught / (total.caught + total.allowed)
      : typicalCaughtRate;
  const ratings = new Map<string, StealDefense>();
  for (const [player, { caught, allowed }] of records) {
    const attempts = caught + allowed;
    const rate = (caught + prior * league) / (attempts + prior);
    const { actual, expected } = attemptRates.get(player) ?? {
      actual: 0,
      expected: 0,
    };
    ratings.set(player, {
      attemptRatio: round(
        (actual + priorAttempts) / (expected + priorAttempts),
        4,
      ),
      caught,
      attempts,
      caughtOdds: round(odds(rate) / odds(league), 4),
    });
  }
  return ratings;
}
