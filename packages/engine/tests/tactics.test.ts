import test from "node:test";
import assert from "node:assert/strict";
import { era } from "./fixtures.ts";
import {
  buntFactor,
  stealFactor,
  type Situation,
} from "../src/manager/tactics.ts";
import {
  averagePlayer,
  neutralTendencies,
  runnerRules,
  eraRules,
  type RunningProfile,
} from "@eras/engine";

const rules = runnerRules({
  "1:run": [
    [6, 0, [-1, 1, -1], [], 0, "sb2"],
    [2, 1, [-1, -1, -1], [], 0, "cs2"],
    [72],
  ],
  "1:GO": [
    [8, 1, [-1, 1, -1], [], 0, "sh"],
    [72, 1, [0, -1, -1], [], 0, "fc"],
  ],
});

function counts(
  event: "run" | "GO",
  stealRatio: number,
  buntRatio: number,
  context?: Situation,
) {
  const hits: Record<string, number> = {};
  for (let i = 0; i < 1100; i++) {
    const result = rules.transition(
      event,
      [{ owner: 0, slot: 0 }, null, null],
      0,
      { owner: 0, slot: 1 },
      () => (i + 0.5) / 1100,
      Infinity,
      { stealRatio, buntRatio },
      context,
    );
    const key = result?.tag ?? "none";
    hits[key] = (hits[key] ?? 0) + 1;
  }
  return hits;
}

test("more steal attempts preserve the ratio of steals to caught stealing", () => {
  const normal = counts("run", 1, 1);
  const aggressive = counts("run", 2, 1);
  assert.deepEqual(aggressive, { sb2: 150, cs2: 50, none: 900 });
  assert.ok(aggressive.sb2 > normal.sb2 && aggressive.cs2 > normal.cs2);
  assert.deepEqual(counts("run", 1, 2), normal);
});

test("bunt tendencies only shift sacrifice outcomes in eligible tables", () => {
  assert.deepEqual(counts("GO", 1, 1), { sh: 110, fc: 990 });
  assert.deepEqual(counts("GO", 1, 2), { sh: 200, fc: 900 });
  assert.ok(counts("GO", 1, 0.5).sh < 110);
  assert.deepEqual(counts("GO", 2, 1), counts("GO", 1, 1));
});

const tied: Situation = {
  inning: 9,
  catcherOdds: 1,
  pitcherOdds: 1,
  catcherAttempts: 1,
  pitcherAttempts: 1,
  lead: 0,
  walkoff: true,
  era,
  rates: era,
  hitters: [
    { ...averagePlayer, name: "Runner", tendencies: neutralTendencies },
    { ...averagePlayer, name: "Hitter", tendencies: neutralTendencies },
  ],
};
const blowout = { ...tied, lead: 6, walkoff: false };
const power = {
  ...tied,
  rates: { ...era, HR: era.HR + 0.07, K: era.K - 0.07 },
};
test("runner history, leverage and power change steal attempts for the same manager", () => {
  const attempts = (s: Situation, ratio = 1) => {
    const plays = counts("run", ratio, 1, s);
    return (plays.sb2 ?? 0) + (plays.cs2 ?? 0);
  };
  const fast = {
    ...tied,
    hitters: [
      { ...tied.hitters[0], tendencies: { ...neutralTendencies, steal: 2 } },
      tied.hitters[1],
    ],
  };
  assert.ok(attempts(fast) > attempts(tied));
  assert.ok(attempts(tied) > attempts(blowout));
  assert.ok(attempts(tied) > attempts(power));
  assert.ok(attempts(tied, 1.2) > attempts(tied, 0.8));
  const runner = { owner: 0, slot: 0 };
  const third = (outs: number) =>
    stealFactor(tied, [null, runner, null], outs, 1);
  assert.ok(third(2) < third(1));
});

test("sacrifice calls favor late one-run situations and weaker hitters", () => {
  const bunts = (s: Situation, ratio = 1) => counts("GO", 1, ratio, s).sh ?? 0;
  assert.ok(bunts(tied) > bunts({ ...tied, inning: 2, walkoff: false }));
  assert.ok(bunts(tied) > bunts(power));
  assert.ok(bunts(tied) > bunts(blowout));
  assert.ok(bunts(tied, 1.3) > bunts(tied, 0.7));
  assert.ok(buntFactor(tied, 1, 0) > buntFactor(tied, 1, 1));
  assert.equal(buntFactor(tied, 1, 2), 0);
});

test("runner success changes the steal split without changing attempt frequency", () => {
  const outcomes = (stealOdds: number) =>
    counts("run", 1, 1, {
      ...tied,
      hitters: [
        { ...tied.hitters[0], tendencies: { ...neutralTendencies, stealOdds } },
        tied.hitters[1],
      ],
    });
  const normal = outcomes(1);
  assert.deepEqual(normal, counts("run", 1, 1, tied));
  for (const odds of [0.5, 2]) {
    const rolls = outcomes(odds);
    assert.equal(rolls.none, normal.none);
    const expected = (6 * odds ** 0.35) / (6 * odds ** 0.35 + 2);
    assert.ok(Math.abs(rolls.sb2 / (rolls.sb2 + rolls.cs2) - expected) < 0.005);
  }
});

test("a strikeout steal of third uses the runner on second, including in a double steal situation", () => {
  const data = runnerRules({
    "3:K": [
      [5, 1, [-1, 1, 2], [], 0, "sb3"],
      [5, 2, [-1, 1, -1], [], 0, "cs3"],
    ],
  });
  const runner = { slot: 0, owner: 0 };
  const hitter = { slot: 2, owner: 0 };
  const result = (slot: number) =>
    data.transition(
      "K",
      [runner, { slot: 1, owner: 0 }, null],
      0,
      hitter,
      () => 0.54,
      Infinity,
      undefined,
      {
        ...tied,
        hitters: [0, 1, 2].map((i) => ({
          ...averagePlayer,
          name: String(i),
          tendencies: { ...neutralTendencies, stealOdds: i === slot ? 2 : 1 },
        })),
      },
    );
  assert.equal(result(1)?.tag, "sb3");
  assert.equal(result(0)?.tag, "cs3");
  assert.equal(result(2)?.tag, "cs3");
});

test("catcher defense changes steal success without affecting attempts", () => {
  const normal = counts("run", 1, 1, tied);
  const strong = counts("run", 1, 1, { ...tied, catcherOdds: 2 });
  const weak = counts("run", 1, 1, { ...tied, catcherOdds: 0.5 });
  assert.equal(strong.none, normal.none);
  assert.equal(weak.none, normal.none);
  assert.ok(strong.cs2 > normal.cs2 && normal.cs2 > weak.cs2);
});

test("equal changes in relative odds have the largest effect for pitchers, then runners, then catchers", () => {
  const normal = counts("run", 1, 1, tied);
  const pitcher = counts("run", 1, 1, { ...tied, pitcherOdds: 2 });
  const catcher = counts("run", 1, 1, { ...tied, catcherOdds: 2 });
  const runner = counts("run", 1, 1, {
    ...tied,
    hitters: [
      {
        ...tied.hitters[0],
        tendencies: { ...neutralTendencies, stealOdds: 0.5 },
      },
      tied.hitters[1],
    ],
  });
  for (const outcome of [pitcher, runner, catcher])
    assert.equal(outcome.none, normal.none);
  assert.ok(
    pitcher.cs2 > runner.cs2 &&
      runner.cs2 > catcher.cs2 &&
      catcher.cs2 > normal.cs2,
  );
});

test("pitchers deter more attempts than catchers without changing success on an attempt", () => {
  const normal = counts("run", 1, 1, tied);
  const pitcher = counts("run", 1, 1, { ...tied, pitcherAttempts: 0.5 });
  const catcher = counts("run", 1, 1, { ...tied, catcherAttempts: 0.5 });
  const both = counts("run", 1, 1, {
    ...tied,
    pitcherAttempts: 0.5,
    catcherAttempts: 0.5,
  });
  const permissive = counts("run", 1, 1, {
    ...tied,
    pitcherAttempts: 1.5,
    catcherAttempts: 1.5,
  });
  assert.ok(
    both.none > pitcher.none &&
      pitcher.none > catcher.none &&
      catcher.none > normal.none &&
      normal.none > permissive.none,
  );
  for (const trial of [normal, pitcher, catcher, both, permissive]) {
    assert.ok(Math.abs(trial.sb2 / (trial.sb2 + trial.cs2) - 0.75) < 0.01);
  }
  assert.deepEqual(
    counts("run", 1, 1, { ...tied, pitcherAttempts: 1, catcherAttempts: 1 }),
    normal,
  );
  assert.deepEqual(
    counts("GO", 1, 1, { ...tied, pitcherAttempts: 2, catcherAttempts: 2 }),
    counts("GO", 1, 1, tied),
  );
});

test("season year selects the pitching minimum and runner-only plays", () => {
  const profile: RunningProfile = {
    situations: [],
    tables: { "1:run": [[1]], "1:GO": [[1, 1, [0, -1, -1], [], 0, "fc"]] },
    runnerPeriods: {
      before2023: { "1:run": [[1, 1, [-1, -1, -1], [], 0, "cs2"]] },
      since2023: { "1:run": [[1, 0, [-1, 1, -1], [], 0, "sb2"]] },
    },
  };
  const runner = { owner: 0, slot: 0 };
  function play(year?: number, event: "run" | "GO" = "run") {
    return eraRules(profile, year).transition(
      event,
      [runner, null, null],
      0,
      { owner: 0, slot: 1 },
      () => 0,
      Infinity,
    )?.tag;
  }
  assert.equal(eraRules(profile, 2019).minimumBatters, 1);
  assert.equal(eraRules(profile, 2020).minimumBatters, 3);
  assert.equal(play(), undefined);
  assert.equal(play(2022), "cs2");
  assert.equal(play(2023), "sb2");
  assert.equal(play(2023, "GO"), "fc");
});
