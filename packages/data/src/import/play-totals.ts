import type { SplitCounts } from "../ratings/inputs.ts";
import type { Archive } from "./archives.ts";
import { getOrAdd, increment } from "./collections.ts";
import { type CsvRow, selectColumns } from "./csv.ts";
import { countPitches, readBaseOutState, readPlays } from "./plays.ts";
import { firstCompleteYear } from "./seasons.ts";

export type PitchingRole = "sp" | "rp";
export type PlayerRole = "bat" | PitchingRole;

/** What a pitcher did in one game that the box score leaves out. */
type Outing = {
  /** The pitcher's team's lead when they entered. */
  entryLead?: number;
  pitches: number;
  interference: number;
};
/** Steal attempts against a defender, and the number an average one would face. */
export type AttemptRate = { actual: number; expected: number };

export type PlayTotals = {
  /** Keyed by game and pitcher. */
  outings: Map<string, Outing>;
  /** Plate appearances against left- and right-handed opponents. */
  splits: Map<string, [SplitCounts, SplitCounts]>;
  outTypes: { ground: number; fly: number; line: number };
  stealAttempts: { P: Map<string, AttemptRate>; C: Map<string, AttemptRate> };
};

const play = selectColumns(
  "gid",
  "event",
  "pitches",
  "pitcher",
  "batter",
  "f2",
  "batteam",
  "pitteam",
  "bathand",
  "pithand",
  "pa",
  "top_bot",
  "score_v",
  "score_h",
  "ground",
  "fly",
  "line",
  "outs_pre",
  "outs_post",
  "br1_pre",
  "br2_pre",
  "br3_pre",
  "sb2",
  "sb3",
  "sbh",
  "cs2",
  "cs3",
  "csh",
  "k",
  "walk",
  "hbp",
  "single",
  "double",
  "triple",
  "hr",
  "ab",
  "sf",
  "xi",
);
const bases = [play.br1_pre, play.br2_pre, play.br3_pre] as const;
const steals = [play.sb2, play.sb3, play.sbh, play.cs2, play.cs3, play.csh];
/** In the order `SplitCounts` lists them, after plate appearances. */
const splitEvents = [
  play.k,
  play.walk,
  play.hbp,
  play.single,
  play.double,
  play.triple,
  play.hr,
  play.ab,
  play.sf,
];

export function emptyPlayTotals(): PlayTotals {
  return {
    outings: new Map(),
    splits: new Map(),
    outTypes: { ground: 0, fly: 0, line: 0 },
    stealAttempts: { P: new Map(), C: new Map() },
  };
}

export async function totalPlays(
  archive: Archive,
  year: number,
  games: Set<string>,
  starts: Set<string>,
): Promise<PlayTotals> {
  const totals = emptyPlayTotals();
  const attempts = stealAttemptCounter();
  for (const row of await readPlays(archive, year, play)) {
    const game = row.text(play.gid);
    if (!games.has(game)) continue;
    const finished = row.isSet(play.pa);
    const pitcher = row.text(play.pitcher);
    attempts.add(row, finished, pitcher);

    const key = outingKey(game, pitcher);
    const outing = getOrAdd(totals.outings, key, (): Outing => ({
      pitches: 0,
      interference: 0,
    }));
    // Runner-only rows repeat the current plate appearance's prefix. Count the
    // sequence once, when the batter finishes or a runner makes the third out.
    if (finished || row.equals(play.outs_post, "3"))
      outing.pitches += countPitches(row, play.pitches);

    if (finished) {
      const hands = readHands(row);
      if (hands) {
        const role = starts.has(key) ? "sp" : "rp";
        addSplit(totals, row, play.batteam, play.batter, "bat", hands.throws);
        addSplit(totals, row, play.pitteam, play.pitcher, role, hands.bats);
      } else {
        if (year >= firstCompleteYear)
          throw Error("Unknown hand in " + row.text(play.gid));
        continue;
      }
    }
    outing.entryLead ??= pitcherLead(row);
    if (row.isSet(play.xi)) outing.interference++;
    if (row.integer(play.outs_pre) !== row.integer(play.outs_post)) {
      const { outTypes } = totals;
      if (row.isSet(play.ground)) outTypes.ground++;
      if (row.isSet(play.fly)) outTypes.fly++;
      if (row.isSet(play.line)) outTypes.line++;
    }
  }
  totals.stealAttempts = attempts.compare();
  return totals;
}

export function outingKey(game: string, pitcher: string) {
  return game + "/" + pitcher;
}

export function splitKey(team: string, player: string, role: PlayerRole) {
  return [team, player, role].join("/");
}

/** The hands used in this matchup. A switch hitter bats opposite the pitcher. */
function readHands(row: CsvRow) {
  const throws = row.text(play.pithand);
  let bats = row.text(play.bathand);
  if (bats === "B") bats = throws === "L" ? "R" : "L";
  const known = (hand: string) => hand === "L" || hand === "R";
  return known(throws) && known(bats) ? { throws, bats } : undefined;
}

function addSplit(
  { splits }: PlayTotals,
  row: CsvRow,
  team: number,
  player: number,
  role: PlayerRole,
  opponentHand: string,
) {
  const key = splitKey(row.text(team), row.text(player), role);
  const [left, right] = getOrAdd(splits, key, emptySplits);
  const counts = opponentHand === "L" ? left : right;
  counts[0]++;
  splitEvents.forEach((event, i) => {
    if (row.isSet(event)) counts[i + 1]++;
  });
}

export function emptySplits(): [SplitCounts, SplitCounts] {
  return [
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  ];
}

function pitcherLead(row: CsvRow) {
  const homeLead = row.integer(play.score_h) - row.integer(play.score_v);
  // The home team pitches in the top of the inning.
  return row.equals(play.top_bot, "0") ? homeLead : -homeLead;
}

/**
 * Compare each pitcher and catcher with the season's average attempts in the
 * same base-out states.
 */
function stealAttemptCounter() {
  type Defender = { actual: number; chances: Map<number, number> };
  const defenders = {
    P: new Map<string, Defender>(),
    C: new Map<string, Defender>(),
  };
  const chances = new Map<number, number>();
  const attempts = new Map<number, number>();

  function add(row: CsvRow, finished: boolean, pitcher: string) {
    if (bases.every((base) => row.isEmpty(base))) return;
    const tries = steals.filter((steal) => row.isSet(steal)).length;
    if (!tries && !finished) return;
    const state = readBaseOutState(row, play.outs_pre, bases);
    increment(chances, state);
    increment(attempts, state, tries);
    const battery = [
      [defenders.P, pitcher],
      [defenders.C, row.text(play.f2)],
    ] as const;
    for (const [group, code] of battery) {
      if (!code) continue;
      const defender = getOrAdd(group, code, () => ({
        actual: 0,
        chances: new Map(),
      }));
      defender.actual += tries;
      increment(defender.chances, state);
    }
  }

  function compareGroup(group: Map<string, Defender>) {
    const rates = new Map<string, AttemptRate>();
    for (const [code, defender] of group) {
      let expected = 0;
      for (const [state, count] of defender.chances)
        expected += (count * attempts.get(state)!) / chances.get(state)!;
      rates.set(code, { actual: defender.actual, expected });
    }
    return rates;
  }
  return {
    add,
    compare: () => ({
      P: compareGroup(defenders.P),
      C: compareGroup(defenders.C),
    }),
  };
}
