/**
 * Estimate pitch-count associations from the same regular seasons as the engine.
 * Pass --export to update the coefficients the engine uses.
 *
 * The information used here was obtained free of charge from and is copyrighted
 * by Retrosheet. Interested parties may contact Retrosheet at
 * "www.retrosheet.org".
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  firstCompleteYear,
  lastYear,
  runParallel,
  yearsBetween,
} from "@eras/data/import";
import { engineEffects } from "./engine-effects.ts";
import { estimateEffects } from "./estimate.ts";
import { metrics } from "./study.ts";
import { readSeasonSummary } from "./summarize.ts";

const project = new URL("../../../../", import.meta.url);
const { values: options } = parseArgs({
  options: { export: { type: "boolean", default: false } },
});

function writeJson(path: URL, data: unknown) {
  writeFileSync(path, JSON.stringify(data, null, 2) + "\n");
  console.log(fileURLToPath(path));
}

const years = yearsBetween(firstCompleteYear, lastYear);
const seasons = await Promise.all(
  runParallel(
    new URL("summarize.ts", import.meta.url),
    readSeasonSummary,
    years,
  ),
);
const decade = (start: number) =>
  estimateEffects(
    seasons.filter((_, i) => years[i] >= start && years[i] < start + 10),
  );
const all = estimateEffects(seasons);
const directory = new URL("data/research/fatigue/", project);
mkdirSync(directory, { recursive: true });
writeJson(new URL("estimates.json", directory), {
  metrics,
  all,
  2000: decade(2000),
  2010: decade(2010),
  2020: decade(2020),
});

if (options.export) {
  const target = new URL("packages/engine/src/pitch-effects.json", project);
  writeJson(target, engineEffects(all, seasons));
  execFileSync(fileURLToPath(new URL("node_modules/.bin/oxfmt", project)), [
    "--write",
    fileURLToPath(target),
  ]);
}
