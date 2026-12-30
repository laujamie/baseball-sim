import type { Hand } from "@eras/engine";
import { type Archive, openArchive } from "./archives.ts";
import { getOrAdd } from "./collections.ts";
import { type CsvRow, readCsv, selectColumns } from "./csv.ts";
import { type LogTable, readDailyLog } from "./daily-logs.ts";
import { firstCompleteYear, usesDailyLogs } from "./seasons.ts";

export type Biography = { name: string; bats: Hand; throws: Hand };

type LogColumns = Record<string, number> & {
  gametype: number;
  stattype: number;
};

/**
 * One season's box scores. Annual archives and consolidated logs store players,
 * games and fielding differently, so this hides which one a season came from.
 */
export type SeasonTables = {
  year: number;
  /** Present when the season has play-by-play. */
  plays?: Archive;
  /** Regular-season rows, keeping only the accepted value for each statistic. */
  rows(table: LogTable, columns: LogColumns): Iterable<CsvRow>;
  games: Set<string>;
  /** Keyed by Retrosheet code. */
  players: Map<string, Biography>;
  /** Fielding positions, 2 to 9, keyed by team and player code. */
  positions: Map<string, Set<number>>;
  /** Stolen base records for catchers, one entry per game. */
  catching: { catcher: string; caught: number; allowed: number }[];
};

export async function openSeason(year: number): Promise<SeasonTables> {
  return usesDailyLogs(year) ? openDailyLogs(year) : openAnnualArchive(year);
}

async function openAnnualArchive(year: number): Promise<SeasonTables> {
  const archive = await openArchive(year);
  const read = (table: string) => archive.read(`${year}${table}.csv`);
  const logs: Record<LogTable, Buffer> = {
    batting: await read("batting"),
    pitching: await read("pitching"),
    teamstats: await read("teamstats"),
  };

  const game = selectColumns("gid", "gametype");
  const games = new Set<string>();
  for (const row of readCsv(await read("gameinfo"), game))
    if (row.equals(game.gametype, "regular")) games.add(row.text(game.gid));

  const positions: SeasonTables["positions"] = new Map();
  const catching: SeasonTables["catching"] = [];
  const line = selectColumns(
    "id",
    "team",
    "d_pos",
    "d_cs",
    "d_sb",
    "gametype",
    "stattype",
  );
  const fielding = await read("fielding");
  for (const row of regularRows(fielding, line, year)) {
    // Unknown positions are marked "?" and fail the checks below.
    const position = Number(row.text(line.d_pos));
    const player = row.text(line.id);
    if (position >= 2 && position <= 9)
      getOrAdd(
        positions,
        teamPlayer(row.text(line.team), player),
        () => new Set(),
      ).add(position);
    if (
      position === 2 &&
      row.equals(line.stattype, "value") &&
      !row.isEmpty(line.d_cs) &&
      !row.isEmpty(line.d_sb)
    )
      catching.push({
        catcher: player,
        caught: row.integer(line.d_cs),
        allowed: row.integer(line.d_sb),
      });
  }
  return {
    year,
    plays: archive.has(`${year}plays.csv`) ? archive : undefined,
    rows: (table, columns) => regularRows(logs[table], columns, year),
    games,
    players: readPlayers(await read("allplayers"), {
      first: "first",
      bats: "bat",
      throws: "throw",
      last: "last",
    }),
    positions,
    catching,
  };
}

async function openDailyLogs(year: number): Promise<SeasonTables> {
  const teamstats = readDailyLog(year, "teamstats");
  const fielders = [2, 3, 4, 5, 6, 7, 8, 9].map((n) => `start_f${n}` as const);
  const line = selectColumns("gid", "team", ...fielders);
  const games = new Set<string>();
  const positions: SeasonTables["positions"] = new Map();
  for (const row of readCsv(teamstats, line)) {
    games.add(row.text(line.gid));
    // These logs only identify the players who started at each position.
    fielders.forEach((fielder, i) => {
      if (row.isEmpty(line[fielder])) return;
      const key = teamPlayer(row.text(line.team), row.text(line[fielder]));
      getOrAdd(positions, key, () => new Set()).add(i + 2);
    });
  }
  const biographies = await openArchive("biodata");
  return {
    year,
    rows: (table, columns) =>
      regularRows(readDailyLog(year, table), columns, year),
    games,
    players: readPlayers(await biographies.read("biofile0.csv"), {
      first: "usename",
      bats: "bats",
      throws: "throws",
      last: "lastname",
    }),
    positions,
    // Team steal totals cannot be assigned to an individual catcher.
    catching: [],
  };
}

export function teamPlayer(team: string, player: string) {
  return team + "/" + player;
}

function* regularRows(bytes: Buffer, columns: LogColumns, year: number) {
  for (const row of readCsv(bytes, columns)) {
    if (!row.equals(columns.gametype, "regular")) continue;
    // Official corrections and bounds can repeat a game line.
    if (row.equals(columns.stattype, "value")) yield row;
    else if (year >= firstCompleteYear)
      throw Error(`Unexpected ${row.text(columns.stattype)} line in ${year}`);
  }
}

function readPlayers(
  bytes: Buffer,
  fields: { first: string; last: string; bats: string; throws: string },
) {
  const player = selectColumns(
    "id",
    fields.first,
    fields.last,
    fields.bats,
    fields.throws,
  );
  const players = new Map<string, Biography>();
  for (const row of readCsv(bytes, player))
    players.set(row.text(player.id), {
      name:
        row.text(player[fields.first]) + " " + row.text(player[fields.last]),
      bats: readHand(row, player[fields.bats]),
      throws: readHand(row, player[fields.throws]),
    });
  return players;
}

/** Assume unknown players are right-handed. */
function readHand(row: CsvRow, column: number): Hand {
  const hand = row.text(column);
  return hand === "" || hand === "?" ? "R" : (hand as Hand);
}
