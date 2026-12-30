import type { PitchCounts } from "@eras/engine";
import { openArchive } from "./archives.ts";
import { addTo, getOrAdd } from "./collections.ts";
import type { CsvRow } from "./csv.ts";
import {
  appearance,
  type ByCount,
  isFairContact,
  readPitchedAppearances,
} from "./pitch-sequences.ts";

export type ResultLine = ReturnType<typeof emptyResults>;
export type PitchLine = ReturnType<typeof emptyPitchLine>;
export type Matchup = { hitter: string; pitcher: string; results: ResultLine };
export type PitchSeason = {
  counts: ByCount<PitchCounts>;
  hitters: Map<string, PitchLine>;
  pitchers: Map<string, PitchLine>;
  matchups: Map<string, Matchup>;
};

function emptyResults() {
  return {
    pa: 0,
    K: 0,
    BB: 0,
    fairContact: 0,
    HR: 0,
    nonHomerContact: 0,
    nonHomerHits: 0,
  };
}

function emptyPitchLine() {
  return {
    ...emptyResults(),
    B: 0,
    C: 0,
    S: 0,
    F: 0,
    X: 0,
    ground: 0,
    fly: 0,
    line: 0,
  };
}

export function emptyPitchSeason(): PitchSeason {
  return {
    counts: Array.from({ length: 12 }, () => ({
      B: 0,
      C: 0,
      S: 0,
      F: 0,
      X: 0,
      H: 0,
    })),
    hitters: new Map(),
    pitchers: new Map(),
    matchups: new Map(),
  };
}

export async function readPitchSeason(year: number): Promise<PitchSeason> {
  const season = emptyPitchSeason();
  const archive = await openArchive(year);
  for (const { row, pitches, last } of await readPitchedAppearances(
    archive,
    year,
  )) {
    const hitter = row.text(appearance.batter);
    const pitcher = row.text(appearance.pitcher);
    const players = [
      getOrAdd(season.hitters, hitter, emptyPitchLine),
      getOrAdd(season.pitchers, pitcher, emptyPitchLine),
    ];
    const matchup = getOrAdd(season.matchups, hitter + "/" + pitcher, () => ({
      hitter,
      pitcher,
      results: emptyResults(),
    }));
    const results = readResults(row, isFairContact(row, last));
    for (const line of [...players, matchup.results]) addResults(line, results);

    for (const { count, pitch } of pitches) {
      season.counts[count][pitch]++;
      if (pitch !== "H") for (const line of players) line[pitch]++;
    }
    const outType = readOutType(row);
    if (outType) for (const line of players) line[outType]++;
  }
  return season;
}

function readResults(row: CsvRow, fairContact: boolean): ResultLine {
  const count = (column: number) => Number(row.isSet(column));
  const homer = fairContact ? count(appearance.hr) : 0;
  const hits =
    count(appearance.single) +
    count(appearance.double) +
    count(appearance.triple);
  return {
    pa: 1,
    K: count(appearance.k),
    BB: count(appearance.walk),
    HR: homer,
    fairContact: Number(fairContact),
    nonHomerContact: Number(fairContact) - homer,
    nonHomerHits: fairContact ? hits : 0,
  };
}

function addResults(line: ResultLine, results: ResultLine) {
  line.pa += results.pa;
  line.K += results.K;
  line.BB += results.BB;
  line.HR += results.HR;
  line.fairContact += results.fairContact;
  line.nonHomerContact += results.nonHomerContact;
  line.nonHomerHits += results.nonHomerHits;
}

function readOutType(row: CsvRow) {
  if (!row.isSet(appearance.othout)) return;
  if (row.equals(appearance.hittype, "G")) return "ground";
  if (row.equals(appearance.hittype, "L")) return "line";
  const isFly = row.equals(appearance.hittype, "F");
  const isPopup = row.equals(appearance.hittype, "P");
  if (isFly || isPopup) return "fly";
}

export function poolPitchSeasons(seasons: PitchSeason[]) {
  const pooled = emptyPitchSeason();
  for (const season of seasons) {
    season.counts.forEach((row, i) => addTo(pooled.counts[i], row));
    for (const role of ["hitters", "pitchers"] as const)
      for (const [player, line] of season[role])
        addTo(getOrAdd(pooled[role], player, emptyPitchLine), line);
    for (const [key, { hitter, pitcher, results }] of season.matchups) {
      const total = getOrAdd(pooled.matchups, key, () => ({
        hitter,
        pitcher,
        results: emptyResults(),
      }));
      addTo(total.results, results);
    }
  }
  return pooled;
}
