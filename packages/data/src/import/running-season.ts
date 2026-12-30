import { type Event, events as allEvents } from "@eras/engine";
import { openArchive } from "./archives.ts";
import { getOrAdd, increment } from "./collections.ts";
import { type CsvRow, selectColumns } from "./csv.ts";
import { baseOutStates, readBaseOutState, readPlays } from "./plays.ts";
import { firstCompleteYear } from "./seasons.ts";

const play = selectColumns(
  "gid event gametype inning top_bot outs_pre outs_post pa rbi runs batter",
  "br1_pre br2_pre br3_pre br1_post br2_post br3_post run_b run1 run2 run3",
  "walk hbp hr single double triple k line fly wp pb bk sb2 sb3 sbh cs2 cs3",
  "csh pko1 pko2 pko3 roe gdp sf sh fc xi",
);
const bases = [play.br1_pre, play.br2_pre, play.br3_pre] as const;
const basesAfter = [play.br1_post, play.br2_post, play.br3_post];
const batterThenRunnersScored = [play.run_b, play.run1, play.run2, play.run3];
const eventColumns: [column: number, event: Event][] = [
  [play.walk, "BB"],
  [play.hbp, "HBP"],
  [play.hr, "HR"],
  [play.single, "1B"],
  [play.double, "2B"],
  [play.triple, "3B"],
  [play.k, "K"],
  [play.line, "LO"],
  [play.fly, "FO"],
];
const tagsByPriority = [
  "wp",
  "pb",
  "bk",
  "sb2",
  "sb3",
  "sbh",
  "cs2",
  "cs3",
  "csh",
  "pko1",
  "pko2",
  "pko3",
  "roe",
  "gdp",
  "sf",
  "sh",
  "fc",
  "xi",
] as const;
const eventsWithFixedAdvances = new Set<Event | "run">([
  "BB",
  "HBP",
  "HR",
  "3B",
]);
export const tabulatedEvents = [
  "run",
  ...allEvents.filter((event) => !eventsWithFixedAdvances.has(event)),
];

type StateAndEvent = string;
type EncodedOutcome = string;
const noRunnerEvent: EncodedOutcome = "[]";

export type RunningSeason = {
  tables: Map<StateAndEvent, Map<EncodedOutcome, number>>;
  actual: ReturnType<typeof emptyActuals>;
  situations: Map<Event, number>[];
};

const noExtraBaseChancesOrAdvances = {
  firstSingles: 0,
  firstThird: 0,
  secondSingles: 0,
  secondHome: 0,
  firstDoubles: 0,
  firstHome: 0,
};

export function emptyActuals() {
  return {
    runs: 0,
    pa: 0,
    games: 0,
    stealPlays: 0,
    caughtPlays: 0,
    gdp: 0,
    runnerOuts: 0,
    ...noExtraBaseChancesOrAdvances,
  };
}

type Play = ReturnType<typeof readPlay>;

function readPlay(row: CsvRow) {
  const finished = row.isSet(play.pa);
  const outs =
    row.integerOrZero(play.outs_post) - row.integerOrZero(play.outs_pre);
  const before = [play.batter, ...bases].map((column) => row.text(column));
  const after = basesAfter.map((column) => row.text(column));
  const leadRunnerToBatter = [3, 2, 1, 0];
  const scorers = leadRunnerToBatter.filter(
    (i) => !row.isEmpty(batterThenRunnersScored[i]),
  );
  const event: Event | "run" = finished
    ? (eventColumns.find(([column]) => row.isSet(column))?.[1] ?? "GO")
    : "run";
  return {
    finished,
    outs,
    before,
    after,
    scorers,
    event,
    tag: tagsByPriority.find((name) => row.isSet(play[name])) ?? "",
  };
}

export async function readRunningSeason(year: number): Promise<RunningSeason> {
  const season: RunningSeason = {
    tables: new Map(),
    actual: emptyActuals(),
    situations: Array.from({ length: baseOutStates }, () => new Map()),
  };
  const archive = await openArchive(year);
  for (const row of await readPlays(archive, year, play)) {
    if (!row.equals(play.gametype, "regular")) continue;
    const details = readPlay(row);
    season.actual.runs += row.integerOrZero(play.runs);
    season.actual.pa += Number(details.finished);
    if (!hasEffect(details)) continue;
    addActuals(season.actual, details);
    const walkOffMayCutAdvancesShort =
      row.integerOrZero(play.inning) >= 9 && row.isSet(play.top_bot);
    if (walkOffMayCutAdvancesShort) continue;
    if (!accountsForEveryone(details, row.integerOrZero(play.outs_post)))
      continue;
    if (details.scorers.length !== row.integerOrZero(play.runs))
      throw Error("Runs and scorers differ in " + row.text(play.gid));
    addPlay(season, row, details, year);
  }
  return season;
}

function hasEffect({ finished, outs, scorers, before, after }: Play) {
  const moved = after.some((player, i) => player !== before[i + 1]);
  return finished || outs !== 0 || scorers.length > 0 || moved;
}

function addActuals(actual: RunningSeason["actual"], details: Play) {
  const { finished, outs, before, after, scorers, event, tag } = details;
  if (tag.startsWith("sb")) actual.stealPlays++;
  if (tag.startsWith("cs")) actual.caughtPlays++;
  if (tag === "gdp") actual.gdp++;
  if (!finished) actual.runnerOuts += outs;
  const [, first, second] = before;
  if (event === "1B" && first) {
    actual.firstSingles++;
    if (after[2] === first) actual.firstThird++;
  }
  if (event === "1B" && second) {
    actual.secondSingles++;
    if (scorers.includes(2)) actual.secondHome++;
  }
  if (event === "2B" && first) {
    actual.firstDoubles++;
    if (scorers.includes(1)) actual.firstHome++;
  }
}

function accountsForEveryone(details: Play, outsAfter: number) {
  const { finished, outs, before, after, scorers } = details;
  if (after.some((player) => player && !before.includes(player))) return false;
  const inningEnded = outsAfter === 3;
  if (inningEnded) return true;
  const present = before.slice(1).filter(Boolean).length + Number(finished);
  const remaining = after.filter(Boolean).length;
  return present === remaining + outs + scorers.length;
}

function addPlay(
  season: RunningSeason,
  row: CsvRow,
  details: Play,
  year: number,
) {
  const { finished, outs, before, after, scorers, event, tag } = details;
  const state = readBaseOutState(row, play.outs_pre, bases);
  const table = (name: string) =>
    getOrAdd(season.tables, `${state}:${name}`, () => new Map());
  if (event !== "run") {
    increment(table("run"), noRunnerEvent);
    increment(season.situations[state], event);
  }
  if (eventsWithFixedAdvances.has(event)) return;

  const destinations = after.map((player) =>
    player ? before.indexOf(player) : -1,
  );
  const used = [...destinations.filter((i) => i >= 0), ...scorers];
  const batterAdvancedMidAppearance = !finished && used.includes(0);
  if (batterAdvancedMidAppearance) return;
  const consistent =
    new Set(used).size === used.length && used.every((i) => before[i]);
  if (!consistent) {
    if (year < firstCompleteYear) return;
    throw Error("Inconsistent runners in " + row.text(play.gid));
  }
  const rbi = row.integerOrZero(play.rbi);
  const outcome: EncodedOutcome = JSON.stringify([
    outs,
    destinations,
    scorers,
    rbi,
    tag,
  ]);
  increment(table(event), outcome);
}
