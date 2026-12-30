import type { CalendarFile } from "../build/source-files.ts";
import { openArchive } from "./archives.ts";
import { getOrAdd } from "./collections.ts";
import { readCsv, selectColumns } from "./csv.ts";
import { franchise } from "./seasons.ts";

const millisecondsPerDay = 86_400_000;
const postseason = ["worldseries", "lcs", "divisionseries"];
type Game = { date: string; id: string; away: string; home: string };

/** Export dated fixtures and historical postseason hosting information. */
export async function buildCalendar(): Promise<CalendarFile> {
  const archive = await openArchive("teamstats");
  const line = selectColumns(
    "gid",
    "date",
    "team",
    "opp",
    "gametype",
    "stattype",
    "vishome",
  );
  const seasons = new Map<number, Map<string, Game[]>>();
  // Each home record supplies one game.
  for (const row of readCsv(await archive.read("teamstats.csv"), line)) {
    if (!row.equals(line.vishome, "h") || !row.equals(line.stattype, "value"))
      continue;
    const kind = row.text(line.gametype);
    if (kind !== "regular" && !postseason.includes(kind)) continue;
    const date = row.text(line.date);
    const season = getOrAdd(
      seasons,
      Number(date.slice(0, 4)),
      () => new Map<string, Game[]>(),
    );
    getOrAdd(season, kind, () => []).push({
      date,
      id: row.text(line.gid),
      home: franchise(row.text(line.team)),
      away: franchise(row.text(line.opp)),
    });
  }

  const calendar: CalendarFile = {};
  for (const [year, { regular, ...hosts }] of [...seasons].map(
    ([year, rounds]) => [year, Object.fromEntries(rounds)] as const,
  )) {
    if (!regular) continue;
    if (new Set(regular.map((game) => game.id)).size !== regular.length)
      throw Error("Repeated games in " + year);
    calendar[year] = {
      games: sortBy(regular, (g) => [g.date, g.id]).map((game) => [
        dayOfYear(game.date),
        game.away,
        game.home,
      ]),
      hosts: Object.fromEntries(
        Object.entries(hosts).map(([round, games]) => [
          round,
          sortBy(games, (g) => [g.date, g.home, g.away]).map((game) => [
            game.home,
            game.away,
          ]),
        ]),
      ),
    };
  }
  return calendar;
}

function sortBy(games: Game[], fields: (game: Game) => string[]) {
  const key = (game: Game) => fields(game).join(" ");
  return games.toSorted((a, b) => {
    if (key(a) === key(b)) return 0;
    return key(a) < key(b) ? -1 : 1;
  });
}

/** Count days from January 1. */
function dayOfYear(date: string) {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(4, 6));
  const day = Number(date.slice(6));
  return (
    (Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 1)) / millisecondsPerDay
  );
}
