import test from "node:test";
import assert from "node:assert/strict";
import { data } from "@eras/data/test-fixture";
import { translateCard } from "../src/roster/translation.ts";
import { cardStats } from "@eras/game";
import { neutralFactors } from "@eras/engine";

test("forward translation compresses early extremes more for hitters and preserves historical stats", () => {
  const modern = data.windows.find((w) => w.d === 2020)!;
  for (const role of ["bat", "sp", "rp"] as const) {
    const card = {
      ...modern.pool.find((c) => c.role === role)!,
      source: 1900,
      factors: { ...neutralFactors, HR: 3, BB: 0.5 },
    };
    const adjusted = translateCard(card, 2020);
    assert.equal(adjusted.factors.HR, role === "bat" ? 1.8 : 2.5);
    assert.equal(adjusted.factors.BB, role === "bat" ? 0.8 : 0.625);
    assert.equal(adjusted.factors.K, 1);
    assert.equal(translateCard(card, 1900), card);
    assert.equal(translateCard(card, 1890), card);
    assert.equal(
      translateCard({ ...card, source: 1980 }, 2020).factors,
      card.factors,
    );
    assert.ok(translateCard(card, 1940).factors.HR > adjusted.factors.HR);
    const native = { ...adjusted, source: 2020 };
    assert.deepEqual(cardStats(card, modern), cardStats(native, modern));
    assert.deepEqual(
      cardStats(card, modern, true),
      cardStats(native, modern, true),
    );
    assert.equal(card.factors.HR, 3);
  }
});
