import type { Archive } from "./archives.ts";
import { type CsvRow, readCsv } from "./csv.ts";

type PlayColumns = Record<string, number> & { gid: number; event: number };

/** Read a season's plays, leaving out a duplicated account of one game. */
export async function readPlays(
  archive: Archive,
  year: number,
  columns: PlayColumns,
) {
  const plays = readCsv(await archive.read(`${year}plays.csv`), columns);
  return year === 2019 ? withoutRepeats(plays, columns) : plays;
}

function* withoutRepeats(plays: Iterable<CsvRow>, columns: PlayColumns) {
  const isRepeated = repeatedAccountFilter(columns);
  for (const row of plays) if (!isRepeated(row)) yield row;
}

/**
 * The 2019 file contains two accounts of one game. They differ only in event
 * notation, so keep the first and check that the second matches it.
 */
function repeatedAccountFilter(columns: PlayColumns) {
  const repeatedGame = "ANA201904040";
  const playsPerAccount = 90;
  const plays: string[] = [];
  return (row: CsvRow) => {
    if (!row.equals(columns.gid, repeatedGame)) return false;
    const text = row.textWithout(columns.event);
    plays.push(text);
    if (plays.length <= playsPerAccount) return false;
    if (text !== plays[plays.length - 1 - playsPerAccount])
      throw Error("Accounts of " + repeatedGame + " differ");
    return true;
  };
}

const pitchCodes = new Set(Buffer.from("BCFHIKLMOPQRSTUXY"));

/** Count pitches in a sequence, skipping pickoff throws and automatic calls. */
export function countPitches(row: CsvRow, sequence: number) {
  let pitches = 0;
  for (let i = row.starts[sequence]; i < row.ends[sequence]; i++) {
    if (pitchCodes.has(row.bytes[i])) pitches++;
  }
  return pitches;
}

/** Runner-only rows repeat the prefix of the next pitch sequence. */
export function outingPitches(
  row: CsvRow,
  columns: { pa: number; outs_post: number; pitches: number },
) {
  return row.isSet(columns.pa) || row.equals(columns.outs_post, "3")
    ? countPitches(row, columns.pitches)
    : 0;
}

/** Outs times eight, plus one, two and four for runners on each base. */
export function readBaseOutState(
  row: CsvRow,
  outs: number,
  bases: readonly [number, number, number],
) {
  let state = row.integer(outs) * 8;
  bases.forEach((base, i) => {
    if (!row.isEmpty(base)) state += 1 << i;
  });
  return state;
}
