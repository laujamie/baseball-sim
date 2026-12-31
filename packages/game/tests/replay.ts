import test from "node:test";
import assert from "node:assert/strict";
import { begin, fill, restore, serialize } from "@eras/game";
import { data } from "@eras/data/test-fixture";
import { extended } from "./extended.ts";

// Cover the earliest leagues, expansion, divisional play and current rules.
const representative = [1890, 1960, 1980, 2020];
export function testReplays(period: "early" | "modern") {
  const { windows } = data;
  for (const era of windows) {
    const group = era.d >= 1980 ? "modern" : "early";
    if (group !== period) continue;
    if (!extended && !representative.includes(era.d)) continue;
    test(era.d + " season and playoffs replay after reload", () => {
      const base = restore(data, null);
      const game = begin(data, {
        ...base,
        era,
        picks: fill(era.pool, base.team),
      });
      assert.ok(game.run.year >= era.d && game.run.year < era.d + 10);
      game.run.advance(game.run.length);
      for (const stage of game.run.stages) {
        assert.ok(stage.name);
        game.run.playoffs();
      }
      if (game.run.stages.length)
        assert.equal(game.run.rounds.at(-1)!.length, 1);
      const saved = serialize(game);
      const resumed = restore(
        { ...data, windows: [...windows].reverse() },
        saved,
      );
      assert.equal(resumed.era.d, era.d);
      assert.deepEqual(resumed.run?.rounds, game.run.rounds);
    });
  }
}
