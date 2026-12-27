import test from "node:test";
import assert from "node:assert/strict";
import { boxScorePitchers } from "../src/season/pitchers.ts";
test("box scores keep runner-only pitching lines and hide unused arms", () => {
  const unused = { BF: 0, outs: 0, R: 0 };
  const used = [
    { ...unused, BF: 1 },
    { ...unused, outs: 1 },
    { ...unused, R: 1 },
  ];
  assert.deepEqual(boxScorePitchers([...used, unused], [0, 2, 1, 3]), [
    used[0],
    used[2],
    used[1],
  ]);
});
