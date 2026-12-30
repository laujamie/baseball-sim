import assert from "node:assert/strict";
import test from "node:test";
import { gameData } from "@eras/data/windows";
import {
  blank,
  createController,
  draftPlayer,
  draftPool,
  reroll,
  rosterSize,
  startDraft,
  target,
  serialize,
  restore,
} from "@eras/game";

const data = gameData();

test("the draw and single reroll survive a reload, even before the first pick", () => {
  const game = startDraft(data, blank(data));
  const next = reroll(data, game);
  assert.notDeepEqual(next.draftMode!.offer, game.draftMode!.offer);
  assert.equal(next.draftMode!.rerolls, 0);
  assert.deepEqual(next.draft, game.draft);
  const resumed = createController(data, serialize(next)).getSnapshot().game;
  assert.deepEqual(resumed.draftMode, next.draftMode);
  assert.throws(() => reroll(data, resumed));
  for (const draftMode of [
    null,
    { offer: null, rerolls: 1 },
    { ...next.draftMode, rerolls: 2 },
    { offer: { team: "XYZ", source: 2020 }, rerolls: 0 },
  ]) {
    assert.throws(() =>
      restore(
        data,
        JSON.stringify({ ...JSON.parse(serialize(next)), draftMode }),
      ),
    );
  }
});

test("every draw can fill an open slot through a complete playable roster", () => {
  let game = startDraft(data, blank(data));
  for (let i = 0; i < rosterSize; i++) {
    if (i === rosterSize - 1) game = reroll(data, game);
    const offer = game.draftMode!.offer!;
    const pool = draftPool(data, game.draft, offer);
    assert.ok(pool.length);
    assert.ok(
      pool.every(
        (c) =>
          c.team === offer.team &&
          c.source === offer.source &&
          target(game.draft, c) >= 0,
      ),
    );
    const c = pool[0];
    const outside = data.windows.find((w) => w.d !== offer.source)!.pool[0];
    assert.throws(() =>
      draftPlayer(data, game, outside, target(game.draft, outside)),
    );
    const index = target(game.draft, c);
    game = draftPlayer(data, game, c, index);
    assert.equal(game.draft[index].c, c);
    assert.equal(game.draft.filter((row) => row.c).length, i + 1);
    assert.throws(() => draftPlayer(data, game, c, index));
  }
  assert.equal(game.draftMode!.offer, null);
  const controller = createController(data, serialize(game));
  controller.start();
  controller.advance(1);
  assert.equal(controller.getSnapshot().run!.boxes.length, 1);
  controller.edit();
  assert.deepEqual(controller.getSnapshot().game.draftMode, game.draftMode);
});
