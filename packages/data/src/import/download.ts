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
// Retrosheet is a volunteer-run site. Pause after every download.
const downloadDelay = 5000;

export const dailyLogs = [
  "biodata",
  "batting",
  "pitching",
  "teamstats",
] as const;

/** Download whatever is missing, one archive at a time. */
export async function downloadArchives(names: readonly ArchiveName[]) {
  mkdirSync(dataDirectory, { recursive: true });
  for (const name of names) {
    const path = archivePath(name);
    if (existsSync(path)) continue;
    const source = typeof name === "number" ? `${name}/${name}csvs` : name;
    // Rename a finished file so an interrupted run never leaves half of one.
    const partial = new URL(name + ".part", dataDirectory);
    fetchArchive(`${downloads}/${source}.zip`, partial);
    verifyArchive(name, readFileSync(partial));
    renameSync(partial, path);
    await sleep(downloadDelay);
  }
}

export function downloadEverything() {
  const annual = allYears.filter((year) => !usesDailyLogs(year));
  return downloadArchives([...annual, ...dailyLogs]);
}

/**
 * Fetch one file with curl, which retries only temporary failures and waits as
 * long as the server asks. Any other failure stops the import.
 */
export function fetchArchive(url: string, path: URL) {
  // GitHub Actions, Cloudflare and Vercel all set CI.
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
