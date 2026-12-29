import test from "node:test";
import assert from "node:assert/strict";
import {
  averagePlayer,
  matchup,
  seeded,
  simulate,
  type PitchProfile,
  type Rates,
} from "@eras/engine";
import { pitchAppearance, pitchMatchup } from "../src/pitches.ts";
import { teams, era } from "./fixtures.ts";

const rows = Array.from({ length: 12 }, () => ({
  B: 35,
  C: 15,
  S: 10,
  F: 18,
  X: 21,
  H: 1,
}));
const counts = pitchMatchup(rows, averagePlayer, averagePlayer);
// With the original ending probabilities, each pitch uses the raw row above.
const { BB, K, HBP, contact } = counts[0].endings;
const rates: Rates = {
  BB,
  K,
  HBP,
  "1B": 0,
  "2B": 0,
  "3B": 0,
  HR: 0,
  GO: contact,
  FO: 0,
  LO: 0,
};

test("one draw per pitch, plus one for contact, with two-strike fouls repeating", () => {
  function play(...rolls: number[]) {
    const result = pitchAppearance(counts, rates, () => rolls.shift()!);
    assert.equal(rolls.length, 0);
    assert.equal(result.sequence.length, result.pitches);
    return result;
  }
  assert.deepEqual(play(0.4, 0.6, 0.65, 0.75, 0.55), {
    event: "K",
    sequence: "CFFFS",
    pitches: 5,
  });
  assert.deepEqual(play(0, 0, 0, 0.4, 0.55, 0.65, 0), {
    event: "BB",
    sequence: "BBBCSFB",
    pitches: 7,
  });
  assert.deepEqual(play(0.785), { event: "HBP", sequence: "H", pitches: 1 });
  assert.deepEqual(play(0.9, 0.2), { event: "GO", sequence: "X", pitches: 1 });
  assert.throws(() => pitchAppearance(counts, rates, () => 0.7), /Pitch limit/);
});

test("pitch tendencies change the path while preserving matchup targets", () => {
  const profile: PitchProfile = {
    B: 1,
    C: 1,
    S: 2,
    F: 1,
    X: 1,
    ground: 2,
    fly: 1,
    line: 1,
  };
  const pitcher = { ...averagePlayer, pitchProfile: profile };
  const target = matchup(era, averagePlayer, pitcher);
  assert.ok(target.GO > era.GO);
  assert.ok(target.FO < era.FO);
  assert.ok(Math.abs(target.HR - era.HR) < 1e-12);
  const adjusted = pitchMatchup(rows, averagePlayer, pitcher);
  const random = seeded(4321);
  const trials = 50000;
  const outcomes = new Map<string, number>();
  let swinging = 0;
  let called = 0;
  for (let i = 0; i < trials; i++) {
    const { event, sequence } = pitchAppearance(adjusted, target, random);
    outcomes.set(event, (outcomes.get(event) ?? 0) + 1);
    if (sequence.endsWith("S")) swinging++;
    if (sequence.endsWith("C")) called++;
  }
  assert.ok(swinging > called);
  for (const [event, probability] of Object.entries(target)) {
    const observed = (outcomes.get(event) ?? 0) / trials;
    assert.ok(Math.abs(observed - probability) < 0.008, event);
  }
});

test("pitch totals agree with the play log and recording doesn't change the game", () => {
  const rules = {
    automaticRunner: false,
    pitchCounts: rows,
    transition: () => undefined,
  };
  const game = simulate(teams, era, 88, true, rules);
  assert.deepEqual(simulate(teams, era, 88, false, rules).boxes, game.boxes);
  for (const [side, box] of game.boxes.entries()) {
    for (const pitcher of box.pitchers) {
      let total = 0;
      for (const play of game.plays) {
        if (
          play.side === side ||
          play.event === "run" ||
          play.pitcher !== pitcher.name
        )
          continue;
        assert.ok(play.pitches);
        total += play.pitches.length;
      }
      assert.equal(pitcher.pitches, total);
    }
  }
});
