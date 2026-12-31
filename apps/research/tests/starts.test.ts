import { blendSlots } from "../baselines/workload-slots.ts";
import type { AnnualLine } from "@eras/data/node";
import test from "node:test";
import assert from "node:assert/strict";
import { workloads } from "../calibration/starts.ts";
import hooks from "../../../packages/engine/src/manager/hooks.json" with { type: "json" };
import {
  firstYear,
  lastYear,
  yearsBetween,
  readCsv,
  selectColumns,
  outingPitches,
} from "@eras/data/import";

test("postseason starts use the same pitcher's regular average and require ten starts", () => {
  const regular = (id: string, pitches: number) => ({
    id,
    pitches,
    postseason: false,
  });
  const result = workloads([
    { id: "a", pitches: 85, postseason: true },
    ...Array.from({ length: 9 }, () => regular("a", 100)),
    regular("a", 80),
    ...Array.from({ length: 9 }, () => regular("b", 75)),
    { id: "b", pitches: 50, postseason: true },
    { id: "a", pitches: 100, postseason: true },
  ]);
  assert.deepEqual(result.matched, [98, 98]);
  assert.deepEqual(result.drops, [13, -2]);
  assert.equal(result.regular.length, 19);
});

test("hook calibration covers every imported season", () => {
  assert.deepEqual(
    Object.keys(hooks).map(Number),
    yearsBetween(firstYear, lastYear),
  );
  for (const { ceiling, reduction, allowance } of Object.values(hooks)) {
    assert.ok(Number.isInteger(ceiling) && ceiling > 0);
    assert.ok(
      Number.isInteger(reduction) && reduction >= 0 && reduction < ceiling,
    );
    assert.ok(Number.isInteger(allowance) && allowance >= 0);
  }
});

test("runner events only finish a pitch sequence on the third out", () => {
  const columns = selectColumns("pitches pa outs_post");
  const rows = readCsv(
    Buffer.from("pitches,pa,outs_post\nCB,0,0\nCB.F.B*BFS,1,1\n>B,0,3\n"),
    columns,
  );
  assert.deepEqual(
    Array.from(rows, (row) => outingPitches(row, columns)),
    [0, 7, 1],
  );
});

test("a pitcher split between rotation spots contributes pitches in proportion to starts", () => {
  const pitcher = (name: string, games: number, pitches: number) =>
    ({
      name,
      games,
      pitches,
      role: "sp",
      pa: games * 20,
      saves: 0,
      holds: 0,
      K: 0,
      BB: 0,
      HBP: 0,
      HR: 0,
      hits: 0,
      doubles: 0,
      triples: 0,
    }) as AnnualLine;
  const slots = blendSlots(
    [pitcher("A", 3, 300), pitcher("B", 1, 60)],
    2,
    new Set(),
  );
  assert.deepEqual(
    slots.map((s) => s.pitches / s.g),
    [100, 80],
  );
});
