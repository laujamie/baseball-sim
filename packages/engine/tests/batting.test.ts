import test from "node:test";
import assert from "node:assert/strict";
import { managers, type BattingDecision } from "@eras/engine";
import { selectBatter } from "../src/manager/batting.ts";
import { era } from "./fixtures.ts";

const runner = { slot: 2, owner: 0 };
function decision(
  gain: number,
  changes: Partial<BattingDecision> = {},
): BattingDecision {
  return {
    inning: 8,
    lead: 0,
    outs: 0,
    bases: [null, null, null],
    current: 0,
    candidates: [1],
    reserves: 4,
    rates: (i) =>
      i ? { ...era, "1B": era["1B"] + gain, K: era.K - gain } : era,
    neutralRates: () => era,
    ...changes,
  };
}

test("a fifth-inning rally can outweigh a routine eighth-inning matchup", () => {
  const rally = decision(0.021, { inning: 5, bases: [runner, runner, runner] });
  assert.equal(selectBatter(rally, 1), 1);
  assert.equal(selectBatter({ ...rally, inning: 1 }, 1), 0);
  assert.equal(selectBatter(decision(0.021), 1), 0);
  assert.equal(selectBatter({ ...rally, lead: 5 }, 1), 0);
  assert.equal(selectBatter(decision(0, { inning: 12 }), 1.5), 0);
});

test("a manager's career usage continuously changes the required advantage", () => {
  const close = decision(0.0245);
  assert.equal(selectBatter(close, managers.cashk001.benchRatio), 1);
  assert.equal(selectBatter(close, managers.baked002.benchRatio), 0);
  assert.equal(selectBatter(close, 1.01), 1);
  assert.equal(selectBatter(close, 0.99), 0);
});

test("protect the last reserve and account for losing a strong hitter's later trips", () => {
  const matchup = decision(0.03);
  assert.equal(selectBatter(matchup, 1), 1);
  assert.equal(selectBatter({ ...matchup, reserves: 1 }, 1), 0);
  const star = {
    ...matchup,
    neutralRates: (i: number) =>
      i ? era : { ...era, HR: era.HR + 0.02, K: era.K - 0.02 },
  };
  assert.equal(selectBatter(star, 1), 0);
  assert.equal(selectBatter({ ...star, inning: 9 }, 1), 1);
});
