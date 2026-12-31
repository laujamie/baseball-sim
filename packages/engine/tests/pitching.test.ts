import test from "node:test";
import hooks from "../src/manager/hooks.json" with { type: "json" };
import { era } from "./fixtures.ts";
import assert from "node:assert/strict";
import {
  neutralFactors,
  neutralPlatoon,
  neutralStealDefense,
  managerChoices,
  managers,
  manage,
  type BattingDecision,
  type Manager,
  type Staff,
  type History,
} from "@eras/engine";

function pitcher(id: number): Staff {
  return {
    ...neutralPlatoon,
    holdRunners: neutralStealDefense,
    id,
    name: String(id),
    factors: neutralFactors,
    pitchesPerGame: 95,
    limit: 25,
    closer: 0,
    setup: 0,
    quality: 0,
  };
}
function manager(history: History = new Map(), profile?: Manager) {
  const closer = { ...pitcher(2), closer: 1 };
  return manage(
    {
      name: "Test",
      lineup: [],
      starter: pitcher(1),
      bullpen: [closer, pitcher(3)],
    },
    history,
    10,
    42,
    profile,
  );
}
const unused = { BF: 0, pitches: 0, outs: 0, R: 0, BB: 0, H: 0 };
const ninth = { inning: 9, lead: 1, outs: 1, runners: 0, current: 0 };

test("pinch hitting accounts for the innings a starter can still pitch", () => {
  const { team } = manager();
  const runner = { slot: 1, owner: 0 };
  const rally: BattingDecision = {
    inning: 3,
    lead: -1,
    outs: 2,
    bases: [runner, runner, runner],
    current: 8,
    candidates: [9],
    reserves: 4,
    rates: (i: number) => (i === 8 ? { ...era, "1B": 0, HR: 0 } : era),
    neutralRates: () => era,
  };
  const line = { ...unused, BF: 10, pitches: 40, outs: 6, R: 1 };
  const choose = (battingStarter?: typeof line) =>
    team.selectBatter!({ ...rally, battingStarter });
  const quiet: BattingDecision = {
    ...rally,
    inning: 6,
    lead: 0,
    bases: [null, null, null],
    battingStarter: { ...line, outs: 15, pitches: 60 },
  };
  assert.equal(team.selectBatter!(quiet), 8);
  assert.equal(team.selectBatter!({ ...quiet, inning: 7 }), 9);
  assert.equal(
    team.selectBatter!({
      ...quiet,
      battingStarter: { ...line, outs: 15, pitches: 110 },
    }),
    9,
  );
  const october = manage(
    { name: "Test", lineup: [], starter: pitcher(1), bullpen: [pitcher(2)] },
    new Map(),
    10,
    42,
    undefined,
    { year: 2015, postseason: true },
  );
  assert.equal(october.team.selectBatter!(quiet), 9);
  assert.equal(choose(), 9);
  assert.equal(choose(line), 8);
  assert.equal(choose({ ...line, pitches: 55, R: 5 }), 9);
  assert.equal(choose({ ...line, pitches: 95 }), 9);
  assert.equal(
    team.selectBatter!({
      ...rally,
      inning: 6,
      battingStarter: { ...line, outs: 15, pitches: 60 },
    }),
    9,
  );
});

test("a starter facing trouble can be pulled at 46 pitches", () => {
  const { team } = manager();
  const choose = (pitches: number) =>
    team.selectPitcher!({
      ...ninth,
      runners: 2,
      lines: [{ ...unused, BF: 12, pitches }, unused, unused],
    });
  assert.equal(choose(45), 0);
  assert.notEqual(choose(46), 0);
});

test("heavy usage yesterday can override the closer preference in a save situation", () => {
  function chosen(history: History) {
    const { team, staff } = manager(history);
    const index = team.selectPitcher!({
      ...ninth,
      lines: [{ ...unused, BF: 25, pitches: 125 }, unused, unused],
    });
    return staff[index].id;
  }
  assert.equal(chosen(new Map()), 2);
  assert.equal(chosen(new Map([[2, { day: 9, pitches: 27, streak: 1 }]])), 3);
});

test("finishing an inning releases a reliever from the three-batter minimum", () => {
  const { team } = manager();
  const choose = (outs: number) =>
    team.selectPitcher!({
      ...ninth,
      current: 1,
      outs,
      lines: [
        { ...unused, BF: 25 },
        { ...unused, BF: 2, pitches: 30, outs: 1, R: 4 },
        unused,
      ],
    });
  assert.equal(choose(2), 1);
  assert.equal(choose(0), 2);
});

test("the next three hitters can change the choice between otherwise equal relievers", async () => {
  const { era } = await import("./fixtures.ts");
  function choice(hand: "L" | "R") {
    const { team, staff } = manage(
      {
        name: "Test",
        lineup: [],
        starter: pitcher(1),
        bullpen: [
          { ...pitcher(2), hand: "R" },
          { ...pitcher(3), hand: "L" },
        ],
      },
      new Map(),
      1,
      42,
    );
    const upcoming = Array(3).fill({
      name: "Slugger",
      factors: neutralFactors,
      hand,
      share: 0.3,
      contrast: [0, 0, 0, 0, 0, 0, hand === "L" ? -1 : 1],
    });
    const index = team.selectPitcher!({
      ...ninth,
      era,
      upcoming,
      lines: [{ ...unused, BF: 25, pitches: 125 }, unused, unused],
    });
    return staff[index].hand;
  }
  assert.equal(choice("R"), "R");
  assert.equal(choice("L"), "L");
});

test("the selected manager shifts the starter workload target", () => {
  function hook(profile?: Manager) {
    const { team } = manager(new Map(), profile);
    return Array.from({ length: 150 }, (_, pitches) => pitches).find(
      (pitches) =>
        team.selectPitcher!({
          ...ninth,
          lines: [{ ...unused, BF: 12, pitches }, unused, unused],
        }) !== 0,
    )!;
  }
  assert.equal(hook("balanced"), hook());
  assert.ok(hook("cashk001") < hook());
});

test("equal batters faced can produce different hooks for starters and relievers", () => {
  function keep(current: number, pitches: number) {
    const { team } = manager();
    const lines = [unused, unused, unused];
    lines[current] = { ...unused, BF: current ? 5 : 22, pitches };
    return team.selectPitcher!({ ...ninth, current, lines }) === current;
  }
  assert.ok(keep(0, 70));
  assert.ok(!keep(0, 120));
  assert.ok(keep(1, 26));
  assert.ok(!keep(1, 27));
});

test("fatigue accumulates pitches on the same day and tracks consecutive days", () => {
  const history: History = new Map([[1, { day: 9, pitches: 9, streak: 1 }]]);
  const { finish } = manager(history);
  finish([{ BF: 3, pitches: 13 }, unused]);
  finish([{ BF: 3, pitches: 18 }, unused]);
  assert.deepEqual(history.get(1), { day: 10, pitches: 31, streak: 2 });
  assert.equal(history.size, 1);
});

test("standalone games without pitch sequences still accrue fatigue", () => {
  const history: History = new Map();
  manager(history).finish([{ BF: 10, pitches: 0 }]);
  assert.equal(history.get(1)?.pitches, 39);
});

test("manager choices pool full careers and exclude short stints", () => {
  assert.ok(managerChoices.some(([, m]) => m.name === "Connie Mack"));
  for (const [, profile] of managerChoices) {
    assert.ok(profile.games >= 162);
    assert.ok(profile.wins + profile.losses <= profile.games);
    assert.ok(Number.isFinite(profile.starterAdjustment));
    assert.ok(profile.benchRatio > 0);
  }
  assert.equal(
    managerChoices.filter(([, m]) => m.name === "Joe Torre").length,
    1,
  );
  assert.equal(managers.torrj101.games, 4282);
});

test("recent pitches carry over for effectiveness without inflating recorded totals", () => {
  function carryover(gap: number, pitches: number) {
    const history: History = new Map([
      [2, { day: 10 - gap, pitches, streak: 1 }],
    ]);
    const { staff, finish } = manager(history);
    const index = staff.findIndex((p) => p.id === 2);
    finish(
      staff.map((_, i) => (i === index ? { BF: 4, pitches: 16 } : unused)),
    );
    assert.equal(history.get(2)?.pitches, gap === 0 ? pitches + 16 : 16);
    return staff[index].carryoverPitches;
  }
  assert.equal(carryover(0, 30), 30);
  assert.equal(carryover(1, 30), 15);
  assert.equal(carryover(2, 30), 0);
  assert.equal(carryover(2, 40), 10);
  assert.equal(carryover(3, 40), 0);
});

test("only the old rule allows a one-batter specialist swap in a close inning", async () => {
  const { era } = await import("./fixtures.ts");
  const { team, staff } = manage(
    {
      name: "Test",
      lineup: [],
      starter: pitcher(1),
      bullpen: [
        { ...pitcher(2), hand: "L", pitchesPerGame: 12 },
        { ...pitcher(3), hand: "R", pitchesPerGame: 12 },
      ],
    },
    new Map(),
    10,
    42,
  );
  const current = staff.findIndex((p) => p.hand === "L");
  function choice(minimumBatters: 1 | 3, contrast: number, lead = 1) {
    return team.selectPitcher!({
      ...ninth,
      lead,
      current,
      minimumBatters,
      era,
      upcoming: [
        {
          name: "Righty",
          hand: "R",
          factors: neutralFactors,
          share: 0.3,
          contrast: [0, 0, 0, 0, 0, 0, contrast],
        },
      ],
      lines: staff.map((_, i) =>
        i === current ? { ...unused, BF: 1, pitches: 5, outs: 1 } : unused,
      ),
    });
  }
  assert.equal(staff[choice(1, 1)].hand, "R");
  assert.equal(choice(3, 1), current);
  assert.equal(choice(1, -1), current);
  assert.equal(choice(1, 1, 7), current);
});

test("playoff trouble can end a start before 46 pitches", () => {
  function keep(postseason: boolean, R: number, runners = 0) {
    const { team } = manage(
      { name: "Test", lineup: [], starter: pitcher(1), bullpen: [pitcher(2)] },
      new Map(),
      1,
      42,
      undefined,
      { year: 2024, postseason },
    );
    return (
      team.selectPitcher!({
        ...ninth,
        inning: 2,
        runners,
        lines: [{ ...unused, BF: 8, pitches: 30, R }, unused],
      }) === 0
    );
  }
  assert.ok(keep(false, 4));
  assert.ok(!keep(false, 5));
  assert.ok(!keep(true, 4));
  assert.ok(keep(true, 3, 1));
  assert.ok(!keep(true, 3, 2));
});

test("even historical workhorses respect season ceilings and reserve pitches between innings", () => {
  function hook(
    year: number,
    postseason = false,
    outs = 1,
    pitchesPerGame = 200,
  ) {
    const { team } = manage(
      {
        name: "Test",
        lineup: [],
        starter: { ...pitcher(1), pitchesPerGame },
        bullpen: [pitcher(2)],
      },
      new Map(),
      1,
      42,
      undefined,
      { year, postseason },
    );
    for (let pitches = 60; pitches < 210; pitches++)
      if (
        team.selectPitcher!({
          ...ninth,
          outs,
          lines: [{ ...unused, BF: 25, outs: 18, pitches }, unused],
        })
      )
        return pitches;
    throw Error("starter never pulled");
  }
  assert.ok(hook(2024) <= hooks[2024].ceiling);
  assert.equal(hook(1800), hook(1895));
  assert.equal(hook(2100), hook(2026));
  assert.equal(
    hook(2024, false, 1, 85) - hook(2024, true, 1, 85),
    hooks[2024].reduction,
  );
  assert.ok(hook(1950) > hook(1995));
  assert.ok(hook(1995) > hook(2024));
  assert.ok(hook(2024, true) < hook(2024));
  assert.equal(hook(2024, false, 0), hook(2024) - 8);
});
