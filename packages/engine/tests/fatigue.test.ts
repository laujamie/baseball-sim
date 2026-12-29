import test from "node:test";
import assert from "node:assert/strict";
import {
  averagePlayer,
  neutralFactors,
  simulate,
  type Rates,
  type Team,
} from "@eras/engine";
import { gameMatchups } from "../src/matchup.ts";
import {
  workloadEffect,
  familiarityEffect,
  liveRates,
} from "../src/effectiveness.ts";
import { effectivePitches } from "../src/workload.ts";
import { era, teams } from "./fixtures.ts";

test("workload shifts hits once, with separate starter and relief curves", () => {
  const player = { ...teams[0].staff[0], carryoverPitches: 15 };
  assert.equal(effectivePitches(player, { pitches: 30, BF: 10 }), 45);
  for (const starter of [true, false]) {
    const hitRate = (pitches: number) =>
      liveRates(era, workloadEffect(starter, pitches), 0);
    const fresh = hitRate(0);
    const late = hitRate(150);
    assert.ok(late.HR > fresh.HR);
    assert.ok(late["1B"] > fresh["1B"]);
    assert.equal(late.K, fresh.K);
    assert.equal(late.BB, fresh.BB);
    assert.deepEqual(late, hitRate(250));
    assert.ok(
      Math.abs(Object.values(late).reduce((a, b) => a + b, 0) - 1) < 1e-12,
    );
  }
  assert.notEqual(workloadEffect(true, 30).HR, workloadEffect(false, 30).HR);
});

test("meetings follow actual hitters and pitchers, independent of projections and workload", () => {
  const players = [averagePlayer, averagePlayer];
  const game = gameMatchups(era, players, players);
  const lookup = () => game.against(0, { ...neutralFactors, BB: 1.3 }, 80);
  const first = lookup()(0);
  assert.deepEqual(lookup()(0), first);
  game.play(0, 0, first, () => 0.5, false);
  const second = lookup()(0);
  assert.ok(Math.abs(first.K - second.K - 0.02364417) < 1e-7);
  assert.equal(second.HR, first.HR);
  assert.equal(second.BB, first.BB);
  assert.deepEqual(lookup()(1), first);
  assert.deepEqual(game.against(1)(0), game.against(1)(1));
  game.play(0, 0, second, () => 0.5, true);
  assert.ok(Math.abs(first.K - lookup()(0).K - 0.03404752) < 1e-7);
  assert.equal(familiarityEffect(false, 2), familiarityEffect(false, 3));
  assert.equal(familiarityEffect(true, 3), familiarityEffect(true, 10));
  assert.ok(Math.abs(game.neutralRates(0).K - era.K) < 1e-12);
});

test("extreme custom rates stay nonnegative and impossible events stay impossible", () => {
  const rare = {
    ...era,
    K: 0.001,
    "1B": 0,
    "2B": 0,
    "3B": 0,
    HR: 0.998,
    BB: 0,
    HBP: 0,
    GO: 0.001,
    FO: 0,
    LO: 0,
  };
  const adjusted = liveRates(
    rare,
    workloadEffect(true, 120),
    familiarityEffect(true, 5),
  );
  assert.ok(Object.values(adjusted).every((x) => x >= 0));
  assert.equal(adjusted["1B"], 0);
  assert.ok(
    Math.abs(Object.values(adjusted).reduce((a, b) => a + b, 0) - 1) < 1e-12,
  );
});

test("a new pitcher starts with a fresh meeting even after the order turns over", () => {
  const observed: Rates[] = [];
  const hitter = teams[0].lineup[0];
  const offense: Team = {
    ...teams[0],
    lineup: Array(9).fill(hitter),
    bench: [hitter],
    positions: Array(9).fill("DH"),
    selectBatter({ rates, current }) {
      observed.push(rates(current));
      return current;
    },
  };
  const pitcher = { ...teams[1].staff[0], pitchesPerGame: 4 };
  const defense: Team = {
    ...teams[1],
    staff: [pitcher, { ...pitcher }],
    selectPitcher: ({ lines }) => (lines[0].BF >= 10 ? 1 : 0),
  };
  const pitchCounts = Array.from({ length: 12 }, () => ({
    B: 35,
    C: 15,
    S: 10,
    F: 18,
    X: 21,
    H: 1,
  }));
  const game = simulate([offense, defense], era, 75, true, {
    automaticRunner: false,
    pitchCounts,
    transition: () => undefined,
  });
  assert.ok(game.boxes[1].pitchers[0].pitches >= 10);
  assert.equal(observed[5].K, observed[0].K);
  assert.ok(observed[9].K < observed[0].K);
  assert.ok(observed[9].HR > observed[0].HR);
  assert.ok(observed[10].K > observed[9].K);
});

test("a runner-only play leaves the next batter on their first meeting", () => {
  const hitter = teams[0].lineup[0];
  const offense: Team = { ...teams[0], lineup: Array(9).fill(hitter) };
  const observations: number[] = [];
  let placed = false;
  simulate([offense, teams[1]], era, 42, true, {
    automaticRunner: false,
    transition(
      event,
      bases,
      outs,
      batter,
      _random,
      _needed,
      _tactics,
      situation,
    ) {
      if (!placed) {
        placed = true;
        return {
          bases: [batter, null, null],
          outs,
          scored: [],
          dp: false,
          sf: false,
        };
      }
      if (event === "run" && observations.length < 2) {
        observations.push(situation!.rates.K);
        if (observations.length === 1)
          return {
            bases: [null, bases[0], null],
            outs,
            scored: [],
            dp: false,
            sf: false,
          };
      }
    },
  });
  assert.equal(observations.length, 2);
  assert.equal(observations[0], observations[1]);
});
