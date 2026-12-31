import test from "node:test";
import assert from "node:assert/strict";
import { createController, autofill } from "@eras/game";
import { data } from "@eras/data/test-fixture";

function filledController() {
  const controller = createController(data);
  const setup = controller.getSnapshot().game;
  const draft = autofill(setup.draft, setup.era, setup.team);
  controller.updateSetup({ ...setup, draft });
  return controller;
}

test("the controller publishes once per action and keeps old snapshots stable", () => {
  const game = filledController();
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
  const restored = createController(data, game.save());
  assert.deepEqual(restored.getSnapshot().run, game.getSnapshot().run);
  restored.playoffs();
  restored.playoffs();
  restored.playoffs();
  assert.equal(restored.getSnapshot().phase, "Season complete");
  restored.replay();
  assert.equal(restored.getSnapshot().game.seed, setup.game.seed + 1);
  assert.equal(restored.getSnapshot().run?.boxes.length, 0);
  assert.equal(changes, 3);
});

test("sandbox edits and progress survive independent controller restores", () => {
  const sandbox = createController(data);
  const setup = sandbox.getSnapshot().game;
  assert.throws(() => sandbox.start());
  sandbox.updateSetup({
    ...setup,
    draft: autofill(setup.draft, setup.era, setup.team),
    nickname: "Seals",
  });
  sandbox.start();
  sandbox.advance(1);
  const restored = createController(data, sandbox.save());
  assert.deepEqual(restored.getSnapshot().run, sandbox.getSnapshot().run);
  restored.edit();
  assert.equal(restored.getSnapshot().game.nickname, "Seals");
  assert.equal(restored.getSnapshot().run, undefined);
  assert.equal(sandbox.getSnapshot().run?.boxes.length, 1);
});

test("published rosters, cards and results cannot mutate a running session", () => {
  const controller = filledController();
  const original = controller.getSnapshot().game;
  const picks = structuredClone(original.draft);
  controller.updateSetup({ ...original, draft: picks });
  const initialSave = controller.save();
  picks.reverse();
  picks[0].c!.name = "changed";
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
  assert.deepEqual(createController(data, saved).getSnapshot().run, run);
});

test("the controller copies editable draft rows before publishing", () => {
  const controller = createController(data);
  const original = controller.getSnapshot().game;
  const draft = original.draft.map((row) => ({ ...row }));
  controller.updateSetup({ ...original, draft });
  draft[0].pos = "RP";
  const game = controller.getSnapshot().game;
  assert.equal(game.draft[0].pos, "C");
  assert.throws(() => game.draft.reverse(), TypeError);
});

test("single-game playoffs resume mid-series and match full rounds without spoilers", () => {
  const game = filledController();
  game.start();
  game.advance(162);
  const regular = game.getSnapshot().run!;
  game.playoffs(true);
  const first = game.getSnapshot().run!;
  assert.equal(first.rounds.length, 0);
  assert.equal(first.playoffDay, 1);
  assert.equal(first.activeRound?.length, 4);
  for (const series of first.activeRound!) {
    assert.equal(series.results.length, 1);
    assert.equal(series.winner, "");
  }
  const resumed = createController(data, game.save());
  assert.deepEqual(resumed.getSnapshot().run, first);
  for (const _stage of regular.stages) game.playoffs();
  for (let i = 0; i < 22 && !resumed.getSnapshot().run?.complete; i++)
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

test("playoff player totals count only revealed games for the user's club", () => {
  const controller = filledController();
  const firstRoundByeSeed = 2;
  controller.start(firstRoundByeSeed);
  controller.advance(162);
  const regular = controller.getSnapshot().run!;
  assert.equal(regular.postseason.gamesPlayed, 0);
  assert.equal(regular.seed, 1);
  controller.playoffs();
  assert.equal(controller.getSnapshot().run!.postseason.gamesPlayed, 0);
  controller.playoffs(true);
  const opening = controller.getSnapshot().run!;
  assert.equal(opening.postseason.gamesPlayed, 1);
  const game = opening
    .activeRound!.flatMap((s) => s.results)
    .find((g) => g.away === opening.team || g.home === opening.team)!;
  const side = game.boxes.findIndex((b) => b.name === opening.team);
  const box = game.boxes[side];
  for (const [i, h] of box.hitters.entries()) {
    assert.equal(opening.postseason.batting[i].PA, h.PA);
    assert.equal(opening.postseason.batting[i].H, h.H);
  }
  for (const [i, p] of box.pitchers.entries()) {
    const line = opening.postseason.pitching[game.pitcherIds[side][i]];
    assert.equal(line.outs, p.outs);
    assert.equal(line.ER, p.ER);
  }
  controller.playoffs();
  const division = controller.getSnapshot().run!;
  assert.ok(division.postseason.gamesPlayed >= 3);
  controller.playoffs();
  controller.playoffs();
  const final = controller.getSnapshot().run!;
  const boxes = final.rounds
    .flat()
    .flatMap((s) => s.results)
    .flatMap((g) => g.boxes)
    .filter((b) => b.name === final.team);
  assert.equal(final.postseason.gamesPlayed, boxes.length);
  assert.deepEqual(final.batting, regular.batting);
  for (const [i, line] of final.postseason.batting.entries())
    assert.equal(
      line.PA,
      boxes.reduce((sum, b) => sum + b.hitters[i].PA, 0),
    );
  for (const { c } of controller
    .getSnapshot()
    .game.picks.filter((p) => p.c.role !== "bat")) {
    const lines = boxes
      .flatMap((b) => b.pitchers)
      .filter((p) => p.name === c.name);
    assert.equal(
      final.postseason.pitching[c.id]?.BF ?? 0,
      lines.reduce((sum, p) => sum + p.BF, 0),
    );
  }
});

test("a fresh season can draw new matchups and still resume exactly", () => {
  const game = filledController();
  game.start(123456);
  game.advance(3);
  const first = game.getSnapshot();
  assert.equal(first.game.seed, 123456);
  const loaded = createController(data, game.save());
  assert.deepEqual(loaded.getSnapshot().run, first.run);
  loaded.edit();
  loaded.start(654321);
  loaded.advance(3);
  assert.notDeepEqual(loaded.getSnapshot().run?.boxes, first.run?.boxes);
});

test("cooperative simulation yields between games and publishes the same results as replay", async () => {
  const game = filledController();
  game.start();
  const before = game.getSnapshot();
  let pauses = 0,
    updates = 0;
  game.subscribe(() => updates++);
  const pause = async (count: number) => {
    if (!pauses++) {
      assert.equal(game.getSnapshot(), before);
      assert.ok(count < before.run!.length);
      assert.throws(() => game.advance(1));
      assert.throws(() => game.edit());
    }
  };
  await game.simulateAsync({ games: 162 }, pause);
  assert.ok(pauses > 0);
  assert.equal(updates, 1);
  await game.simulateAsync({ singleGame: true }, pause);
  assert.equal(updates, 2);
  assert.deepEqual(
    game.getSnapshot(),
    createController(data, game.save()).getSnapshot(),
  );
  await game.simulateAsync({ singleGame: false }, pause);
  assert.deepEqual(
    game.getSnapshot(),
    createController(data, game.save()).getSnapshot(),
  );
});
