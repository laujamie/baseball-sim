import test from "node:test";
import assert from "node:assert/strict";
import { measures } from "../calibration/measures.ts";

test("audit uses team-games for scoring and runner opportunities for advancement", () => {
  const report = measures({
    games: 2,
    runs: 18,
    pa: 152,
    stealPlays: 3,
    caughtPlays: 1,
    runnerOuts: 2,
    gdp: 4,
    firstThird: 2,
    firstSingles: 8,
    secondHome: 3,
    secondSingles: 5,
    firstHome: 1,
    firstDoubles: 2,
  });
  assert.deepEqual(report, {
    runs: 4.5,
    pa: 38,
    stealPlays: 0.75,
    caughtPlays: 0.25,
    runnerOuts: 0.5,
    gdp: 1,
    firstThird: 25,
    secondHome: 60,
    firstHome: 50,
  });
});
