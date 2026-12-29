import test from "node:test";
import assert from "node:assert/strict";
import {
  formatStat,
  inningsPitched,
  columns,
  direction,
} from "../src/lib/playerStats.ts";
test("innings show complete innings and remaining outs", () => {
  assert.deepEqual([0, 1, 2, 3, 17, 27].map(inningsPitched), [
    "0.0",
    "0.1",
    "0.2",
    "1.0",
    "5.2",
    "9.0",
  ]);
  assert.equal(formatStat("IP", 17 / 3), "5.2");
});
test("baseball rates display and rank by role", () => {
  assert.equal(formatStat("AVG", 0.302), ".302");
  assert.equal(formatStat("OPS", 1.107), "1.107");
  assert.equal(formatStat("AVG", NaN), "—");
  assert.equal(direction("OPS"), -1);
  assert.equal(direction("FIP"), 1);
  assert.ok(columns(false, true).includes("ERA"));
  assert.ok(!columns(false, false).includes("ERA"));
});
