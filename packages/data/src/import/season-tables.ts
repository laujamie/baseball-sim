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

type PlayerCode = string;
type TeamAndPlayer = ReturnType<typeof teamPlayer>;

export type SeasonTables = {
  year: number;
  playByPlay?: Archive;
  acceptedRows(table: LogTable, columns: LogColumns): Iterable<CsvRow>;
  games: Set<string>;
  players: Map<PlayerCode, Biography>;
  fieldingPositions: Map<TeamAndPlayer, Set<number>>;
  catcherGames: { catcher: string; caught: number; allowed: number }[];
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

  const fieldingPositions: SeasonTables["fieldingPositions"] = new Map();
  const catcherGames: SeasonTables["catcherGames"] = [];
  const line = selectColumns("id team d_pos d_cs d_sb gametype stattype");
  const fielding = await read("fielding");
  for (const row of regularRows(fielding, line, year)) {
    const position = Number(row.text(line.d_pos));
    const isKnownFielder = position >= 2 && position <= 9;
    const player = row.text(line.id);
    if (isKnownFielder)
      getOrAdd(
        fieldingPositions,
        teamPlayer(row.text(line.team), player),
        () => new Set(),
      ).add(position);
    if (
      position === 2 &&
      row.equals(line.stattype, "value") &&
      !row.isEmpty(line.d_cs) &&
      !row.isEmpty(line.d_sb)
    )
      catcherGames.push({
        catcher: player,
        caught: row.integerOrZero(line.d_cs),
        allowed: row.integerOrZero(line.d_sb),
      });
  }
  return {
    year,
    playByPlay: archive.has(`${year}plays.csv`) ? archive : undefined,
    acceptedRows: (table, columns) => regularRows(logs[table], columns, year),
    games,
    players: readPlayers(await read("allplayers"), {
      first: "first",
      bats: "bat",
      throws: "throw",
      last: "last",
    }),
    fieldingPositions,
    catcherGames,
  };
}

async function openDailyLogs(year: number): Promise<SeasonTables> {
  const teamstats = readDailyLog(year, "teamstats");
  const startingFielders = [2, 3, 4, 5, 6, 7, 8, 9].map(
    (n) => `start_f${n}` as const,
  );
  const line = selectColumns("gid", "team", ...startingFielders);
  const games = new Set<string>();
  const fieldingPositions: SeasonTables["fieldingPositions"] = new Map();
  for (const row of readCsv(teamstats, line)) {
    games.add(row.text(line.gid));
    startingFielders.forEach((fielder, i) => {
      if (row.isEmpty(line[fielder])) return;
      const key = teamPlayer(row.text(line.team), row.text(line[fielder]));
      getOrAdd(fieldingPositions, key, () => new Set()).add(i + 2);
    });
  }
  const biographies = await openArchive("biodata");
  const catchersAreNotIdentified: SeasonTables["catcherGames"] = [];
  return {
    year,
    acceptedRows: (table, columns) =>
      regularRows(readDailyLog(year, table), columns, year),
    games,
    players: readPlayers(await biographies.read("biofile0.csv"), {
      first: "usename",
      bats: "bats",
      throws: "throws",
      last: "lastname",
    }),
    fieldingPositions,
    catcherGames: catchersAreNotIdentified,
  };
}

export function teamPlayer(team: string, player: string) {
  return team + "/" + player;
}

function* regularRows(bytes: Buffer, columns: LogColumns, year: number) {
  for (const row of readCsv(bytes, columns)) {
    if (!row.equals(columns.gametype, "regular")) continue;
    const isAcceptedValue = row.equals(columns.stattype, "value");
    if (isAcceptedValue) yield row;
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
      bats: readHandOrAssumeRight(row, player[fields.bats]),
      throws: readHandOrAssumeRight(row, player[fields.throws]),
    });
  return players;
}

function readHandOrAssumeRight(row: CsvRow, column: number): Hand {
  const hand = row.text(column);
  const isUnknown = hand === "" || hand === "?";
  return isUnknown ? "R" : (hand as Hand);
}
