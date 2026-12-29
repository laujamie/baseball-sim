import { gameData } from "@eras/data/windows";
import { createController } from "@eras/game";
import test from "node:test";
import assert from "node:assert/strict";
import {
  lastMode,
  saveKey,
  modeKey,
  loadSlot,
  persistSlot,
  resetBlockedSlot,
} from "../src/app/saves.ts";

test("modes have separate saves and remember the last selection", () => {
  const entries = new Map<string, string>();
  const storage = { getItem: (key: string) => entries.get(key) ?? null };
  assert.equal(lastMode(storage), "sandbox");
  assert.notEqual(saveKey("sandbox"), saveKey("franchise"));
  entries.set(modeKey, "sandbox");
  assert.equal(lastMode(storage), "sandbox");
  entries.set(modeKey, "franchise");
  assert.equal(lastMode(storage), "franchise");
});

const data = gameData();

for (const mode of ["franchise", "sandbox"] as const) {
  test(mode + " preserves unreadable data until explicit reset", () => {
    const key = saveKey(mode);
    const entries = new Map<string, string>();
    const storage = {
      getItem: (k: string) => entries.get(k) ?? null,
      setItem: (k: string, v: string) => entries.set(k, v),
    };
    const missing = JSON.parse(createController(data, mode).save());
    missing.roster[0][1] = "removed";
    for (const raw of ["{", "", JSON.stringify(missing)]) {
      entries.set(key, raw);
      const slot = loadSlot(data, mode, () => storage.getItem(key));
      assert.equal(slot.status, "blocked");
      assert.equal(slot.raw, raw);
      persistSlot(storage, mode, slot);
      assert.equal(entries.get(key), raw);
      entries.set(key, "updated elsewhere");
      assert.throws(() => resetBlockedSlot(storage, mode, slot));
      assert.equal(entries.get(key), "updated elsewhere");
      entries.set(key, raw);
      const reset = resetBlockedSlot(storage, mode, slot);
      assert.equal(reset.status, "ready");
      assert.equal(entries.get(key), reset.controller.save());
    }
  });
}
test("a storage read failure never enables autosave on a default roster", () => {
  const slot = loadSlot(data, "sandbox", () => {
    throw Error("access denied");
  });
  assert.equal(slot.status, "unavailable");
  persistSlot(
    {
      getItem: () => assert.fail("unexpected read"),
      setItem: () => assert.fail("unexpected write"),
    },
    "sandbox",
    slot,
  );
});

test("malformed sandbox fields enter recovery with the original bytes", () => {
  const saved = JSON.parse(createController(data, "sandbox").save());
  for (const patch of [
    { nickname: 42 },
    { nickname: {} },
    { nickname: null },
    { decade: undefined },
    { rounds: 1 },
    { games: 2, rounds: 1 },
    { roster: [] },
    { roster: saved.roster.map((row: unknown[]) => [...row, "extra"]) },
  ]) {
    const raw = JSON.stringify({ ...saved, ...patch });
    const slot = loadSlot(data, "sandbox", () => raw);
    assert.equal(slot.status, "blocked");
    assert.equal(slot.raw, raw);
  }
});

test("returning to a cached mode and advancing a stale season preserve the other tab's progress", () => {
  const key = saveKey("franchise");
  const initial = createController(data, "franchise");
  initial.start();
  const original = JSON.stringify(JSON.parse(initial.save()), null, 2);
  const entries = new Map([[key, original]]);
  const storage = {
    getItem: (k: string) => entries.get(k) ?? null,
    setItem: (k: string, value: string) => entries.set(k, value),
  };
  const open = () => loadSlot(data, "franchise", () => storage.getItem(key));
  const first = open(),
    second = open();
  persistSlot(storage, "franchise", first);
  assert.equal(entries.get(key), original);
  for (const games of [1, 14]) {
    first.controller.advance(games);
    assert.equal(persistSlot(storage, "franchise", first), undefined);
    assert.equal(entries.get(key), first.controller.save());
  }
  assert.equal(persistSlot(storage, "franchise", second), "conflict");
  second.controller.advance(3);
  assert.equal(persistSlot(storage, "franchise", second), "conflict");
  assert.equal(entries.get(key), first.controller.save());
  assert.equal(second.controller.getSnapshot().run?.boxes.length, 3);
  assert.equal(open().controller.getSnapshot().run?.boxes.length, 15);
  entries.delete(key);
  first.controller.advance(1);
  assert.equal(persistSlot(storage, "franchise", first), "conflict");
  assert.equal(entries.has(key), false);
});
