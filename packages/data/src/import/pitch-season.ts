import type { PitchCounts } from "@eras/engine";
import { openArchive } from "./archives.ts";
import { addTo, getOrAdd } from "./collections.ts";
import type { CsvRow } from "./csv.ts";
import {
  appearance,
  isFairContact,
  readPitchedAppearances,
} from "./pitch-sequences.ts";

/** Results of a hitter's or pitcher's decoded plate appearances. */
export type ResultLine = ReturnType<typeof emptyResults>;
export type PitchLine = ReturnType<typeof emptyPitchLine>;
export type Matchup = { hitter: string; pitcher: string; results: ResultLine };
export type PitchSeason = {
  /** Indexed by balls × 3 + strikes. */
  counts: PitchCounts[];
  hitters: Map<string, PitchLine>;
  pitchers: Map<string, PitchLine>;
  matchups: Map<string, Matchup>;
};

function emptyResults() {
  return {
    pa: 0,
    K: 0,
    BB: 0,
    /** Fair balls put in play, including home runs. */
    contact: 0,
    HR: 0,
    /** Contact other than home runs, and the hits among it. */
    inPlay: 0,
    hitsInPlay: 0,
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

function readResults(row: CsvRow, contact: boolean): ResultLine {
  const count = (column: number) => Number(row.isSet(column));
  const homer = contact ? count(appearance.hr) : 0;
  const hits =
    count(appearance.single) +
    count(appearance.double) +
    count(appearance.triple);
  return {
    pa: 1,
    K: count(appearance.k),
    BB: count(appearance.walk),
    HR: homer,
    contact: Number(contact),
    inPlay: Number(contact) - homer,
    hitsInPlay: contact ? hits : 0,
  };
}

function addResults(line: ResultLine, results: ResultLine) {
  line.pa += results.pa;
  line.K += results.K;
  line.BB += results.BB;
  line.HR += results.HR;
  line.contact += results.contact;
  line.inPlay += results.inPlay;
  line.hitsInPlay += results.hitsInPlay;
}

/** Popup coding varies by season, so pool popups with fly balls. */
function readOutType(row: CsvRow) {
  if (!row.isSet(appearance.othout)) return;
  if (row.equals(appearance.hittype, "G")) return "ground";
  if (row.equals(appearance.hittype, "L")) return "line";
  if (
    row.equals(appearance.hittype, "F") ||
    row.equals(appearance.hittype, "P")
  )
    return "fly";
}

/** Combine several seasons. */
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
