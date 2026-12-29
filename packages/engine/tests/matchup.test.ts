import test from "node:test";
import assert from "node:assert/strict";
import { averagePlayer, matchup, neutralFactors } from "@eras/engine";
import { contextualRates } from "../src/matchup.ts";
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
