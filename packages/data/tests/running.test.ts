import test from "node:test";
import assert from "node:assert/strict";
import { windows } from "@eras/data/windows";
test("each decade has valid transitions and situational weights in all 24 states", () => {
  for (const era of windows) {
    const { tables, situations } = era.running!;
    assert.equal(situations.length, 24);
    for (const [state, weights] of situations.entries()) {
      assert.equal(Object.keys(weights).length, 10);
      assert.ok(
        Object.values(weights).every((v) => Number.isFinite(v) && v > 0),
      );
      for (const event of ["run", "K", "1B", "2B", "GO", "FO", "LO"]) {
        const table = tables[state + ":" + event];
        assert.ok(table.length);
        for (const row of table) {
          assert.ok(row[0] > 0);
          if (row.length === 1) {
            assert.equal(event, "run");
            continue;
          }
          const [, outs, dest, scored] = row;
          const used = [...dest, ...scored].filter((id) => id >= 0);
          assert.equal(used.length, new Set(used).size);
          assert.ok(
            used.every((id) =>
              id === 0 ? event !== "run" : Boolean(state & (1 << (id - 1))),
            ),
          );
          assert.ok(outs >= 0 && outs + Math.floor(state / 8) <= 3);
        }
      }
    }
  }
});

test("historical steal success is pooled across clubs and smoothed for small samples", () => {
  for (const era of windows) {
    const players = new Map();
    for (const c of era.pool) {
      if (c.role !== "bat") continue;
      const t = c.tendencies;
      assert.ok(
        t &&
          t.attempts !== undefined &&
          t.stolen !== undefined &&
          t.stealOdds !== undefined,
      );
      assert.ok(t.stolen >= 0 && t.attempts >= t.stolen);
      assert.ok(Number.isFinite(t.stealOdds) && t.stealOdds > 0);
      if (!t.attempts) assert.equal(t.stealOdds, 1);
      if (t.attempts === 1 && t.stolen === 1)
        assert.ok(t.stealOdds > 1 && t.stealOdds < 1.1);
      if (players.has(c.id)) assert.deepEqual(t, players.get(c.id));
      players.set(c.id, t);
    }
  }
});
