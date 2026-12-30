import test from "node:test";
import assert from "node:assert/strict";
import { usesDH } from "../src/season/dh.ts";

test("DH follows the home league, including 2021 and both universal periods", () => {
  for (const homeAL of [true, false]) {
    assert.equal(usesDH(1972, homeAL), false);
    for (const year of [1973, 1976, 1997, 2019, 2021])
      assert.equal(usesDH(year, homeAL), homeAL);
    for (const year of [2020, 2022, 2026]) {
      assert.equal(usesDH(year, homeAL), true);
      assert.equal(usesDH(year, homeAL, true), true);
    }
  }
});
test("the World Series used its own DH calendar through 1985", () => {
  for (const homeAL of [true, false]) {
    for (let year = 1972; year <= 1985; year++)
      assert.equal(
        usesDH(year, homeAL, true),
        [1976, 1978, 1980, 1982, 1984].includes(year),
      );
    for (const year of [1986, 1999, 2021])
      assert.equal(usesDH(year, homeAL, true), homeAL);
  }
});
