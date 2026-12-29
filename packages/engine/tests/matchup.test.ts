import test from "node:test";
import assert from "node:assert/strict";
import { averagePlayer, matchup, neutralFactors } from "@eras/engine";
import { offense } from "../src/manager/offense.ts";
import { contextualRates, platoonAdvantage } from "../src/matchup.ts";
import { era } from "./fixtures.ts";

test("doubling home-run weight changes the denominator for every outcome", () => {
  const slugger = { ...averagePlayer, factors: { ...neutralFactors, HR: 2 } };
  const rates = matchup(era, slugger, averagePlayer);
  assert.ok(Math.abs(rates.HR - 0.06 / 1.03) < 1e-12);
  assert.ok(Math.abs(rates.K - 0.18 / 1.03) < 1e-12);
});

test("situational adjustments apply once and leave the cached matchup intact", () => {
  const projected = matchup(era, averagePlayer, averagePlayer);
  const adjusted = contextualRates(projected, { ...neutralFactors, HR: 2 });
  assert.ok(Math.abs(adjusted.HR - 0.06 / 1.03) < 1e-12);
  assert.ok(Math.abs(adjusted.K - 0.18 / 1.03) < 1e-12);
  assert.ok(Math.abs(projected.HR - era.HR) < 1e-12);
});

test("bullpen scores match full projections for left, right and switch hitters", () => {
  const pitcher = {
    ...averagePlayer,
    hand: "L" as const,
    share: 0.4,
    contrast: [0.1, -0.2, 0, 0.3, -0.1, 0.2, -0.25] as const,
    pitchProfile: {
      B: 1,
      C: 1,
      S: 1,
      F: 1,
      X: 1,
      ground: 1.3,
      fly: 0.8,
      line: 1,
    },
  };
  for (const hand of ["L", "R", "B", undefined] as const) {
    const hitter = { ...pitcher, hand, share: 0.25 };
    const neutral = matchup(era, hitter, { ...pitcher, hand: undefined });
    const projected = matchup(era, hitter, pitcher);
    assert.equal(
      platoonAdvantage(era, hitter, pitcher),
      offense(neutral) - offense(projected),
    );
  }
});
