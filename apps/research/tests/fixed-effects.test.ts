import test from "node:test";
import assert from "node:assert/strict";
import {
  FixedEffects,
  groupRows,
} from "../calibration/fatigue/fixed-effects.ts";
import { fitLogistic } from "../calibration/batted/logistic.ts";
import { seeded } from "@eras/engine";

const random = seeded(7);
const rows = Array.from({ length: 600 }, () => ({
  main: Math.floor(random() * 40),
  other: Math.floor(random() * 12),
  flag: Number(random() < 0.5),
}));
const main = groupRows(rows.map((row) => row.main));
const other = groupRows(rows.map((row) => row.other));
const flag = groupRows(rows.map((row) => row.flag));

test("effects shared by a group are removed completely", () => {
  const effects = new FixedEffects(main, [other, flag]);
  const column = Float64Array.from(
    rows,
    (row) => 3 * Math.sin(row.main) + row.other ** 2 - 5 * row.flag,
  );
  effects.residualize([column]);
  assert.ok(column.every((value) => Math.abs(value) < 1e-9));
});

test("a nested model matches a separate factorization", () => {
  const noise = Float64Array.from(rows, () => random());
  const nested = noise.slice();
  const separate = noise.slice();
  new FixedEffects(main, [other, flag]).residualize([nested], 1);
  new FixedEffects(main, [other]).residualize([separate]);
  assert.ok(nested.some((value) => Math.abs(value) > 0.1));
  nested.forEach((value, i) =>
    assert.ok(Math.abs(value - separate[i]) < 1e-10),
  );
});

test("logistic regression recovers group rates", () => {
  const outcomes = Float64Array.from(rows, (row) =>
    Number(random() < (row.flag ? 0.7 : 0.2)),
  );
  const rate = (group: number) => {
    const inGroup = outcomes.filter((_, i) => rows[i].flag === group);
    return inGroup.reduce((a, b) => a + b, 0) / inGroup.length;
  };
  const [intercept, slope] = fitLogistic({
    columns: [
      Float64Array.from(rows, () => 1),
      Float64Array.from(rows, (row) => row.flag),
    ],
    outcomes,
  });
  const logit = (p: number) => Math.log(p / (1 - p));
  assert.ok(Math.abs(intercept - logit(rate(0))) < 1e-9);
  assert.ok(Math.abs(intercept + slope - logit(rate(1))) < 1e-9);
});
