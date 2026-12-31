import test from "node:test";
import assert from "node:assert/strict";
import { begin, fill, restore, serialize } from "@eras/game";
import { gameData } from "@eras/data/windows";

// Modern leagues have more teams, so split by simulation cost.
export function testReplays(period: "early" | "modern") {
  const data = gameData();
  const { windows } = data;
  for (const era of windows) {
    const group = era.d >= 1980 ? "modern" : "early";
    if (group !== period) continue;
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
