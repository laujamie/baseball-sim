/**
 * Build decade-specific baserunning outcomes from the cached regular seasons.
 *
 * The information used here was obtained free of charge from and is copyrighted
 * by Retrosheet. Interested parties may contact Retrosheet at
 * "www.retrosheet.org".
 */
import { events, type Rates } from "@eras/engine";
import { readSource } from "../build/source.ts";
import type { RunningFile } from "../build/source-files.ts";
import { addTo } from "./collections.ts";
import { writeSource } from "./output.ts";
import { runParallel } from "./parallel.ts";
import { baseOutStates } from "./plays.ts";
import {
  emptyActuals,
  readRunningSeason,
  type RunningSeason,
  tabulatedEvents,
} from "./running-season.ts";
import {
  allYears,
  decadeOf,
  firstCompleteYear,
  usesDailyLogs,
} from "./seasons.ts";
import { poolTables } from "./running-tables.ts";

const firstDecade = 1910;
const firstYearWithPickoffLimitsAndLargerBases = 2023;

function buildRunningFile(
  decade: number,
  seasons: (RunningSeason & { year: number })[],
): RunningFile {
  const { annual } = readSource(`${decade}s`);
  const actual = emptyActuals();
  const situations: RunningFile["situations"] = Array.from(
    { length: baseOutStates },
    emptyRates,
  );
  for (const season of seasons) {
    const { runs, pa, games } = annual[season.year];
    const matches = season.actual.runs === runs && season.actual.pa === pa;
    if (season.year >= firstCompleteYear && !matches)
      throw Error("Plays and box scores differ in " + season.year);
    addTo(actual, { ...season.actual, games });
    season.situations.forEach((events, state) => {
      const totals = situations[state];
      for (const [event, count] of events) totals[event] += count;
    });
  }

  const tables = poolTables(seasons);
  if (Object.keys(tables).length !== baseOutStates * tabulatedEvents.length)
    throw Error("Missing running tables for " + decade);
  const file: RunningFile = { tables, actual, situations };
  if (decade === 2020) {
    const runnerTables = (period: RunningSeason[]) =>
      Object.fromEntries(
        Object.entries(poolTables(period)).filter(([key]) =>
          key.endsWith(":run"),
        ),
      );
    file.runnerPeriods = {
      before2023: runnerTables(
        seasons.filter(
          (s) => s.year < firstYearWithPickoffLimitsAndLargerBases,
        ),
      ),
      since2023: runnerTables(
        seasons.filter(
          (s) => s.year >= firstYearWithPickoffLimitsAndLargerBases,
        ),
      ),
    };
  }
  return file;
}

function emptyRates() {
  return Object.fromEntries(events.map((event) => [event, 0])) as Rates;
}

const years = allYears.filter(
  (year) => year >= firstDecade && !usesDailyLogs(year),
);
const seasons = runParallel(
  new URL("running-season.ts", import.meta.url),
  readRunningSeason,
  years,
);
for (const decade of new Set(years.map(decadeOf))) {
  const inDecade = years.flatMap((year, i) =>
    decadeOf(year) === decade ? [{ year, season: seasons[i] }] : [],
  );
  const file = buildRunningFile(
    decade,
    await Promise.all(
      inDecade.map(async ({ year, season }) => ({ ...(await season), year })),
    ),
  );
  writeSource(`${decade}-running`, file);
  console.log(decade, file.actual);
}
