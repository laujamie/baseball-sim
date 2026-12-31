import test from "node:test";
import assert from "node:assert/strict";
import {
  averagePlayer,
  type Batter,
  neutralTendencies,
  rangeEffect,
  simulate,
  type Team,
} from "@eras/engine";
import { outfieldRange, withOutfield } from "../src/outfield.ts";
import { era, teams } from "./fixtures.ts";

const fielder = (range?: number): Batter => ({
  ...averagePlayer,
  tendencies: { ...neutralTendencies, range },
});

test("only players in the outfield contribute range", () => {
  const hitters = [fielder(0.5), fielder(0.3), fielder(), fielder(0.9)];
  assert.equal(outfieldRange(hitters, [0, 1, 2], ["OF", "DH", "OF"]), 0.5);
  // A reserve took over the second slot.
  assert.equal(outfieldRange(hitters, [0, 3, 2], ["SS", "OF", "OF"]), 0.9);
  assert.equal(outfieldRange(hitters, [0, 1, 2]), 0);
});

test("range trades hits for outs in the air and leaves the rest alone", () => {
  const range = 5;
  const [adjusted] = withOutfield(era, [era], range)!;
  const hits = (r: typeof era) => r["1B"] + r["2B"] + r["3B"];
  const outs = (r: typeof era) => r.GO + r.FO + r.LO;
  const change =
    Math.log(hits(adjusted) / outs(adjusted)) - Math.log(hits(era) / outs(era));
  // Weights here equal the era twice over, so undo one of them.
  const [scale] = withOutfield(era, undefined, range)!;
  const applied = (event: keyof typeof era) => era[event] * scale[event];
  const total = (["1B", "2B", "3B"] as const).reduce(
    (s, e) => s + applied(e),
    0,
  );
  const caught = applied("GO") + applied("FO") + applied("LO");
  assert.ok(
    Math.abs(
      Math.log(total / caught) -
        Math.log(hits(era) / outs(era)) +
        rangeEffect * range,
    ) < 1e-9,
  );
  assert.ok(Math.abs(total + caught - hits(era) - outs(era)) < 1e-9);
  assert.ok(change < 0);
  for (const event of ["K", "BB", "HBP", "HR", "GO"] as const)
    assert.equal(adjusted[event], era[event]);
  const situations = [era];
  assert.equal(withOutfield(era, situations, 0), situations);
});

test("a rangy outfield allows fewer hits", () => {
  function hitsAllowed(range: number) {
    const home: Team = {
      ...teams[1],
      lineup: teams[1].lineup.map((h) => ({
        ...h,
        tendencies: { ...h.tendencies, range },
      })),
      positions: ["OF", "OF", "OF"],
    };
    let hits = 0;
    let faced = 0;
    for (let seed = 1; seed <= 600; seed++) {
      const { boxes } = simulate([teams[0], home], era, seed, false);
      for (const p of boxes[1].pitchers) {
        hits += p.H;
        faced += p.BF;
      }
    }
    return hits / faced;
  }
  assert.ok(hitsAllowed(4) < hitsAllowed(-4) - 0.03);
});
