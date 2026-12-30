import type { Hand, Rates } from "@eras/engine";
import type { AnnualTotals } from "../build/source-files.ts";
import type { TeamRecords } from "../build/season-clubs.ts";
import { addTo } from "./collections.ts";
import { selectColumns } from "./csv.ts";
import {
  emptyPlayTotals,
  emptySplits,
  type PlayerRole,
  type PlayTotals,
  splitKey,
  type SplitsByOpponentHand,
  totalPlays,
} from "./play-totals.ts";
import {
  emptyStats,
  findStarts,
  type PlayerStats,
  type PlayerStint,
  totalPlayers,
} from "./player-stats.ts";
import { hasIdentifiedPlayer, readPlayerId } from "./players.ts";
import { openSeason, type SeasonTables, teamPlayer } from "./season-tables.ts";
import { firstCompleteYear, franchise } from "./seasons.ts";

export type SeasonStint = {
  franchise: string;
  player: string;
  name: string;
  role: PlayerRole;
  hand: Hand;
  stats: PlayerStats;
  splits: SplitsByOpponentHand;
  positions: string[];
};
export type Season = Pick<PlayTotals, "stealAttempts"> &
  Pick<SeasonTables, "catcherGames"> & {
    year: number;
    totals: AnnualTotals;
    records: TeamRecords;
    stints: SeasonStint[];
  };

const positionNames: Record<number, string> = {
  2: "C",
  3: "1B",
  4: "2B",
  5: "3B",
  6: "SS",
  7: "OF",
  8: "OF",
  9: "OF",
};
const estimatedEarnedShare = 0.7;
const typicalOutShares = { ground: 0.5, fly: 0.35, line: 0.15 };

export async function readSeason(year: number): Promise<Season> {
  const tables = await openSeason(year);
  const { playByPlay, games } = tables;
  const plays = playByPlay
    ? await totalPlays(playByPlay, year, games, findStarts(tables))
    : emptyPlayTotals();
  const players = totalPlayers(tables, plays);
  const stints = describeStints(tables, plays, players);
  const totals = leagueTotals(tables, plays, players);
  console.log(year, totals.games, "games", totals.pa, "plate appearances");
  return {
    year,
    totals,
    records: readRecords(tables),
    stints,
    stealAttempts: plays.stealAttempts,
    catcherGames: tables.catcherGames,
  };
}

function readRecords(tables: SeasonTables): TeamRecords {
  const { year, games } = tables;
  const order = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `start_l${n}` as const);
  const line = selectColumns("gametype stattype team win start_f1", ...order);
  const lineup = [line.start_f1, ...order.map((slot) => line[slot])];
  const schedules: Record<string, number[][]> = {};
  const wins: Record<string, number> = {};
  let starts = 0;
  for (const row of tables.acceptedRows("teamstats", line)) {
    const team = franchise(row.text(line.team));
    wins[team] = (wins[team] ?? 0) + Number(row.isSet(line.win));
    const complete = lineup.every((player) => hasIdentifiedPlayer(row, player));
    if (!complete && year < firstCompleteYear) continue;
    (schedules[team] ??= []).push(
      lineup.map((player) => readPlayerId(row, player)),
    );
    starts++;
  }
  if (year >= firstCompleteYear && starts !== 2 * games.size)
    throw Error("Missing lineups in " + year);
  return { schedules, wins };
}

function describeStints(
  tables: SeasonTables,
  plays: PlayTotals,
  players: PlayerStint[],
) {
  return players.map(({ team, player, role, stats }): SeasonStint => {
    const biography = tables.players.get(player);
    if (!biography) throw Error(`Unknown player ${player} in ${tables.year}`);
    const positions = [
      ...(tables.fieldingPositions.get(teamPlayer(team, player)) ?? []),
    ];
    return {
      franchise: franchise(team),
      player,
      name: biography.name,
      role,
      hand: role === "bat" ? biography.bats : biography.throws,
      stats,
      splits: plays.splits.get(splitKey(team, player, role)) ?? emptySplits(),
      positions: [...new Set(positions.map((n) => positionNames[n]))].sort(),
    };
  });
}

function leagueTotals(
  { year, games }: SeasonTables,
  plays: PlayTotals,
  players: PlayerStint[],
): AnnualTotals {
  const total = (stints: PlayerStint[]) =>
    stints.reduce((sum, { stats }) => addTo(sum, stats), emptyStats());
  const batting = total(players.filter((p) => p.role === "bat"));
  const pitching = total(players.filter((p) => p.role !== "bat"));
  if (year >= firstCompleteYear) {
    requireSameEventsMadeAndAllowed(year, batting, pitching);
    const starts = total(players.filter((p) => p.role === "sp")).games;
    if (starts !== 2 * games.size) throw Error("Missing starters in " + year);
    if (new Set(players.map((p) => franchise(p.team))).size !== 30)
      throw Error("Expected 30 clubs in " + year);
  }
  const earnedRunsForFipBaseline =
    pitching.earnedRuns +
    estimatedEarnedShare * pitching.runsWithoutEarnedRecord;
  return {
    games: games.size,
    pa: batting.pa,
    ab: batting.atBats,
    sf: batting.sacrificeFlies,
    outs: pitching.outs,
    er: earnedRunsForFipBaseline,
    runs: batting.runs,
    era: eventRates(year, batting, plays.outTypes),
  };
}

function requireSameEventsMadeAndAllowed(
  year: number,
  batting: PlayerStats,
  pitching: PlayerStats,
) {
  const shared = [
    "pa",
    "atBats",
    "hits",
    "doubles",
    "triples",
    "homers",
    "walks",
    "strikeouts",
    "hitByPitch",
    "runs",
  ] as const;
  for (const stat of shared)
    if (batting[stat] !== pitching[stat])
      throw Error(
        `${year} ${stat} differ: ${batting[stat]} batting, ${pitching[stat]} pitching`,
      );
}

function eventRates(
  year: number,
  batting: PlayerStats,
  outTypes: PlayTotals["outTypes"],
): Rates {
  const { pa, homers, doubles, triples } = batting;
  const reached = batting.walks + batting.hitByPitch + batting.hits;
  const otherOuts = pa - batting.strikeouts - reached;
  const shares = recordedOrTypicalOutShares(year, pa, outTypes);
  return {
    K: batting.strikeouts / pa,
    BB: batting.walks / pa,
    HBP: batting.hitByPitch / pa,
    HR: homers / pa,
    "1B": (batting.hits - homers - doubles - triples) / pa,
    "2B": doubles / pa,
    "3B": triples / pa,
    GO: (otherOuts * shares.ground) / pa,
    FO: (otherOuts * shares.fly) / pa,
    LO: (otherOuts * shares.line) / pa,
  };
}

function recordedOrTypicalOutShares(
  year: number,
  pa: number,
  outTypes: PlayTotals["outTypes"],
) {
  const { ground, fly, line } = outTypes;
  const classified = ground + fly + line;
  const groundShare = ground / classified;
  const isWellRecorded =
    classified > pa * 0.4 && groundShare > 0.3 && groundShare < 0.65;
  if (isWellRecorded)
    return {
      ground: groundShare,
      fly: fly / classified,
      line: line / classified,
    };
  if (year >= firstCompleteYear)
    throw Error("Unexpected batted-out types in " + year);
  return typicalOutShares;
}
