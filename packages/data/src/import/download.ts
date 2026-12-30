import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import {
  type ArchiveName,
  archivePath,
  dataDirectory,
  verifyArchive,
} from "./archives.ts";
import { allYears, usesDailyLogs } from "./seasons.ts";

const downloads = "https://www.retrosheet.org/downloads";
const userAgent = "retrosheet-importer/1.0";
// Retrosheet is run by volunteers.
const downloadDelay = 5000;

export const dailyLogs = [
  "biodata",
  "batting",
  "pitching",
  "teamstats",
] as const;

export async function downloadArchives(names: readonly ArchiveName[]) {
  mkdirSync(dataDirectory, { recursive: true });
  for (const name of names) {
    const path = archivePath(name);
    if (existsSync(path)) continue;
    const source = typeof name === "number" ? `${name}/${name}csvs` : name;
    const unfinished = new URL(name + ".part", dataDirectory);
    fetchArchive(`${downloads}/${source}.zip`, unfinished);
    verifyArchive(name, readFileSync(unfinished));
    renameSync(unfinished, path);
    await sleep(downloadDelay);
  }
}

export function downloadEverything() {
  const annual = allYears.filter((year) => !usesDailyLogs(year));
  return downloadArchives([...annual, ...dailyLogs]);
}

/** curl retries only temporary failures and honors Retry-After. */
export function fetchArchive(url: string, path: URL) {
  if (process.env.CI)
    throw Error(
      `Refusing to download ${url} in CI. Run pnpm data:fetch to use the published data instead.`,
    );
  console.log("Downloading", url);
  const { status, error } = spawnSync(
    "curl",
    [
      "-fsSL",
      "--user-agent",
      userAgent,
      "--connect-timeout",
      "15",
      "--retry",
      "2",
      "--retry-delay",
      "10",
      url,
      "-o",
      fileURLToPath(path),
    ],
    { stdio: "inherit" },
  );
  if (error) throw error;
  if (status !== 0)
    throw Error(
      `Could not download ${url} (curl exit code ${status}). Retrosheet may be down or blocking this network. Wait before trying again. Finished downloads are cached and will not be repeated.`,
    );
}
