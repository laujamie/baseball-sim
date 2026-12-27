import test from "node:test";
import assert from "node:assert/strict";
import { createController, autofill } from "@eras/game";
import { gameData } from "@eras/data/windows";

const data = gameData();

test("the controller publishes once per action and keeps old snapshots stable", () => {
  const game = createController(data, "franchise");
  const setup = game.getSnapshot();
  assert.equal(setup, game.getSnapshot());
  let changes = 0;
  const unsubscribe = game.subscribe(() => {
    changes++;
  });
  assert.throws(() => game.advance(1));
  game.start();
  assert.throws(() => game.updateSetup(setup.game));
  assert.throws(() => game.playoffs());
  assert.throws(() => game.advance(-1));
  assert.equal(changes, 1);
  assert.equal(game.advance(14), 14);
  const first = game.getSnapshot();
  const old = structuredClone(first.run);
  assert.equal(game.advance(162), 162);
  assert.equal(changes, 3);
  assert.deepEqual(first.run, old);
  assert.equal(game.getSnapshot().phase, "Postseason");
  unsubscribe();
  game.playoffs();
  const restored = createController(data, "franchise", game.save());
  assert.deepEqual(restored.getSnapshot().run, game.getSnapshot().run);
  restored.playoffs();
  assert.equal(restored.getSnapshot().phase, "Season complete");
  restored.replay();
  assert.equal(restored.getSnapshot().game.seed, setup.game.seed + 1);
  assert.equal(restored.getSnapshot().run?.boxes.length, 0);
  assert.equal(changes, 3);
});

test("sandbox edits and progress survive independent controller restores", () => {
  const sandbox = createController(data, "sandbox");
  const setup = sandbox.getSnapshot().game;
  assert.throws(() => sandbox.start());
  sandbox.updateSetup({
    ...setup,
    draft: autofill(setup.draft!, setup.era, setup.team),
    nickname: "Seals",
  });
  sandbox.start();
  sandbox.advance(1);
  const restored = createController(data, "sandbox", sandbox.save());
  assert.deepEqual(restored.getSnapshot().run, sandbox.getSnapshot().run);
  restored.edit();
  assert.equal(restored.getSnapshot().game.nickname, "Seals");
  assert.equal(restored.getSnapshot().run, undefined);
  assert.equal(sandbox.getSnapshot().run?.boxes.length, 1);
});

test("published rosters, cards and results cannot mutate a running session", () => {
  const controller = createController(data, "franchise");
  const original = controller.getSnapshot().game;
  const picks = structuredClone(original.picks);
  controller.updateSetup({ ...original, picks });
  const initialSave = controller.save();
  picks.reverse();
  picks[0].c.name = "changed";
  assert.equal(controller.save(), initialSave);
  controller.start();
  controller.advance(1);
  const saved = controller.save();
  const { game, run } = controller.getSnapshot();
  assert.throws(() => game.picks.reverse(), TypeError);
  assert.throws(() => {
    game.picks[0].pos = "RP";
  }, TypeError);
  assert.throws(() => {
    game.era.pool[0].factors.K = 0;
  }, TypeError);
  assert.ok(Object.isFrozen(run!.boxes[0][0].hitters[0]));
  assert.ok(Object.isFrozen(run!.pitching));
  assert.equal(controller.save(), saved);
  assert.deepEqual(
    createController(data, "franchise", saved).getSnapshot().run,
    run,
  );
});

test("the controller copies editable draft rows before publishing", () => {
  const controller = createController(data, "sandbox");
  const original = controller.getSnapshot().game;
  const draft = original.draft!.map((row) => ({ ...row }));
  controller.updateSetup({ ...original, draft });
  draft[0].pos = "RP";
  const game = controller.getSnapshot().game;
  assert.equal(game.draft![0].pos, "C");
  assert.throws(() => game.draft!.reverse(), TypeError);
});

test("single-game playoffs resume mid-series and match full rounds without spoilers", () => {
  const game = createController(data, "franchise");
  game.start();
  game.advance(162);
  const regular = game.getSnapshot().run!;
  game.playoffs(true);
  const first = game.getSnapshot().run!;
  assert.equal(first.rounds.length, 0);
  assert.equal(first.playoffDay, 1);
  assert.equal(first.activeRound?.length, 2);
  for (const series of first.activeRound!) {
    assert.equal(series.results.length, 1);
    assert.equal(series.winner, "");
  }
  const resumed = createController(data, "franchise", game.save());
  assert.deepEqual(resumed.getSnapshot().run, first);
  game.playoffs();
  game.playoffs();
  for (let i = 0; i < 13 && !resumed.getSnapshot().run?.complete; i++)
    resumed.playoffs(true);
  const final = resumed.getSnapshot().run!;
  assert.ok(final.complete);
  assert.deepEqual(final, game.getSnapshot().run);
  assert.deepEqual(final.pitching, regular.pitching);
  assert.equal(final.fipConstant, regular.fipConstant);
  for (const series of final.rounds.flat()) {
    for (const g of series.results) {
      assert.equal(g.log.at(-1)?.score, g.a + "–" + g.h);
      assert.deepEqual(
        g.boxes.map((b) => b.runs),
        [g.a, g.h],
      );
      assert.ok(g.log.every((p) => p.event));
      for (const b of g.boxes) assert.ok(b.pitchers.every((p) => p.ER <= p.R));
    }
  }
});
