import type { Hand, Rates } from "@eras/engine";
import type { AnnualTotals } from "../build/source-files.ts";
import type { TeamRecords } from "../build/season-clubs.ts";
import type { SplitCounts } from "../ratings/inputs.ts";
import { addTo } from "./collections.ts";
import { selectColumns } from "./csv.ts";
import {
  emptyPlayTotals,
  emptySplits,
  type PlayerRole,
  type PlayTotals,
  splitKey,
  totalPlays,
} from "./play-totals.ts";
import {
  emptyStats,
  findStarts,
  type PlayerStats,
  type PlayerStint,
  totalPlayers,
} from "./player-stats.ts";
import { hasPlayer, readPlayerId } from "./players.ts";
import { openSeason, type SeasonTables, teamPlayer } from "./season-tables.ts";
import { firstCompleteYear, franchise } from "./seasons.ts";

/** A player's season with one club, in one role. */
export type SeasonStint = {
  /** Franchise code, which stays the same when a club moves. */
  team: string;
  player: string;
  name: string;
  role: PlayerRole;
  hand: Hand;
  stats: PlayerStats;
  splits: [SplitCounts, SplitCounts];
  positions: string[];
};
export type Season = Pick<PlayTotals, "stealAttempts"> &
  Pick<SeasonTables, "catching"> & {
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
/** Share of unclassified runs treated as earned in the league baseline. */
const earnedShare = 0.7;

export async function readSeason(year: number): Promise<Season> {
  const tables = await openSeason(year);
  const plays = tables.plays
    ? await totalPlays(tables.plays, year, tables.games, findStarts(tables))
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
    catching: tables.catching,
  };
}

/** Starting pitcher and batting order for each game, with each club's wins. */
function readRecords({ rows, year, games }: SeasonTables): TeamRecords {
  const order = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `start_l${n}` as const);
  const line = selectColumns("gametype stattype team win start_f1", ...order);
  const lineup = [line.start_f1, ...order.map((slot) => line[slot])];
  const schedules: Record<string, number[][]> = {};
  const wins: Record<string, number> = {};
  let starts = 0;
  for (const row of rows("teamstats", line)) {
    const team = franchise(row.text(line.team));
    wins[team] = (wins[team] ?? 0) + Number(row.isSet(line.win));
    const complete = lineup.every((player) => hasPlayer(row, player));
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
      ...(tables.positions.get(teamPlayer(team, player)) ?? []),
    ];
    return {
      team: franchise(team),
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

export function leagueTotals(
  { year, games }: SeasonTables,
  plays: PlayTotals,
  players: PlayerStint[],
): AnnualTotals {
  const total = (stints: PlayerStint[]) =>
    stints.reduce((sum, { stats }) => addTo(sum, stats), emptyStats());
  const batting = total(players.filter((p) => p.role === "bat"));
  const pitching = total(players.filter((p) => p.role !== "bat"));
  if (year >= firstCompleteYear) {
    checkBalance(year, batting, pitching);
    const starts = total(players.filter((p) => p.role === "sp")).games;
    if (starts !== 2 * games.size) throw Error("Missing starters in " + year);
    if (new Set(players.map((p) => franchise(p.team))).size !== 30)
      throw Error("Expected 30 clubs in " + year);
  }
  return {
    games: games.size,
    pa: batting.pa,
    ab: batting.atBats * (batting.pa / batting.abPA),
    flyPA: batting.flyPA,
    sf: batting.sacrificeFlies,
    outs: pitching.outs,
    // Estimate only the league FIP baseline, never a player's ERA.
    er: pitching.earnedRuns + earnedShare * pitching.unclassifiedRuns,
    runs: batting.runs * (batting.pa / batting.runPA),
    era: eventRates(year, batting, plays.outTypes),
  };
}

/** In complete seasons, hitters and pitchers must record the same events. */
function checkBalance(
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
  const { pa } = batting;
  const K = batting.strikeouts / batting.trackedStrikeoutPA;
  const BB = batting.walks / batting.walkPA;
  const HBP = batting.hitByPitch / batting.hbpPA;
  const HR = batting.homers / batting.homerPA;
  const doubles = batting.doubles / batting.doublePA;
  const triples = batting.triples / batting.triplePA;
  const hits = batting.hits / batting.hitPA;
  const otherOuts = 1 - K - BB - HBP - hits;
  const shares = outShares(year, pa, outTypes);
  return {
    K,
    BB,
    HBP,
    HR,
    "1B": hits - HR - doubles - triples,
    "2B": doubles,
    "3B": triples,
    GO: otherOuts * shares.ground,
    FO: otherOuts * shares.fly,
    LO: otherOuts * shares.line,
  };
}

/** Use typical shares when a season rarely records how outs were made. */
function outShares(year: number, pa: number, outTypes: PlayTotals["outTypes"]) {
  const { ground, fly, line } = outTypes;
  const classified = ground + fly + line;
  const groundShare = ground / classified;
  if (classified > pa * 0.4 && groundShare > 0.3 && groundShare < 0.65)
    return {
      ground: groundShare,
      fly: fly / classified,
      line: line / classified,
    };
  if (year >= firstCompleteYear)
    throw Error("Unexpected batted-out types in " + year);
  return { ground: 0.5, fly: 0.35, line: 0.15 };
}
