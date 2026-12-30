import type { Pitch } from "@eras/engine";
import type { Archive } from "./archives.ts";
import { type CsvRow, selectColumns } from "./csv.ts";
import { readPlays } from "./plays.ts";

export const appearance = selectColumns(
  "gid event gametype pa iw pitches batter pitcher k walk hbp",
  "single double triple hr bunt xi hittype othout",
);

export type ByCount<Value> = Value[];
type CountedPitch = { count: number; pitch: Pitch };

function countIndex(balls: number, strikes: number) {
  return balls * 3 + strikes;
}

const pickoffsAndMarkers = new Set("+*.123>N");
const retrosheetCode = {
  pitchout: "P",
  automaticBall: "V",
  automaticStrike: "A",
  swingOnPitchout: "Q",
  missedBunt: "M",
  foulTip: "T",
  foulTipOnBunt: "O",
  fouledPitchout: "R",
  pitchoutInPlay: "Y",
  foulBunt: "L",
} as const;
const outcomes: Record<string, Pitch> = {
  B: "B",
  C: "C",
  S: "S",
  F: "F",
  X: "X",
  H: "H",
  [retrosheetCode.pitchout]: "B",
  [retrosheetCode.automaticBall]: "B",
  [retrosheetCode.automaticStrike]: "C",
  [retrosheetCode.swingOnPitchout]: "S",
  [retrosheetCode.missedBunt]: "S",
  [retrosheetCode.foulTip]: "S",
  [retrosheetCode.foulTipOnBunt]: "S",
  [retrosheetCode.fouledPitchout]: "F",
  [retrosheetCode.pitchoutInPlay]: "X",
};

export function decodePitches(sequence: string): CountedPitch[] | undefined {
  let balls = 0;
  let strikes = 0;
  let finished = false;
  const pitches: CountedPitch[] = [];
  for (const code of sequence) {
    if (pickoffsAndMarkers.has(code)) continue;
    if (finished) return;
    const foulBuntOutcome = strikes === 2 ? "S" : "F";
    const pitch =
      code === retrosheetCode.foulBunt ? foulBuntOutcome : outcomes[code];
    if (!pitch) return;
    pitches.push({ count: countIndex(balls, strikes), pitch });
    if (pitch === "B") balls++;
    else if (pitch === "C" || pitch === "S") strikes++;
    else if (pitch === "F") strikes = Math.min(2, strikes + 1);
    finished = balls === 4 || strikes === 3 || pitch === "X" || pitch === "H";
  }
  if (finished) return pitches;
}

export async function readPitchedAppearances(archive: Archive, year: number) {
  return withPitches(await readPlays(archive, year, appearance));
}

function* withPitches(plays: Iterable<CsvRow>) {
  for (const row of plays) {
    const completed =
      row.equals(appearance.gametype, "regular") && row.isSet(appearance.pa);
    const isIntentionalWalk = row.isSet(appearance.iw);
    if (!completed || isIntentionalWalk) continue;
    const pitches = decodePitches(row.text(appearance.pitches));
    if (!pitches) continue;
    const last = pitches[pitches.length - 1].pitch;
    const agreesWithResult = possibleEndings(row).includes(last);
    if (agreesWithResult) yield { row, pitches, last };
  }
}

function possibleEndings(row: CsvRow) {
  if (row.isSet(appearance.k)) return "CS";
  if (row.isSet(appearance.walk)) return "B";
  if (row.isSet(appearance.hbp)) return "H";
  return "X";
}

export function isFairContact(row: CsvRow, last: Pitch) {
  const isBunt = row.isSet(appearance.bunt);
  const isInterference = row.isSet(appearance.xi);
  return last === "X" && !isBunt && !isInterference;
}
