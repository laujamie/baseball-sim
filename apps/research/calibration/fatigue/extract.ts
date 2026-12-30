import {
  countPitches,
  type CsvRow,
  getOrAdd,
  openArchive,
  readBaseOutState,
  readCsv,
  readPlayerId,
  readPlays,
  selectColumns,
} from "@eras/data/import";
import { byRole, type Metric, type Role } from "./study.ts";

/** Plate appearances stored by column. Each array has one value per appearance. */
export type Appearances = Record<Metric, number[]> & {
  pitcher: number[];
  hitter: number[];
  /** Pitches thrown before this appearance. */
  priorPitches: number[];
  /** Earlier meetings between this pitcher and hitter in the game. */
  priorMeetings: number[];
  /** Hitters the pitcher has already faced in the game. */
  priorHitters: number[];
  baseOutState: number[];
  sameHand: number[];
};

/** A pitcher's running totals within one game. */
type Outing = {
  role: Role;
  pitches: number;
  hitters: number;
  meetings: Map<number, number>;
};

const play = selectColumns(
  "gid",
  "event",
  "gametype",
  "pa",
  "pitcher",
  "batter",
  "pitches",
  "outs_pre",
  "outs_post",
  "bathand",
  "pithand",
  "iw",
  "bunt",
  "xi",
  "br1_pre",
  "br2_pre",
  "br3_pre",
  "k",
  "walk",
  "hbp",
  "single",
  "double",
  "triple",
  "hr",
);

const bases = [play.br1_pre, play.br2_pre, play.br3_pre] as const;

export async function extractSeason(year: number) {
  const archive = await openArchive(year);
  const starters = readStarters(await archive.read(`${year}pitching.csv`));
  const appearances = byRole(emptyAppearances);
  const outings = new Map<string, Map<number, Outing>>();
  let game = "";
  let gameOutings = new Map<number, Outing>();

  for (const row of await readPlays(archive, year, play)) {
    if (!row.equals(play.gid, game)) {
      game = row.text(play.gid);
      gameOutings = getOrAdd(outings, game, () => new Map());
    }
    if (!row.equals(play.gametype, "regular")) continue;

    const pitcher = readPlayerId(row, play.pitcher);
    const outing = getOrAdd(gameOutings, pitcher, (): Outing => ({
      role: starters.get(game)?.has(pitcher) ? "starter" : "reliever",
      pitches: 0,
      hitters: 0,
      meetings: new Map(),
    }));
    const priorPitches = outing.pitches;
    const finished = row.isSet(play.pa);
    // Count runner-only prefixes once, as in the roster import.
    if (finished || row.equals(play.outs_post, "3"))
      outing.pitches += countPitches(row, play.pitches);
    if (!finished) continue;

    const hitter = readPlayerId(row, play.batter);
    const priorMeetings = outing.meetings.get(hitter) ?? 0;
    const priorHitters = outing.hitters;
    outing.meetings.set(hitter, priorMeetings + 1);
    outing.hitters++;
    // These still count toward workload and meetings, but not as outcomes.
    const excluded =
      row.isSet(play.iw) ||
      row.isSet(play.bunt) ||
      row.isSet(play.xi) ||
      row.isEmpty(play.pitches);
    if (excluded) continue;

    const sample = appearances[outing.role];
    sample.pitcher.push(pitcher);
    sample.hitter.push(hitter);
    sample.priorPitches.push(priorPitches);
    sample.priorMeetings.push(priorMeetings);
    sample.priorHitters.push(priorHitters);
    sample.baseOutState.push(readBaseOutState(row, play.outs_pre, bases));
    sample.sameHand.push(
      Number(row.text(play.bathand) === row.text(play.pithand)),
    );
    addOutcomes(sample, row);
  }
  return appearances;
}

function emptyAppearances(): Appearances {
  return {
    pitcher: [],
    hitter: [],
    priorPitches: [],
    priorMeetings: [],
    priorHitters: [],
    baseOutState: [],
    sameHand: [],
    K: [],
    BB: [],
    H: [],
    HR: [],
    reach: [],
  };
}

/** Starting pitchers in each game. */
function readStarters(pitching: Buffer) {
  const line = selectColumns("gid", "id", "p_gs");
  const starters = new Map<string, Set<number>>();
  for (const row of readCsv(pitching, line)) {
    if (!row.isSet(line.p_gs)) continue;
    getOrAdd(starters, row.text(line.gid), () => new Set()).add(
      readPlayerId(row, line.id),
    );
  }
  return starters;
}

function addOutcomes(sample: Appearances, row: CsvRow) {
  const count = (column: number) => Number(row.isSet(column));
  const walks = count(play.walk);
  const homers = count(play.hr);
  const hits =
    count(play.single) + count(play.double) + count(play.triple) + homers;
  sample.K.push(count(play.k));
  sample.BB.push(walks);
  sample.H.push(hits);
  sample.HR.push(homers);
  sample.reach.push(hits + walks + count(play.hbp));
}
