/** Tools for reading Retrosheet archives, shared with the research scripts. */
export { readSource } from "../build/source.ts";
export { openArchive } from "./archives.ts";
export { addTo, getOrAdd } from "./collections.ts";
export { type CsvRow, readCsv, selectColumns } from "./csv.ts";
export { round, sum } from "./numbers.ts";
export { runParallel } from "./parallel.ts";
export { playerProfiles, profileStyles } from "./pitch-profiles.ts";
export {
  type PitchSeason,
  poolPitchSeasons,
  readPitchSeason,
} from "./pitch-season.ts";
export {
  appearance,
  isFairContact,
  readPitchedAppearances,
} from "./pitch-sequences.ts";
export { readPlayerId } from "./players.ts";
export { countPitches, readBaseOutState, readPlays } from "./plays.ts";
export { readRunningSeason } from "./running-season.ts";
export { poolTables } from "./running-tables.ts";
export {
  firstCompleteYear,
  lastYear,
  yearsBetween,
  yearsInDecade,
} from "./seasons.ts";
export {
  baselineOdds,
  type PitcherStyle,
  type StyleEvent,
  styleResponses,
} from "./styles.ts";
