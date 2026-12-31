import test from "node:test";
import assert from "node:assert/strict";
import { usesDH } from "../src/season/dh.ts";

test("DH follows the simulation decade and home league", () => {
  for (const homeAL of [true, false]) {
    assert.equal(usesDH(1960, homeAL), false);
    for (const decade of [1970, 1980, 1990, 2000, 2010])
      assert.equal(usesDH(decade, homeAL), homeAL);
    assert.equal(usesDH(2020, homeAL), true);
  }
});
