import type { Pitch } from "@eras/engine";
import type { Archive } from "./archives.ts";
import { type CsvRow, selectColumns } from "./csv.ts";
import { readPlays } from "./plays.ts";

/** Columns available on every row from `readPitchedAppearances`. */
export const appearance = selectColumns(
  "gid",
  "event",
  "gametype",
  "pa",
  "iw",
  "pitches",
  "batter",
  "pitcher",
  "bathand",
  "pithand",
  "k",
  "walk",
  "hbp",
  "single",
  "double",
  "triple",
  "hr",
  "bunt",
  "xi",
  "hittype",
  "othout",
  "loc",
);

/** A pitch and the count it was thrown in, as balls × 3 + strikes. */
type CountedPitch = { count: number; pitch: Pitch };

// Group pitchouts and bunt attempts with their corresponding pitch outcomes.
// Pickoffs, runner markers, blocked-pitch markers and no-pitch codes are dropped.
const ignored = new Set("+*.123>N");
const outcomes: Record<string, Pitch> = {
  B: "B",
  C: "C",
  S: "S",
  F: "F",
  X: "X",
  H: "H",
  P: "B", // Pitchout
  V: "B", // Automatic ball
  A: "C", // Automatic strike
  Q: "S", // Swing on pitchout
  M: "S", // Missed bunt
  T: "S", // Foul tip
  O: "S", // Foul tip on bunt
  R: "F", // Fouled pitchout
  Y: "X", // Pitchout put in play
};
const foulBunt = "L";

/** Replay a pitch sequence. Returns nothing if it is unknown or unfinished. */
export function decodePitches(sequence: string) {
  let balls = 0;
  let strikes = 0;
  let finished = false;
  const pitches: CountedPitch[] = [];
  for (const code of sequence) {
    if (ignored.has(code)) continue;
    if (finished) return;
    // A foul bunt with two strikes is a strikeout.
    const twoStrikeFoul = strikes === 2 ? "S" : "F";
    const pitch = code === foulBunt ? twoStrikeFoul : outcomes[code];
    if (!pitch) return;
    pitches.push({ count: balls * 3 + strikes, pitch });
    if (pitch === "B") balls++;
    else if (pitch === "C" || pitch === "S") strikes++;
    else if (pitch === "F") strikes = Math.min(2, strikes + 1);
    finished = balls === 4 || strikes === 3 || pitch === "X" || pitch === "H";
  }
  if (finished) return pitches;
}

/**
 * Read completed regular-season plate appearances whose pitches are known and
 * agree with the scored result. Intentional walks are left out.
 */
export async function readPitchedAppearances(archive: Archive, year: number) {
  return withPitches(await readPlays(archive, year, appearance));
}

function* withPitches(plays: Iterable<CsvRow>) {
  for (const row of plays) {
    // Runner-only rows can repeat the prefix of the completed appearance.
    const completed =
      row.equals(appearance.gametype, "regular") && row.isSet(appearance.pa);
    if (!completed || row.isSet(appearance.iw)) continue;
    const pitches = decodePitches(row.text(appearance.pitches));
    if (!pitches) continue;
    const last = pitches[pitches.length - 1].pitch;
    if (possibleEndings(row).includes(last)) yield { row, pitches, last };
  }
}

function possibleEndings(row: CsvRow) {
  if (row.isSet(appearance.k)) return "CS";
  if (row.isSet(appearance.walk)) return "B";
  if (row.isSet(appearance.hbp)) return "H";
  return "X";
}

/** Fair contact excludes bunts and interference. */
export function isFairContact(row: CsvRow, last: Pitch) {
  return (
    last === "X" && !row.isSet(appearance.bunt) && !row.isSet(appearance.xi)
  );
}
