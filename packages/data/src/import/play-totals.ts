import type { SplitCounts } from "../ratings/inputs.ts";
import type { Archive } from "./archives.ts";
import { getOrAdd, increment } from "./collections.ts";
import { type CsvRow, selectColumns } from "./csv.ts";
import {
  countThrownPitches,
  hasWholePitchSequence,
  readBaseOutState,
  readPlays,
} from "./plays.ts";
import { firstCompleteYear } from "./seasons.ts";

export type PitchingRole = "sp" | "rp";
export type PlayerRole = "bat" | PitchingRole;

type OutingDetails = {
  leadOnEntry?: number;
  pitches: number;
  interference: number;
};
export type StealAttemptsAgainst = { actual: number; expected: number };

export type SplitsByOpponentHand = [left: SplitCounts, right: SplitCounts];

export type PlayTotals = {
  outings: Map<string, OutingDetails>;
  splits: Map<string, SplitsByOpponentHand>;
  outTypes: { ground: number; fly: number; line: number };
  stealAttempts: {
    P: Map<string, StealAttemptsAgainst>;
    C: Map<string, StealAttemptsAgainst>;
  };
};

const play = selectColumns(
  "gid event pitches pitcher batter f2 batteam pitteam bathand pithand pa",
  "top_bot score_v score_h ground fly line outs_pre outs_post br1_pre br2_pre",
  "br3_pre sb2 sb3 sbh cs2 cs3 csh k walk hbp single double triple hr ab sf xi",
);
const bases = [play.br1_pre, play.br2_pre, play.br3_pre] as const;
const steals = [play.sb2, play.sb3, play.sbh, play.cs2, play.cs3, play.csh];
const splitCountColumns = [
  play.pa,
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
  const attempts = countStealAttemptsAgainstDefenders();
  for (const row of await readPlays(archive, year, play)) {
    const game = row.text(play.gid);
    if (!games.has(game)) continue;
    const finished = row.isSet(play.pa);
    const pitcher = row.text(play.pitcher);
    attempts.add(row, finished, pitcher);

    const key = outingKey(game, pitcher);
    const outing = getOrAdd(totals.outings, key, (): OutingDetails => ({
      pitches: 0,
      interference: 0,
    }));
    if (hasWholePitchSequence(row, play))
      outing.pitches += countThrownPitches(row, play.pitches);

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
    outing.leadOnEntry ??= pitcherLead(row);
    if (row.isSet(play.xi)) outing.interference++;
    if (
      row.integerOrZero(play.outs_pre) !== row.integerOrZero(play.outs_post)
    ) {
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

function readHands(row: CsvRow) {
  const throws = row.text(play.pithand);
  const listedBats = row.text(play.bathand);
  const isSwitchHitter = listedBats === "B";
  const oppositePitcher = throws === "L" ? "R" : "L";
  const bats = isSwitchHitter ? oppositePitcher : listedBats;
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
  splitCountColumns.forEach((column, i) => {
    if (row.isSet(column)) counts[i]++;
  });
}

export function emptySplits(): SplitsByOpponentHand {
  return [
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  ];
}

function pitcherLead(row: CsvRow) {
  const homeLead =
    row.integerOrZero(play.score_h) - row.integerOrZero(play.score_v);
  const isTopOfInning = row.equals(play.top_bot, "0");
  const homeTeamIsPitching = isTopOfInning;
  return homeTeamIsPitching ? homeLead : -homeLead;
}

function countStealAttemptsAgainstDefenders() {
  type Defender = { actual: number; chancesByState: Map<number, number> };
  const defenders = {
    P: new Map<string, Defender>(),
    C: new Map<string, Defender>(),
  };
  const leagueChancesByState = new Map<number, number>();
  const leagueAttemptsByState = new Map<number, number>();

  function add(row: CsvRow, finished: boolean, pitcher: string) {
    if (bases.every((base) => row.isEmpty(base))) return;
    const tries = steals.filter((steal) => row.isSet(steal)).length;
    if (!tries && !finished) return;
    const state = readBaseOutState(row, play.outs_pre, bases);
    increment(leagueChancesByState, state);
    increment(leagueAttemptsByState, state, tries);
    const battery = [
      [defenders.P, pitcher],
      [defenders.C, row.text(play.f2)],
    ] as const;
    for (const [group, code] of battery) {
      if (!code) continue;
      const defender = getOrAdd(group, code, () => ({
        actual: 0,
        chancesByState: new Map(),
      }));
      defender.actual += tries;
      increment(defender.chancesByState, state);
    }
  }

  function compareWithLeague(group: Map<string, Defender>) {
    const rates = new Map<string, StealAttemptsAgainst>();
    for (const [code, defender] of group) {
      let expected = 0;
      for (const [state, chances] of defender.chancesByState)
        expected +=
          (chances * leagueAttemptsByState.get(state)!) /
          leagueChancesByState.get(state)!;
      rates.set(code, { actual: defender.actual, expected });
    }
    return rates;
  }
  return {
    add,
    compare: () => ({
      P: compareWithLeague(defenders.P),
      C: compareWithLeague(defenders.C),
    }),
  };
}
