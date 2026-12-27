import test from "node:test";
import assert from "node:assert/strict";
import { manage, type Staff, type History } from "@eras/engine";

function pitcher(id: number): Staff {
  return {
    id,
    name: String(id),
    factors: {},
    work: 25,
    limit: 25,
    closer: 0,
    setup: 0,
    quality: 0,
  };
}
function manager(history: History = new Map()) {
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
