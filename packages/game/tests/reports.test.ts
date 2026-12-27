import test from "node:test";
import assert from "node:assert/strict";
import { pitchingRates, fipOffset } from "@eras/game";

test("ERA and FIP use fractional innings, HBP and a league-specific offset", () => {
  const line = { outs: 20, ER: 2, HR: 1, BB: 2, HBP: 1, K: 6 };
  assert.deepEqual(pitchingRates(line, 3.1), { era: "2.70", fip: "4.60" });
  assert.equal(pitchingRates(line, fipOffset(line)).fip, "2.70");
  assert.deepEqual(pitchingRates({}, 3.1), { era: "—", fip: "—" });
});
