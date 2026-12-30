import type { Batter, StealDefense } from "@eras/engine";
import type { DecadeFile, RetroCard } from "../build/source-files.ts";
import type { AnnualLine } from "../ratings/inputs.ts";
import { addTo, getOrAdd } from "./collections.ts";
import { roundHalfToEven } from "./numbers.ts";
import {
  type StealAttemptsAgainst,
  type PlayerRole,
  type PlayTotals,
  splitKey,
} from "./play-totals.ts";
import { emptyStats, type PlayerStats } from "./player-stats.ts";
import { playerId } from "./players.ts";
import type { Season, SeasonStint } from "./season.ts";

const minimumSeasonPlateAppearances = 200;
const minimumSeasonWork = {
  sp: { games: 10, outs: 80 * 3 },
  rp: { games: 20, outs: 30 * 3 },
};
const minimumSeasonReliefWorkBefore1910 = { games: 4, outs: 10 * 3 };

const leagueAveragePrior = {
  attempts: 20,
  steals: 5,
  bunts: 3,
  catcherAttempts: 60,
  pitcherAttempts: 20,
};
const stealSuccessWithoutRecords = 0.7;
const caughtRateWithoutRecords = 0.3;

export function buildDecade(decade: number, seasons: Season[]): DecadeFile {
  const ratings = new DecadeRunningRatings(seasons);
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
    scorebook[[team, id, role].join("/")] = {
      ab: stats.atBats,
      sf: stats.sacrificeFlies,
      hbp: stats.hitByPitch,
      outs: stats.outs,
      er: stats.runsWithoutEarnedRecord ? null : stats.earnedRuns,
    };
  }
  for (const [key, names] of Object.entries(positions))
    positions[key] = [...new Set(names)].sort();

  return {
    scorebook,
    history: seasons.flatMap(({ year, stints }) =>
      keepTeammatesTogether(stints).map((stint) =>
        annualLine(year, stint, ratings),
      ),
    ),
    rosters: Object.fromEntries(seasons.map((s) => [s.year, s.records])),
    annual: Object.fromEntries(seasons.map((s) => [s.year, s.totals])),
    cards,
    positions,
  };
}

type Career = {
  team: string;
  player: string;
  role: PlayerRole;
  years: { year: number; name: string; stats: PlayerStats }[];
  stats: PlayerStats;
  positions: Set<string>;
};

function groupCareers(seasons: Season[]) {
  const careers = new Map<string, Career>();
  for (const { year, stints } of seasons) {
    for (const stint of keepTeammatesTogether(stints)) {
      const { franchise: team, player, role, name, stats } = stint;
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

function keepTeammatesTogether(stints: SeasonStint[]) {
  const teams = new Map<string, SeasonStint[]>();
  for (const stint of stints)
    getOrAdd(teams, stint.franchise, () => []).push(stint);
  return [...teams.values()].flat();
}

function qualifies(role: PlayerRole, stats: PlayerStats, decade: number) {
  if (role === "bat") return stats.pa >= minimumSeasonPlateAppearances;
  const { games, outs } =
    role === "rp" && decade < 1910
      ? minimumSeasonReliefWorkBefore1910
      : minimumSeasonWork[role];
  return stats.games >= games && stats.outs >= outs;
}

function describeRole(
  role: PlayerRole,
  player: string,
  stats: PlayerStats,
  ratings: DecadeRunningRatings,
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
  ratings: DecadeRunningRatings,
): AnnualLine {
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
    team: stint.franchise,
    id: playerId(player),
    pa: stats.pa,
    hand: stint.hand,
    splits: stint.splits,
    K: stats.strikeouts,
    BB: stats.walks,
    HBP: stats.hitByPitch,
    HR: stats.homers,
    hits: stats.hits,
    doubles: stats.doubles,
    triples: stats.triples,
  };
}

type StealRecord = { caught: number; allowed: number };

class DecadeRunningRatings {
  private readonly runners = new Map<string, PlayerStats>();
  private readonly league = emptyStats();
  private readonly stealSuccess: number;
  private readonly pitchers: Map<string, StealDefense>;
  private readonly catchers: Map<string, StealDefense>;

  constructor(seasons: Season[]) {
    const pitching = new Map<string, StealRecord>();
    const catching = new Map<string, StealRecord>();
    const noRecord = () => ({ caught: 0, allowed: 0 });
    for (const { stints, catcherGames } of seasons) {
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
      for (const { catcher, caught, allowed } of catcherGames)
        addTo(getOrAdd(catching, catcher, noRecord), { caught, allowed });
    }
    const { stealsWithCaughtRecorded, attemptsWithCaughtRecorded } =
      this.league;
    this.stealSuccess =
      stealsWithCaughtRecorded > 0 &&
      stealsWithCaughtRecorded < attemptsWithCaughtRecorded
        ? stealsWithCaughtRecorded / attemptsWithCaughtRecorded
        : stealSuccessWithoutRecords;
    this.pitchers = rateDefenders(
      pitching,
      poolAttempts(seasons, "P"),
      leagueAveragePrior.pitcherAttempts,
    );
    this.catchers = rateDefenders(
      catching,
      poolAttempts(seasons, "C"),
      leagueAveragePrior.catcherAttempts,
    );
  }

  pitcher(player: string) {
    return this.pitchers.get(player)!;
  }

  tendencies(player: string): Batter["tendencies"] {
    const { league, stealSuccess } = this;
    const runner = this.runners.get(player)!;
    const expectedAttempts =
      (timesReachedWithoutHomer(runner) * league.stealAttempts) /
      timesReachedWithoutHomer(league);
    const expectedBunts = (runner.pa * league.sacrificeBunts) / league.pa;
    const success =
      (runner.stealsWithCaughtRecorded +
        leagueAveragePrior.attempts * stealSuccess) /
      (runner.attemptsWithCaughtRecorded + leagueAveragePrior.attempts);
    const catcher = this.catchers.get(player);
    return {
      ...(catcher && { catcher }),
      stolen: runner.stealsWithCaughtRecorded,
      attempts: runner.attemptsWithCaughtRecorded,
      stealOdds: roundHalfToEven(odds(success) / odds(stealSuccess), 4),
      steal: roundHalfToEven(
        (runner.stealAttempts + leagueAveragePrior.steals) /
          (expectedAttempts + leagueAveragePrior.steals),
        3,
      ),
      bunt: roundHalfToEven(
        (runner.sacrificeBunts + leagueAveragePrior.bunts) /
          (expectedBunts + leagueAveragePrior.bunts),
        3,
      ),
    };
  }
}

function timesReachedWithoutHomer(stats: PlayerStats) {
  return stats.hits - stats.homers + stats.walks + stats.hitByPitch;
}

function odds(rate: number) {
  return rate / (1 - rate);
}

function poolAttempts(
  seasons: Season[],
  position: keyof PlayTotals["stealAttempts"],
) {
  const pooled = new Map<string, StealAttemptsAgainst>();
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
  attemptRates: Map<string, StealAttemptsAgainst>,
  prior: number,
) {
  const total = { caught: 0, allowed: 0 };
  for (const record of records.values()) addTo(total, record);
  const league =
    total.caught && total.allowed
      ? total.caught / (total.caught + total.allowed)
      : caughtRateWithoutRecords;
  const ratings = new Map<string, StealDefense>();
  for (const [player, { caught, allowed }] of records) {
    const attempts = caught + allowed;
    const rate = (caught + prior * league) / (attempts + prior);
    const { actual, expected } = attemptRates.get(player) ?? {
      actual: 0,
      expected: 0,
    };
    ratings.set(player, {
      attemptRatio: roundHalfToEven(
        (actual + leagueAveragePrior.attempts) /
          (expected + leagueAveragePrior.attempts),
        4,
      ),
      caught,
      attempts,
      caughtOdds: roundHalfToEven(odds(rate) / odds(league), 4),
    });
  }
  return ratings;
}
