// Recorded facts. Run with pnpm test:real after importing the Retrosheet data.
import test from "node:test";
import assert from "node:assert/strict";
import {
  history,
  annualRates,
  loadDecade,
  playerFactors,
} from "@eras/data/node";
import { windows } from "@eras/data/windows";

test("Arizona projection uses other clubs once and keeps the recorded home runs", () => {
  const { cards, era, rate } = loadDecade(2010);
  const card = cards.find((c) => c.retro === "martj006" && c.team === "ARI")!;
  const stint = history.filter(
    (row) => row.id === card.id && row.role === "bat" && row.team === "ARI",
  );
  const other = history.filter(
    (row) => row.id === card.id && row.role === "bat" && row.team !== "ARI",
  );
  assert.equal(card.totals[1], 29);
  assert.equal(card.pa, 257);
  assert.ok(other.some((row) => row.team === "DET" && row.year === 2017));
  const projection = rate(card, era);
  assert.deepEqual(projection, playerFactors(stint, other, annualRates, era));
  assert.ok(projection.HR > playerFactors(stint, [], annualRates, era).HR);
  assert.ok(projection.HR * era.HR < 29 / 257);
});
test("catcher ratings use fielding records from the player's source decade", () => {
  const pool = windows.find((w) => w.d === 2000)!.pool;
  const defense = (name: string) =>
    pool.filter((c) => c.role === "bat").find((c) => c.name === name)!
      .tendencies.catcher!;
  const molina = defense("Yadier Molina");
  assert.equal(molina.caught, 129);
  assert.equal(molina.attempts, 278);
  assert.ok(molina.caughtOdds > 1);
  assert.ok(defense("Mike Piazza").caughtOdds < 1);
});
