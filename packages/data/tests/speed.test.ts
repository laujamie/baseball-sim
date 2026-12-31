import test from "node:test";
import assert from "node:assert/strict";
import { readSource } from "@eras/data/import";
import { expectedSpeed, speedRating } from "@eras/data/speed";
import { rateOutfields } from "../src/build/range.ts";
import { restoreSpeed } from "../src/build/speed.ts";
import { playerFactors } from "../src/ratings/regression.ts";
import { playerId } from "../src/import/players.ts";
import {
  compareAdvances,
  poolAdvances,
  rateSpeed,
  speedSigns,
} from "../src/import/speed.ts";

const lines = (
  kind: "firstToThird" | "avoidDoublePlay",
  chances: number,
  taken: number,
) => new Map([[`${kind}/1/8`, { kind, chances, taken }]]);

test("advances are compared with the league in the same situation", () => {
  const season = new Map([
    ["fastr001", lines("firstToThird", 40, 30)],
    ["slowr001", lines("firstToThird", 60, 10)],
  ]);
  const records = poolAdvances(compareAdvances(season));
  const fast = records.get(playerId("fastr001"))!;
  const slow = records.get(playerId("slowr001"))!;
  // The league took 40 of 100.
  assert.ok(Math.abs(fast.surplus - 14) < 1e-9);
  assert.ok(Math.abs(slow.surplus + 14) < 1e-9);
  assert.ok(Math.abs(fast.variance - 40 * 0.4 * 0.6) < 1e-9);
});

test("rare situations and double plays do not count toward speed", () => {
  const rare = new Map([
    ["fastr001", lines("firstToThird", 10, 9)],
    ["slowr001", lines("firstToThird", 10, 1)],
  ]);
  assert.equal(compareAdvances(rare).length, 0);
  const grounders = new Map([
    ["fastr001", lines("avoidDoublePlay", 40, 30)],
    ["slowr001", lines("avoidDoublePlay", 60, 10)],
  ]);
  const comparisons = compareAdvances(grounders);
  assert.equal(comparisons.length, 2);
  assert.equal(poolAdvances(comparisons).size, 0);
});

test("a rating moves from steals and triples toward the player's own record", () => {
  const none = { surplus: 0, variance: 0 };
  assert.equal(speedRating(0.3, none), 0.3);
  // This record agrees exactly with the expected rating.
  assert.ok(
    Math.abs(speedRating(0.3, { surplus: 6, variance: 20 }) - 0.3) < 1e-9,
  );
  const slow = { surplus: -10, variance: 20 };
  assert.ok(speedRating(0.3, slow) < 0);
  assert.ok(
    speedRating(0.3, { surplus: -100, variance: 200 }) < speedRating(0.3, slow),
  );
});

test("steals and triples both suggest speed", () => {
  const average = { steal: 1, triples: 10, expectedTriples: 10 };
  assert.equal(expectedSpeed(average), 0);
  assert.ok(expectedSpeed({ ...average, steal: 3 }) > 0.3);
  assert.ok(expectedSpeed({ ...average, triples: 25 }) > 0.1);
  assert.ok(expectedSpeed({ ...average, steal: 0.2 }) < -0.3);
});

test("the average runner on base rates zero in every decade", () => {
  for (const decade of [1890, 1970, 2020]) {
    const input = readSource(`${decade}s`);
    const signs = speedSigns(input);
    let total = 0;
    let weight = 0;
    for (const row of input.history) {
      if (row.role !== "bat") continue;
      const timesOnBase = row.hits - row.HR + row.BB + row.HBP;
      total += signs.get(row.id)! * timesOnBase;
      weight += timesOnBase;
    }
    assert.ok(Math.abs(total / weight) < 1e-9);
    // With no play-by-play, everyone keeps the rating these signs suggest.
    const ratings = rateSpeed(input, []);
    for (const [player, sign] of signs) {
      assert.ok(Math.abs(ratings[player].rating - sign) < 0.001);
      assert.equal(ratings[player].chances, 0);
    }
  }
});

test("outfielders are rated against each other, and pitchers for the outfield behind them", () => {
  // Copy the source, which other tests share.
  const input = structuredClone(readSource("2010s"));
  restoreSpeed(input, 2010);
  rateOutfields(input, 2010);
  const outfielders = new Set(
    Object.entries(input.positions)
      .filter(([, positions]) => positions.includes("OF"))
      .map(([key]) => Number(key.split("/")[2])),
  );
  let rated = 0;
  let credited = 0;
  for (const row of input.history) {
    if (row.role === "bat") {
      assert.equal(row.tendencies.range !== undefined, outfielders.has(row.id));
      if (row.tendencies.range !== undefined) rated++;
    } else {
      assert.ok(Math.abs(row.hitsPrevented!) < 0.02);
      credited += Number(row.hitsPrevented! > 0);
    }
  }
  assert.ok(rated > 0 && credited > 0);
});

test("a good outfield hides hits a pitcher would otherwise allow", () => {
  const input = readSource("2010s");
  const line = input.history.find((row) => row.role === "sp" && row.pa > 200)!;
  const { era } = input.annual[line.year];
  const factors = (hitsPrevented: number) =>
    playerFactors([{ ...line, hitsPrevented }], [], input.annual, era);
  assert.deepEqual(factors(0), playerFactors([line], [], input.annual, era));
  assert.ok(factors(0.01)["1B"] > factors(0)["1B"]);
  assert.ok(factors(0.01).GO < factors(0).GO);
  assert.equal(factors(0.01).K, factors(0).K);
});
