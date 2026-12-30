import assert from "node:assert/strict";
import test from "node:test";
import { gameData } from "@eras/data/windows";
import {
  blank,
  createController,
  draftPlayer,
  draftManager,
  draftPool,
  reroll,
  rerollManagers,
  rosterSize,
  startDraft,
  resumeDraft,
  target,
  serialize,
  restore,
} from "@eras/game";

const data = gameData();

test("a manager redraw replaces all three options and leaves two player rerolls", () => {
  const initial = startDraft(data, blank(data));
  assert.equal(initial.draftMode!.rerolls, 3);
  const original = initial.draftMode!.candidates!;
  const next = rerollManagers(initial);
  const fresh = next.draftMode!.candidates!;
  assert.equal(new Set(fresh).size, 3);
  assert.ok(fresh.every((id) => !original.includes(id)));
  assert.deepEqual(next.draftMode!.offer, initial.draftMode!.offer);
  assert.throws(() => draftManager(next, original[0]));
  const resumed = createController(data, serialize(next)).getSnapshot().game;
  assert.deepEqual(resumed.draftMode, next.draftMode);
  assert.equal(resumed.draftMode!.rerolls, 2);
  assert.throws(() => rerollManagers(resumed));
  const picked = draftManager(resumed, fresh[0]);
  const spent = reroll(data, reroll(data, picked));
  assert.equal(spent.draftMode!.rerolls, 0);
  assert.throws(() => reroll(data, spent));
});

test("skipping the manager redraw leaves all three rerolls for players", () => {
  const initial = startDraft(data, blank(data));
  const controller = createController(data, serialize(initial));
  const resumedDraft = controller.getSnapshot().game;
  const candidates = resumedDraft.draftMode!.candidates!;
  assert.equal(candidates.length, 3);
  assert.equal(new Set(candidates).size, 3);
  assert.deepEqual(candidates, initial.draftMode!.candidates);
  assert.throws(() => reroll(data, resumedDraft));
  const c = draftPool(
    data,
    resumedDraft.draft,
    resumedDraft.draftMode!.offer!,
  )[0];
  assert.throws(() =>
    draftPlayer(data, resumedDraft, c, target(resumedDraft.draft, c)),
  );
  assert.throws(() => draftManager(resumedDraft, "balanced"));
  const game = draftManager(resumedDraft, candidates[1]);
  assert.throws(() => draftManager(game, candidates[0]));
  assert.throws(() => rerollManagers(game));
  const first = reroll(data, game);
  assert.notDeepEqual(first.draftMode!.offer, game.draftMode!.offer);
  assert.equal(first.draftMode!.rerolls, 2);
  const next = reroll(data, reroll(data, first));

  assert.equal(next.draftMode!.rerolls, 0);
  assert.deepEqual(next.draft, game.draft);
  assert.equal(next.manager, candidates[1]);
  assert.deepEqual(next.draftMode!.candidates, candidates);
  const legacy = JSON.parse(serialize(next));
  delete legacy.draftMode.candidates;
  delete legacy.manager;
  const migrated = resumeDraft(
    createController(data, JSON.stringify(legacy)).getSnapshot().game,
  );
  assert.deepEqual(migrated.draftMode!.offer, next.draftMode!.offer);
  assert.equal(migrated.draftMode!.rerolls, 0);
  assert.equal(migrated.draftMode!.candidates!.length, 3);
  const resumed = createController(data, serialize(next)).getSnapshot().game;
  assert.deepEqual(resumed.draftMode, next.draftMode);
  assert.throws(() => reroll(data, resumed));
  for (const draftMode of [
    null,
    { offer: null, rerolls: 1 },
    { ...next.draftMode, rerolls: 4 },
    { ...next.draftMode, rerolls: 3, managerRerolled: true },
    { ...next.draftMode, managerRerolled: "yes" },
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
  const opening = startDraft(data, blank(data));
  const candidates = opening.draftMode!.candidates!;
  let game = draftManager(opening, candidates[1]);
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
  assert.equal(controller.getSnapshot().game.manager, candidates[1]);
  const pending = JSON.parse(controller.save());
  delete pending.manager;
  const oldDraft = createController(data, JSON.stringify(pending));
  assert.throws(() => oldDraft.start(), /Draft a manager/);
  assert.equal(
    draftManager(oldDraft.getSnapshot().game, candidates[0]).manager,
    candidates[0],
  );
  const saved = JSON.parse(controller.save());
  assert.equal(restore(data, controller.save()).manager, candidates[1]);
  saved.draftMode.candidates = [candidates[0], candidates[0], candidates[1]];
  assert.throws(() => restore(data, JSON.stringify(saved)));
  delete saved.draftMode.candidates;
  assert.equal(restore(data, JSON.stringify(saved)).manager, candidates[1]);
  controller.start();
  controller.advance(1);
  assert.equal(controller.getSnapshot().run!.boxes.length, 1);
  controller.edit();
  assert.deepEqual(controller.getSnapshot().game.draftMode, game.draftMode);
});
