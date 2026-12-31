import test from "node:test";
import assert from "node:assert/strict";
import {
  averagePlayer,
  neutralReceiving,
  neutralStealDefense,
  neutralTendencies,
  runnerRules,
  simulate,
  type Receiving,
  type Rules,
  type Team,
} from "@eras/engine";
import { withReceiving } from "../src/matchup.ts";
import { era, teams } from "./fixtures.ts";

function withCatcher(receiving: Receiving): Team {
  return {
    ...teams[1],
    lineup: [
      {
        ...averagePlayer,
        name: "Catcher",
        positions: ["C"],
        tendencies: {
          ...neutralTendencies,
          catcher: { ...neutralStealDefense, receiving },
        },
      },
      ...teams[1].lineup.slice(1),
    ],
    positions: ["C"],
  };
}

function strikeoutsAndWalks(receiving: Receiving) {
  const total = { K: 0, BB: 0, PA: 0 };
  for (let seed = 1; seed <= 600; seed++) {
    const { boxes } = simulate(
      [teams[0], withCatcher(receiving)],
      era,
      seed,
      false,
    );
    for (const p of boxes[1].pitchers) {
      total.K += p.K;
      total.BB += p.BB;
      total.PA += p.BF;
    }
  }
  return { K: total.K / total.PA, BB: total.BB / total.PA };
}

test("a catcher changes strikeouts and walks for their own pitchers", () => {
  const average = strikeoutsAndWalks(neutralReceiving);
  const strong = strikeoutsAndWalks({ ...neutralReceiving, K: 1.2, BB: 0.8 });
  assert.ok(Math.abs(strong.K / average.K - 1.17) < 0.05);
  assert.ok(Math.abs(strong.BB / average.BB - 0.79) < 0.06);
});

test("receiving scales each base-out state and reuses the table", () => {
  const situations = [era, { ...era, K: 0.5 }];
  const receiving = { ...neutralReceiving, K: 1.1, BB: 0.9 };
  const combined = withReceiving(situations, receiving)!;
  assert.equal(combined[1].K, 0.5 * 1.1);
  assert.equal(combined[1].BB, era.BB * 0.9);
  assert.equal(combined[1].HR, era.HR);
  assert.equal(withReceiving(situations, receiving), combined);
  assert.notEqual(withReceiving([era], receiving), combined);
  assert.equal(withReceiving(situations, neutralReceiving), situations);
  assert.equal(withReceiving(undefined, receiving)!.length, 24);
});

test("poor catchers let more pitches through without changing steal attempts", () => {
  const rules: Rules = runnerRules({
    "1:run": [
      [900],
      [50, 0, [-1, 1, -1], [], 0, "wp"],
      [50, 0, [-1, 1, -1], [], 0, "sb2"],
    ],
  });
  function counts(catcherPasses: number) {
    const seen: Record<string, number> = {};
    const hitter = {
      ...averagePlayer,
      tendencies: neutralTendencies,
    };
    const rolls = 20_000;
    for (let i = 0; i < rolls; i++) {
      const runner = { slot: 0, owner: 0 };
      const move = rules.transition(
        "run",
        [runner, null, null],
        0,
        { slot: 1, owner: 0 },
        () => (i + 0.5) / rolls,
        Infinity,
        undefined,
        {
          inning: 1,
          lead: 0,
          hitters: [hitter, hitter],
          catcherOdds: 1,
          catcherAttempts: 1,
          catcherPasses,
          pitcherOdds: 1,
          pitcherAttempts: 1,
          rates: era,
          era,
          walkoff: false,
        },
      );
      const tag = move?.tag ?? "none";
      seen[tag] = (seen[tag] ?? 0) + 1;
    }
    return seen;
  }
  const average = counts(1);
  const poor = counts(2);
  assert.ok(Math.abs(poor.wp / average.wp - 2) < 0.15);
  assert.ok(Math.abs(poor.sb2 / poor.none - average.sb2 / average.none) < 0.01);
});
