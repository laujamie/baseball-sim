import test from "node:test";
import assert from "node:assert/strict";
import {
  history,
  annualRates,
  loadDecade,
  playerFactors,
} from "@eras/data/node";
import { events } from "@eras/engine";

test("Arizona projection uses other clubs once and keeps the recorded home runs", () => {
  const { cards, era, rate } = loadDecade(2010);
  const card = cards.find((c) => c.retro === "martj006" && c.team === "ARI")!;
  const stint = history.filter(
    (row) => row.id === card.id && row.role === "bat" && row.team === "ARI",
  );
  const other = history.filter(
    (row) => row.id === card.id && row.role === "bat" && row.team !== "ARI",
  );
  assert.equal(card.actual.HR, 29);
  assert.equal(card.pa, 257);
  assert.ok(other.some((row) => row.team === "DET" && row.year === 2017));
  const projection = rate(card, era);
  assert.deepEqual(projection, playerFactors(stint, other, annualRates, era));
  assert.ok(projection.HR > playerFactors(stint, [], annualRates, era).HR);
  assert.ok(projection.HR < loadDecade(2010, "nearby").rate(card, era).HR);
});
test("history matters less as a stint gets longer and all event rates balance", () => {
  const row = history.find(
    (r) =>
      r.year === 2017 && r.team === "ARI" && r.role === "bat" && r.HR === 29,
  )!;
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
  const line = history.find(
    (r) =>
      r.year === 2017 && r.team === "ARI" && r.HR === 29 && r.role === "bat",
  )!;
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
