import test from "node:test";
import assert from "node:assert/strict";
import { history, annualRates, playerFactors } from "@eras/data/node";
import { events } from "@eras/engine";

// Arizona's best power hitter of 2017 by home runs per plate appearance.
const slugger = history
  .filter(
    (r) =>
      r.year === 2017 && r.team === "ARI" && r.role === "bat" && r.pa >= 200,
  )
  .sort((a, b) => b.HR / b.pa - a.HR / a.pa)[0];

test("history matters less as a stint gets longer and all event rates balance", () => {
  const row = slugger;
  const era = annualRates[row.year].era;
  const past = [{ ...row, HR: 0 }];
  function effect(n: number) {
    const stint = Array(n).fill(row);
    const rates = playerFactors(stint, past, annualRates, era);
    assert.ok(
      Math.abs(events.reduce((sum, e) => sum + rates[e] * era[e], 0) - 1) <
        1e-10,
    );
    return Math.abs(rates.HR - playerFactors(stint, [], annualRates, era).HR);
  }
  assert.ok(effect(1) > effect(10));
});

test("career baseline includes distant seasons and discounts them symmetrically", () => {
  const line = slugger;
  const era = annualRates[2017].era;
  const annual = Object.fromEntries(
    [2007, 2016, 2017, 2018, 2022].map((year) => [year, { era }]),
  );
  const power = (year: number) =>
    playerFactors([line], [{ ...line, year }], annual, era).HR;
  assert.equal(power(2016), power(2018));
  assert.equal(power(2017), power(2018));
  assert.ok(power(2018) > power(2022));
  assert.ok(power(2022) > power(2007));
  assert.ok(power(2007) > playerFactors([line], [], annual, era).HR);
  const expected = (line.HR + 600 * era.HR) / (line.pa + 600);
  assert.ok(
    Math.abs(playerFactors([line], [], annual, era).HR * era.HR - expected) <
      1e-12,
  );
});

test("missing strikeouts give no contact credit, but recorded zeroes do", () => {
  const era = annualRates[slugger.year].era;
  const row = { ...slugger, K: 0 };
  const factor = (trackedStrikeoutPA: number) =>
    playerFactors([{ ...row, trackedStrikeoutPA }], [], annualRates, era);
  assert.equal(factor(0).K, 1);
  assert.ok(factor(30).K < 1);
  assert.ok(factor(row.pa).K < factor(30).K);
  assert.deepEqual(factor(row.pa), playerFactors([row], [], annualRates, era));
  const partial = playerFactors(
    [{ ...row, K: 2, trackedStrikeoutPA: 30 }],
    [],
    annualRates,
    era,
  );
  assert.ok(Math.abs(partial.K - (2 / era.K + 180) / (30 + 180)) < 1e-10);
});
