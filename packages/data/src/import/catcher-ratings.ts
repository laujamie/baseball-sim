/**
 * Rate every catcher in each decade from the consolidated Retrosheet logs.
 *
 * The information used here was obtained free of charge from and is copyrighted
 * by Retrosheet. Interested parties may contact Retrosheet at
 * "www.retrosheet.org".
 */
import type { CatcherDefense, StealDefense } from "@eras/engine";
import { readSource } from "../build/source.ts";
import type { CatchingFile } from "../build/source-files.ts";
import {
  catcherCarryover,
  type CatcherStarts,
  type CatcherTable,
  expectedCatching,
  relativeCaughtOdds,
} from "../ratings/catching.ts";
import {
  type BatteryEvent,
  catcherEffects,
  type CatchingLogs,
  readCatchingLogs,
} from "./catching.ts";
import { getOrAdd } from "./collections.ts";
import { round } from "./numbers.ts";
import { writeSource } from "./output.ts";
import {
  allDecades,
  decadeOf,
  usesDailyLogs,
  yearsInDecade,
} from "./seasons.ts";

const events = ["K", "BB", "passes"] as const;
const untestedStarts = { catcher: 0, all: 0 };
/** Matches the attempt ratings built from play-by-play. */
const priorAttempts = 20;
const typicalCaughtRate = 0.3;

type Throwing = Pick<StealDefense, "caught" | "attempts" | "attemptRatio">;

const catcherKey = (decade: number, player: number) => `${decade}/${player}`;

/**
 * Fit all decades together so pitchers are judged on their whole careers.
 * Catchers get a separate rating in each decade, like every other card.
 */
function fitReceiving(logs: CatchingLogs, event: BatteryEvent) {
  return catcherEffects(logs.batteries, event, {
    key: (b) => catcherKey(decadeOf(b.year), b.catcher),
    expected(key) {
      const [decade, player] = key.split("/").map(Number);
      const starts = logs.starts.get(decade)?.get(player) ?? untestedStarts;
      return expectedCatching(starts)[event];
    },
  });
}

function rateDecade(
  logs: CatchingLogs,
  effects: Map<string, number>[],
  decade: number,
): CatcherTable {
  const starts = logs.starts.get(decade)!;
  const receiving = events.map((event, i) =>
    rateEvent(
      event,
      (player) => effects[i].get(catcherKey(decade, player)),
      starts,
      catcherCarryover(decade)[event],
    ),
  );
  const throwing = readThrowing(logs, decade);
  let caught = 0;
  let attempts = 0;
  for (const line of throwing.values()) {
    caught += line.caught;
    attempts += line.attempts;
  }
  const league = attempts ? caught / attempts : typicalCaughtRate;

  function rate(player?: number): CatcherDefense {
    const record =
      (player !== undefined && starts.get(player)) || untestedStarts;
    const line = (player !== undefined && throwing.get(player)) || {
      caught: 0,
      attempts: 0,
      attemptRatio: 1,
    };
    const [K, BB, passes] = receiving.map((multiplier) => multiplier(player));
    return {
      attemptRatio: line.attemptRatio,
      caught: line.caught,
      attempts: line.attempts,
      caughtOdds: round(
        relativeCaughtOdds(line, league, expectedCatching(record).caught),
        4,
      ),
      receiving: { K, BB, passes, starts: record.catcher },
    };
  }
  const players = new Set(throwing.keys());
  for (const [player, { catcher }] of starts) if (catcher) players.add(player);
  return {
    untested: rate(),
    players: Object.fromEntries([...players].map((id) => [id, rate(id)])),
  };
}

/** Rate one event, centered so that an average start leaves it unchanged. */
function rateEvent(
  event: BatteryEvent,
  effectOf: (player: number) => number | undefined,
  starts: Map<number, CatcherStarts>,
  carryover: number,
) {
  function deviation(player?: number) {
    const record =
      (player !== undefined && starts.get(player)) || untestedStarts;
    const expected = expectedCatching(record)[event];
    const effect = player === undefined ? undefined : effectOf(player);
    return expected + carryover * ((effect ?? expected) - expected);
  }
  let total = 0;
  let games = 0;
  for (const [player, { catcher }] of starts) {
    total += catcher * deviation(player);
    games += catcher;
  }
  const average = total / games;
  return (player?: number) => round(1 + deviation(player) - average, 4);
}

/**
 * Prefer fielding records, which name whoever was catching. Decades with
 * seasons that only list starters credit them with their club's whole game.
 */
function readThrowing(logs: CatchingLogs, decade: number) {
  const throwing = new Map<number, Throwing>();
  if (!yearsInDecade(decade).some(usesDailyLogs)) {
    for (const row of readSource(`${decade}s`).history) {
      if (row.role !== "bat" || !row.tendencies.catcher) continue;
      const { caught, attempts, attemptRatio } = row.tendencies.catcher;
      throwing.set(row.id, { caught, attempts, attemptRatio });
    }
    return throwing;
  }
  const pooled = new Map<
    number,
    { caught: number; attempts: number; expected: number }
  >();
  for (const year of yearsInDecade(decade)) {
    const season = logs.running.get(year);
    if (!season) continue;
    const lines = [...season.values()];
    const rate =
      lines.reduce((sum, line) => sum + line.attempts, 0) /
      lines.reduce((sum, line) => sum + line.reached, 0);
    for (const [player, { caught, attempts, reached }] of season) {
      const line = getOrAdd(pooled, player, () => ({
        caught: 0,
        attempts: 0,
        expected: 0,
      }));
      line.caught += caught;
      line.attempts += attempts;
      line.expected += reached * rate;
    }
  }
  for (const [player, { caught, attempts, expected }] of pooled)
    throwing.set(player, {
      caught,
      attempts,
      attemptRatio: round(
        (attempts + priorAttempts) / (expected + priorAttempts),
        4,
      ),
    });
  return throwing;
}

const logs = await readCatchingLogs();
const effects = events.map((event) => fitReceiving(logs, event));
const tables: CatchingFile = {};
for (const decade of allDecades) {
  tables[decade] = rateDecade(logs, effects, decade);
  console.log(decade, Object.keys(tables[decade].players).length, "catchers");
}
writeSource("catching", tables);
