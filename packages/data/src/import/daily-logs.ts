import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dataDirectory, openArchive } from "./archives.ts";
import { readCsv, selectColumns } from "./csv.ts";
import { runParallel } from "./parallel.ts";
import { usesDailyLogs } from "./seasons.ts";

const tables = ["teamstats", "pitching", "batting"] as const;
export type LogTable = (typeof tables)[number];
const logDirectory = new URL("logs/", dataDirectory);

/** Split the consolidated logs into one file per season and table. */
export async function splitDailyLogs() {
  mkdirSync(logDirectory, { recursive: true });
  await Promise.all(runParallel(new URL(import.meta.url), splitTable, tables));
}

export async function splitTable(table: LogTable) {
  const archive = await openArchive(table);
  const bytes = await archive.read(table + ".csv");
  const log = selectColumns("gid", "gametype");
  const seasons = new Map<number, Buffer[]>();
  let header: Buffer | undefined;
  for (const row of readCsv(bytes, log)) {
    header ??= bytes.subarray(0, row.start);
    // Four year digits follow the three-character home team.
    const year = Number(row.text(log.gid).slice(3, 7));
    if (!usesDailyLogs(year) || !row.equals(log.gametype, "regular")) continue;
    if (!seasons.has(year)) seasons.set(year, [header]);
    seasons.get(year)!.push(bytes.subarray(row.start, row.end + 1));
  }
  for (const [year, rows] of seasons)
    writeFileSync(logPath(year, table), Buffer.concat(rows));
}

/** The split files are large and quick to recreate. */
export function removeDailyLogs() {
  rmSync(logDirectory, { recursive: true, force: true });
}

export function readDailyLog(year: number, table: LogTable) {
  return readFileSync(logPath(year, table));
}

function logPath(year: number, table: LogTable) {
  return new URL(`${year}${table}.csv`, logDirectory);
}
