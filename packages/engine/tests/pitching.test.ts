import test from "node:test";
import assert from "node:assert/strict";
import {
  neutralFactors,
  neutralPlatoon,
  neutralStealDefense,
  managerChoices,
  managers,
  manage,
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
    work: 25,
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
const unused = { BF: 0, outs: 0, R: 0, BB: 0, H: 0 };
const ninth = { inning: 9, lead: 1, outs: 1, runners: 0, current: 0 };

test("a starter facing trouble can be pulled once twelve hitters have batted", () => {
  const { team } = manager();
  const choose = (BF: number) =>
    team.selectPitcher!({
      ...ninth,
      runners: 2,
      lines: [{ ...unused, BF }, unused, unused],
    });
  assert.equal(choose(11), 0);
  assert.notEqual(choose(12), 0);
});

test("heavy usage yesterday can override the closer preference in a save situation", () => {
  function chosen(history: History) {
    const { team, staff } = manager(history);
    const index = team.selectPitcher!({
      ...ninth,
      lines: [{ ...unused, BF: 35 }, unused, unused],
    });
    return staff[index].id;
  }
  assert.equal(chosen(new Map()), 2);
  assert.equal(chosen(new Map([[2, { day: 9, bf: 7, streak: 1 }]])), 3);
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
        { ...unused, BF: 2, outs: 1, R: 4 },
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
      lines: [{ ...unused, BF: 40 }, unused, unused],
    });
    return staff[index].hand;
  }
  assert.equal(choice("R"), "R");
  assert.equal(choice("L"), "L");
});

test("the selected manager shifts the starter workload target", () => {
  function hook(profile?: Manager) {
    const { team } = manager(new Map(), profile);
    return Array.from({ length: 40 }, (_, BF) => BF).find(
      (BF) =>
        team.selectPitcher!({
          ...ninth,
          lines: [{ ...unused, BF }, unused, unused],
        }) !== 0,
    )!;
  }
  assert.equal(hook("balanced"), hook());
  assert.ok(hook("cashk001") < hook());
});

test("manager choices pool full careers and exclude short stints", () => {
  assert.equal(managerChoices.length, 145);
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
