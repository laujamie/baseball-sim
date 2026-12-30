import type { Archive } from "./archives.ts";
import { type CsvRow, readCsv } from "./csv.ts";

type PlayColumns = Record<string, number> & { gid: number; event: number };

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

function repeatedAccountFilter(columns: PlayColumns) {
  const gameRecordedTwice = "ANA201904040";
  const playsPerAccount = 90;
  const plays: string[] = [];
  return (row: CsvRow) => {
    if (!row.equals(columns.gid, gameRecordedTwice)) return false;
    const playWithoutNotation = row.textWithout(columns.event);
    plays.push(playWithoutNotation);
    if (plays.length <= playsPerAccount) return false;
    if (playWithoutNotation !== plays[plays.length - 1 - playsPerAccount])
      throw Error("Accounts of " + gameRecordedTwice + " differ");
    return true;
  };
}

const thrownPitchCodes = new Set(Buffer.from("BCFHIKLMOPQRSTUXY"));

/** Runner-only rows repeat the pitches thrown so far. */
export function hasWholePitchSequence(
  row: CsvRow,
  columns: { pa: number; outs_post: number },
) {
  const batterFinished = row.isSet(columns.pa);
  const inningEnded = row.equals(columns.outs_post, "3");
  return batterFinished || inningEnded;
}

export function countThrownPitches(row: CsvRow, sequence: number) {
  let pitches = 0;
  for (let i = row.starts[sequence]; i < row.ends[sequence]; i++) {
    if (thrownPitchCodes.has(row.bytes[i])) pitches++;
  }
  return pitches;
}

const occupancies = 8;
export const baseOutStates = 3 * occupancies;

export function readBaseOutState(
  row: CsvRow,
  outs: number,
  bases: readonly [number, number, number],
) {
  let occupancy = 0;
  bases.forEach((base, i) => {
    if (!row.isEmpty(base)) occupancy |= 1 << i;
  });
  return row.integerOrZero(outs) * occupancies + occupancy;
}
