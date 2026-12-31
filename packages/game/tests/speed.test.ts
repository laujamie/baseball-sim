import test from "node:test";
import assert from "node:assert/strict";
import { data } from "@eras/data/test-fixture";
import {
  benchStart,
  fill,
  optimize,
  rangeRuns,
  speedRuns,
  type Pick,
} from "@eras/game";

const [now] = data.windows;
const picks = fill(now.pool, "LAD");

test("only hitters have a value on the bases", () => {
  for (const { c } of picks)
    assert.equal(speedRuns(c) === undefined, c.role !== "bat");
});

test("Optimize picks the faster of two equal hitters", () => {
  const row = picks.findIndex(({ pos }) => pos === "SS");
  const card = picks[row].c as Extract<Pick["c"], { role: "bat" }>;
  const runner = (id: number, rating: number): Pick["c"] => ({
    ...card,
    id,
    positions: ["SS"],
    tendencies: { ...card.tendencies, speed: { rating, taken: 0, chances: 0 } },
  });
  // Keep every other hitter away from shortstop.
  const rows = picks.map((pick, i) => {
    if (i === row) return { ...pick, c: runner(1, -0.8) };
    if (i === benchStart) return { ...pick, c: runner(2, 0.8) };
    if (pick.c.role !== "bat") return pick;
    const positions = pick.c.positions.filter((p) => p !== "SS");
    return { ...pick, c: { ...pick.c, positions } };
  });
  const best = optimize(rows, now, "R");
  assert.equal(best.find(({ pos }) => pos === "SS")!.c.id, 2);
});

test("Optimize puts the better fielder in the outfield and the other at DH", () => {
  const outfield = picks.findIndex(({ pos }) => pos === "OF");
  const dh = picks.findIndex(({ pos }) => pos === "DH");
  const card = picks[outfield].c as Extract<Pick["c"], { role: "bat" }>;
  const fielder = (id: number, range: number): Pick["c"] => ({
    ...card,
    id,
    positions: ["OF"],
    tendencies: { ...card.tendencies, range },
  });
  assert.equal(rangeRuns(fielder(1, 0.4)), 6);
  const rows = picks.map((pick, i) => {
    if (i === outfield) return { ...pick, c: fielder(1, -0.8) };
    return i === dh ? { ...pick, c: fielder(2, 0.8) } : pick;
  });
  const best = optimize(rows, now, "R");
  const spot = (id: number) => best.find(({ c }) => c.id === id)!.pos;
  assert.notEqual(spot(1), "OF");
  assert.equal(spot(2), "OF");
});
