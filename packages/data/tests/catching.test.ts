import test from "node:test";
import assert from "node:assert/strict";
import { type Battery, catcherEffects } from "@eras/data/import";
import {
  expectedCatching,
  relativeCaughtOdds,
} from "../src/ratings/catching.ts";

const battery = (
  year: number,
  pitcher: number,
  catcher: number,
  pa: number,
  K: number,
): Battery => ({
  year,
  pitcher,
  catcher,
  pa,
  K,
  BB: 0,
  reached: pa,
  passes: 0,
  caught: 0,
  attempts: 0,
});

/** How much better catcher 2 did than catcher 1. */
const gap = (batteries: Battery[], season?: number) => {
  const effects = catcherEffects(batteries, "K", {
    spread: { career: 0.3, season: season ?? 0.2, catcher: 0.05 },
  });
  return effects.get(2)! - effects.get(1)!;
};

test("catchers are compared through the pitchers they share", () => {
  // Catcher 1 mostly works with the strikeout pitcher but adds nothing to
  // either one. Catcher 2 gets five more strikeouts per hundred from both.
  const shared = [
    battery(2010, 10, 1, 90_000, 27_000),
    battery(2010, 10, 2, 10_000, 3500),
    battery(2010, 20, 1, 10_000, 1000),
    battery(2010, 20, 2, 90_000, 13_500),
  ];
  const mean = 45_000 / 200_000;
  const effects = catcherEffects(shared, "K", {
    spread: { career: 1, season: 1, catcher: 1 },
  });
  const difference = effects.get(2)! - effects.get(1)!;
  assert.ok(Math.abs(difference * mean - 0.05) < 0.002);
});

test("pitchers who change catchers between seasons help compare them", () => {
  // Pitcher 10 improves by switching to catcher 2. The other pitcher keeps
  // the league average steady without working with either.
  const switched = [
    battery(2010, 10, 1, 800, 160),
    battery(2011, 10, 2, 800, 200),
    battery(2010, 20, 3, 800, 200),
    battery(2011, 20, 3, 800, 160),
  ];
  const sameSeason = switched.map((b) => ({ ...b, year: 2010 }));
  assert.ok(gap(switched) > 0.001);
  assert.ok(gap(sameSeason) > gap(switched));
  // The more a pitcher can change between seasons, the less a switch says.
  assert.ok(gap(switched, 1) < gap(switched) / 2);
});

test("a pitcher with only one catcher says little about that catcher", () => {
  const effects = catcherEffects(
    [battery(2010, 10, 1, 500, 200), battery(2010, 20, 2, 500, 50)],
    "K",
    { expected: () => -0.02 },
  );
  // Their strikeouts are 60% above and below average.
  assert.ok(effects.get(1)! > -0.02 && effects.get(1)! < -0.005);
  assert.ok(effects.get(2)! < -0.02 && effects.get(2)! > -0.035);
});

test("untested catchers are expected to struggle more than regulars", () => {
  const regular = expectedCatching({ catcher: 900, all: 920 });
  const backup = expectedCatching({ catcher: 30, all: 30 });
  const convert = expectedCatching({ catcher: 3, all: 600 });
  assert.ok(Math.abs(regular.passes) < 0.02 && Math.abs(regular.K) < 0.001);
  assert.ok(backup.passes > regular.passes && convert.passes > backup.passes);
  assert.ok(convert.K < backup.K && convert.BB > backup.BB);
  assert.ok(convert.caught < backup.caught && backup.caught < regular.caught);
});

test("throwing ratings start from the expected rate and follow the record", () => {
  const none = { caught: 0, attempts: 0 };
  assert.ok(Math.abs(relativeCaughtOdds(none, 0.3, 0) - 1) < 1e-9);
  assert.ok(
    Math.abs(relativeCaughtOdds(none, 0.3, -0.5) - Math.exp(-0.5)) < 1e-9,
  );
  const strong = { caught: 200, attempts: 400 };
  assert.ok(relativeCaughtOdds(strong, 0.3, -0.5) > 1.8);
});
