import test from "node:test";
import assert from "node:assert/strict";
import {
  type Bases,
  type Event,
  neutralTendencies,
  runnerRules,
  simulate,
  speedEffects,
} from "@eras/engine";
import { era, teams } from "./fixtures.ts";

const rules = runnerRules({
  // A single with a runner on first: stop at second, or go to third.
  "1:1B": [
    [70, 0, [0, 1, -1], [], 0, ""],
    [30, 0, [0, -1, 1], [], 0, ""],
  ],
  // Runners on first and second. Both move up one base, or both take two.
  "3:1B": [
    [60, 0, [0, 1, 2], [], 0, ""],
    [40, 0, [0, -1, 1], [2], 1, ""],
  ],
  "1:GO": [
    [40, 2, [-1, -1, -1], [], 0, "gdp"],
    [60, 1, [0, -1, -1], [], 0, ""],
  ],
  // A fly ball with two outs ends the inning.
  "20:FO": [[1, 1, [-1, -1, -1], [], 0, ""]],
  "4:FO": [
    [50, 1, [-1, -1, 3], [], 0, ""],
    [50, 1, [-1, -1, -1], [3], 1, "sf"],
  ],
});
const batter = { slot: 0, owner: 0 };
const first = { slot: 1, owner: 0 };
const second = { slot: 2, owner: 0 };
const rolls = 10_000;

function rate(
  event: Event,
  bases: Bases,
  speeds: number[] | undefined,
  matches: (move: NonNullable<ReturnType<typeof rules.transition>>) => boolean,
) {
  let count = 0;
  for (let i = 0; i < rolls; i++) {
    const random = () => (i + 0.5) / rolls;
    const move = rules.transition(
      event,
      bases,
      0,
      batter,
      random,
      Infinity,
      undefined,
      undefined,
      speeds,
    );
    if (matches(move!)) count++;
  }
  return count / rolls;
}
const logOdds = (p: number) => Math.log(p / (1 - p));
function near(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) < 0.01, `${actual} ${expected}`);
}

test("speed moves the odds of going from first to third", () => {
  const toThird = (speeds?: number[]) =>
    rate("1B", [first, null, null], speeds, (m) => m.bases[2] === first);
  near(toThird(), 0.3);
  near(toThird([0, 0, 0]), 0.3);
  for (const speed of [-0.8, 0.5])
    near(
      logOdds(toThird([0, speed, 0])) - logOdds(0.3),
      speed * speedEffects.firstToThird,
    );
  // The batter's own speed plays no part.
  near(toThird([1, 0, 0]), 0.3);
});

test("everyone who took an extra base shares credit for the play", () => {
  const bothAdvance = (speeds: number[]) =>
    rate("1B", [first, second, null], speeds, (m) => m.scored.length === 1);
  near(
    logOdds(bothAdvance([0, 0.4, 0.2])) - logOdds(0.4),
    0.4 * speedEffects.firstToThird + 0.2 * speedEffects.secondToHome,
  );
});

test("fast batters avoid double plays, whoever is on first", () => {
  const doublePlays = (speeds: number[]) =>
    rate("GO", [first, null, null], speeds, (m) => m.dp);
  near(doublePlays([0, 1, 0]), 0.4);
  near(
    logOdds(0.4) - logOdds(doublePlays([0.5, 0, 0])),
    0.5 * speedEffects.avoidDoublePlay,
  );
});

test("fast runners score from third on fly balls", () => {
  const scores = (speed: number) =>
    rate("FO", [null, null, first], [0, speed, 0], (m) => m.sf);
  near(logOdds(scores(0.6)), 0.6 * speedEffects.tagFromThird);
  assert.ok(scores(-0.6) < 0.5);
});

test("a team of average runners plays the same games as before", () => {
  const rated = teams.map((team) => ({
    ...team,
    lineup: team.lineup.map((h) => ({
      ...h,
      tendencies: {
        ...neutralTendencies,
        speed: { rating: 0, taken: 0, chances: 0 },
      },
    })),
  })) as typeof teams;
  for (let seed = 1; seed <= 20; seed++)
    assert.deepEqual(
      simulate(rated, era, seed, true),
      simulate(teams, era, seed, true),
    );
});
