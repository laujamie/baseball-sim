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
      flyGroundBalance: -0.06,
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

test("style splits change only the intended weights once and leave unknown matchups neutral", () => {
  const mix = { B: 1, C: 1, S: 1, F: 1, X: 1, ground: 1, fly: 1, line: 1 };
  const hitter = {
    ...averagePlayer,
    pitchProfile: {
      ...mix,
      KByStyle: { whiff: 0.04 },
      BBByStyle: { whiff: -0.03 },
    },
  };
  const arm = {
    ...averagePlayer,
    pitchProfile: { ...mix, style: "whiff" as const },
  };
  const rates = matchup(era, hitter, arm);
  const baseline = matchup(era, hitter, averagePlayer);
  const relative = (event: keyof typeof era) =>
    rates[event] / rates.GO / (baseline[event] / baseline.GO);
  assert.ok(Math.abs(relative("K") - Math.exp(0.04)) < 1e-12);
  assert.ok(Math.abs(relative("BB") - Math.exp(-0.03)) < 1e-12);
  assert.ok(Math.abs(relative("HR") - 1) < 1e-12);
  assert.ok(
    Math.abs(Object.values(rates).reduce((a, b) => a + b, 0) - 1) < 1e-12,
  );
  assert.deepEqual(
    matchup(era, hitter, { ...arm, pitchProfile: { ...mix, style: "ground" } }),
    baseline,
  );
  assert.deepEqual(matchup(era, averagePlayer, arm), baseline);
});

function tendency(flyGroundBalance: number) {
  return {
    ...averagePlayer,
    pitchProfile: {
      B: 1,
      C: 1,
      S: 1,
      F: 1,
      X: 1,
      ground: 1,
      fly: 1,
      line: 1,
      flyGroundBalance,
    },
  };
}

test("fly-ground balance changes conditional odds once without changing plate discipline", () => {
  const hitter = tendency(0.05);
  const baseline = matchup(era, hitter, averagePlayer);
  assert.deepEqual(matchup(era, hitter, tendency(0)), baseline);
  for (const balance of [-0.07, 0.07]) {
    const rates = matchup(era, hitter, tendency(balance));
    const hits = (r: typeof era) => r["1B"] + r["2B"] + r["3B"];
    const outs = (r: typeof era) => r.GO + r.FO + r.LO;
    const homerOdds = (r: typeof era) => r.HR / (hits(r) + outs(r));
    const hitOdds = (r: typeof era) => hits(r) / outs(r);
    const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-12);
    close(
      homerOdds(rates) / homerOdds(baseline),
      Math.exp(-8.58 * balance * 0.05),
    );
    close(hitOdds(rates) / hitOdds(baseline), Math.exp(-4.02 * balance * 0.05));
    close(rates["2B"] / rates["1B"], baseline["2B"] / baseline["1B"]);
    close(rates["3B"] / rates["1B"], baseline["3B"] / baseline["1B"]);
    close(
      Object.values(rates).reduce((a, b) => a + b, 0),
      1,
    );
    for (const event of ["BB", "K", "HBP"] as const)
      assert.equal(rates[event], baseline[event]);
    assert.deepEqual(matchup(era, tendency(-0.05), tendency(-balance)), rates);
  }
});

test("contact adjustments preserve impossible outcomes on custom rosters", () => {
  const allHomers = { ...era, GO: 0, LO: 0, FO: 0, "1B": 0, "2B": 0, "3B": 0 };
  assert.deepEqual(
    matchup(allHomers, tendency(0.1), tendency(-0.1)),
    matchup(allHomers, averagePlayer, averagePlayer),
  );
  const rates = matchup(
    { ...era, HR: 0, "1B": 0 },
    tendency(-0.1),
    tendency(0.1),
  );
  assert.equal(rates.HR, 0);
  assert.equal(rates["1B"], 0);
});
