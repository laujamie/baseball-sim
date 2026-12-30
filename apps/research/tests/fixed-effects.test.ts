import test from "node:test";
import assert from "node:assert/strict";
import {
  FixedEffects,
  groupRows,
} from "../calibration/fatigue/fixed-effects.ts";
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
  effects.replaceWithResiduals([column]);
  assert.ok(column.every((value) => Math.abs(value) < 1e-9));
});

test("a nested model matches a separate factorization", () => {
  const noise = Float64Array.from(rows, () => random());
  const nested = noise.slice();
  const separate = noise.slice();
  new FixedEffects(main, [other, flag]).replaceWithResiduals([nested], 1);
  new FixedEffects(main, [other]).replaceWithResiduals([separate]);
  assert.ok(nested.some((value) => Math.abs(value) > 0.1));
  nested.forEach((value, i) =>
    assert.ok(Math.abs(value - separate[i]) < 1e-10),
  );
});
