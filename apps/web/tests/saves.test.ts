import { packGameData } from "../pack.ts";
import { gameSource } from "../src/gameData.ts";
import { data } from "@eras/data/test-fixture";
import { packRows, unpackRows } from "../src/cardFiles.ts";
import {
  autofill,
  cardStats,
  createController,
  empty,
  seasonYear,
  startDraft,
} from "@eras/game";
import test from "node:test";
import assert from "node:assert/strict";
import {
  saveKey,
  loadSlot,
  peekSlot,
  persistSlot,
  resetBlockedSlot,
  restoreSlot,
} from "../src/app/saves.ts";

test("The game preserves unreadable data until explicit reset", () => {
  const key = saveKey;
  const entries = new Map<string, string>();
  const storage = {
    getItem: (k: string) => entries.get(k) ?? null,
    setItem: (k: string, v: string) => entries.set(k, v),
  };
  const missing = JSON.parse(createController(data).save());
  missing.roster[0][1] = "removed";
  for (const raw of ["{", "", JSON.stringify(missing)]) {
    entries.set(key, raw);
    const slot = loadSlot(data, () => storage.getItem(key));
    assert.equal(slot.status, "blocked");
    assert.equal(slot.raw, raw);
    persistSlot(storage, slot);
    assert.equal(entries.get(key), raw);
    entries.set(key, "updated elsewhere");
    assert.throws(() => resetBlockedSlot(storage, slot));
    assert.equal(entries.get(key), "updated elsewhere");
    entries.set(key, raw);
    const reset = resetBlockedSlot(storage, slot);
    assert.equal(reset.status, "ready");
    assert.equal(entries.get(key), reset.controller.save());
  }
});
test("a storage read failure never enables autosave on a default roster", () => {
  const slot = loadSlot(data, () => {
    throw Error("access denied");
  });
  assert.equal(slot.status, "unavailable");
  persistSlot(
    {
      getItem: () => assert.fail("unexpected read"),
      setItem: () => assert.fail("unexpected write"),
    },

    slot,
  );
});

test("malformed sandbox fields enter recovery with the original bytes", () => {
  const saved = JSON.parse(createController(data).save());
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
    const slot = loadSlot(data, () => raw);
    assert.equal(slot.status, "blocked");
    assert.equal(slot.raw, raw);
  }
});

test("opening and advancing a stale season preserve the other tab's progress", () => {
  const key = saveKey;
  const initial = createController(data);
  const setup = initial.getSnapshot().game;
  initial.updateSetup({
    ...setup,
    draft: autofill(setup.draft, setup.era, setup.team),
  });
  initial.start();
  const original = JSON.stringify(JSON.parse(initial.save()), null, 2);
  const entries = new Map([[key, original]]);
  const storage = {
    getItem: (k: string) => entries.get(k) ?? null,
    setItem: (k: string, value: string) => entries.set(k, value),
  };
  const open = () => loadSlot(data, () => storage.getItem(key));
  const first = open(),
    second = open();
  persistSlot(storage, first);
  assert.equal(entries.get(key), original);
  for (const games of [1, 14]) {
    first.controller.advance(games);
    assert.equal(persistSlot(storage, first), undefined);
    assert.equal(entries.get(key), first.controller.save());
  }
  assert.equal(persistSlot(storage, second), "conflict");
  second.controller.advance(3);
  assert.equal(persistSlot(storage, second), "conflict");
  assert.equal(entries.get(key), first.controller.save());
  assert.equal(second.controller.getSnapshot().run?.boxes.length, 3);
  assert.equal(open().controller.getSnapshot().run?.boxes.length, 15);
  entries.delete(key);
  first.controller.advance(1);
  assert.equal(persistSlot(storage, first), "conflict");
  assert.equal(entries.has(key), false);
});

const files = new Map<string, Uint8Array>();
const manifest = packGameData(data, (bytes) => {
  const path = "ratings/" + files.size;
  files.set(path, bytes);
  return path;
});

test("packed data preserves all ratings and freezes decoded records once", async () => {
  const source = gameSource(manifest, async (path) => files.get(path)!);
  await source.roster();
  const decoded = source.data;
  for (const era of decoded.windows) {
    const years = new Set(era.draws);
    for (let seed = 0; years.size && seed < 1000; seed++) {
      if (years.delete(seasonYear(era, seed)))
        await source.season(
          { era, hard: false, team: "LAD", draft: empty() },
          seed,
        );
    }
    assert.equal(years.size, 0);
  }
  assert.throws(() => decoded.windows[0].pool[0].factors, /not prepared/);
  const [card] = decoded.windows[0].pool;
  await source.details(decoded.windows.map((w) => w.d));
  assert.equal(decoded.windows[0].pool[0], card);
  assert.deepEqual(decoded, data);
  const era = decoded.windows[0];
  assert.equal(era.pool, era.pool);
  assert.ok(Object.isFrozen(era.pool[0]));
  assert.ok(Object.isFrozen(era.pool[0].factors));
  assert.ok(Object.isFrozen(era.pool[0].scorebook));
  assert.ok(Object.isFrozen(era.seasons[era.draws[0]]));
});

test("fresh and empty saved rosters open without decoding any game payload", () => {
  const decoded = gameSource(manifest, async () =>
    assert.fail("Unexpected download"),
  ).data;
  const controller = createController(decoded);
  createController(decoded, controller.save());
  assert.deepEqual(
    decoded.windows.map((e) => e.d),
    data.windows.map((e) => e.d),
  );
  assert.throws(() => decoded.windows[0].pool);
});

test("hosted games load only needed files and retry failed save downloads", async () => {
  const reads: string[] = [];
  const read = async (path: string) => {
    reads.push(path);
    return files.get(path)!;
  };
  const source = gameSource(manifest, read);
  const controller = createController(source.data);
  await source.saved(controller.save());
  assert.equal(reads.length, 0);
  await source.roster();
  await source.roster();
  assert.equal(reads.length, data.windows.length);
  const setup = controller.getSnapshot().game;
  controller.updateSetup({
    ...setup,
    draft: autofill(setup.draft, setup.era, setup.team),
  });
  const { game } = controller.getSnapshot();
  // Schedule, simulation and the roster's ratings.
  await source.season({ ...game, hard: true }, 42);
  assert.equal(reads.length, data.windows.length + 3);
  await source.season({ ...game, hard: false }, 42);
  assert.equal(reads.length, data.windows.length + 4);
  controller.start(42);
  controller.advance(1);
  const raw = controller.save();
  let offline = true;
  const retry = gameSource(manifest, async (path) => {
    if (offline) throw Error("Offline");
    return read(path);
  });
  await assert.rejects(retry.saved(raw), /Offline/);
  offline = false;
  reads.length = 0;
  await retry.saved(raw);
  assert.equal(reads.length, data.windows.length + 4);
  const restored = loadSlot(retry.data, () => raw);
  assert.equal(restored.status, "ready");
  assert.deepEqual(
    restored.controller.getSnapshot().run,
    controller.getSnapshot().run,
  );
});

test("column files restore mixed records exactly", () => {
  for (const rows of [
    [],
    [{}],
    [{ a: 1 }, { b: [1, 2] }, { a: 2 }, { a: null }],
    [{ a: [] }, { a: [1] }],
    [{ a: [[1, 2], [3]] }, { a: [[4, 5], [6]] }],
    [{ a: { x: 1 } }, { a: { y: "2", x: 3 } }, { a: "text" }],
  ])
    assert.deepEqual(
      unpackRows(JSON.parse(JSON.stringify(packRows(rows)))),
      rows,
    );
});

test("rosters can be browsed, filled, drafted and restored before ratings load", async () => {
  const source = gameSource(manifest, async (path) => files.get(path)!);
  await source.roster();
  assert.equal(source.detailed().size, 0);
  const [era] = source.data.windows;
  for (const [i, card] of era.pool.entries())
    assert.deepEqual(
      cardStats(card, era, true),
      cardStats(data.windows[0].pool[i], data.windows[0], true),
    );
  assert.throws(() => cardStats(era.pool[0], era), /not prepared/);
  assert.throws(() => cardStats(era.pool[0], era, true, "L"), /not prepared/);

  const controller = createController(source.data);
  const setup = controller.getSnapshot().game;
  controller.updateSetup({
    ...setup,
    draft: autofill(setup.draft, setup.era, setup.team),
  });
  assert.throws(() => controller.start(42));
  assert.equal(controller.getSnapshot().run, undefined);
  const restored = createController(source.data, controller.save());
  assert.deepEqual(
    restored.getSnapshot().game.draft.map((r) => r.c?.id),
    controller.getSnapshot().game.draft.map((r) => r.c?.id),
  );
  assert.ok(startDraft(source.data, setup).draftMode?.offer);

  const picked = controller.getSnapshot().game.draft[0].c!;
  await source.season(controller.getSnapshot().game, 42);
  assert.equal(controller.getSnapshot().game.draft[0].c, picked);
  assert.ok(Number.isFinite(cardStats(picked, era).OPS));
  controller.start(42);
  controller.advance(1);
  assert.equal(controller.getSnapshot().run!.boxes.length, 1);
});

test("ratings share requests, retry failures and announce each era", async () => {
  const reads: string[] = [];
  let offline = false;
  const source = gameSource(manifest, async (path) => {
    if (offline) throw Error("Offline");
    reads.push(path);
    return files.get(path)!;
  });
  await source.roster();
  const [first, second] = source.data.windows.map((w) => w.d);
  let announced = 0;
  const unsubscribe = source.subscribe(() => announced++);
  offline = true;
  await assert.rejects(source.details([first]), /Offline/);
  assert.equal(source.detailed().size, 0);
  offline = false;
  reads.length = 0;
  await Promise.all([source.details([first]), source.details([first, first])]);
  assert.equal(reads.length, 1);
  assert.deepEqual([...source.detailed()], [first]);
  const before = source.detailed();
  await source.details([second]);
  assert.notEqual(source.detailed(), before);
  assert.equal(announced, 2);
  unsubscribe();
});

test("saves are described before any download and never written until restored", async () => {
  const played = createController(data);
  const setup = played.getSnapshot().game;
  played.updateSetup({
    ...setup,
    nickname: "Hawks",
    draft: autofill(setup.draft, setup.era, setup.team),
  });
  const rosterSave = played.save();
  played.start(42);
  played.advance(2);
  const raw = played.save();
  let offline = true;
  const source = gameSource(manifest, async (path) => {
    if (offline) throw Error("Offline");
    return files.get(path)!;
  });
  const slot = peekSlot(source, () => raw);
  assert.ok(slot.status === "pending");
  const { era, ...preview } = slot.preview;
  assert.equal(era.d, setup.era.d);
  assert.deepEqual(preview, {
    team: setup.team,
    nickname: "Hawks",
    drafting: false,
    year: played.getSnapshot().run!.year,
  });
  persistSlot(
    {
      getItem: () => assert.fail("unexpected read"),
      setItem: () => assert.fail("unexpected write"),
    },
    slot,
  );
  await assert.rejects(restoreSlot(source, slot), /Offline/);
  assert.equal(slot.status, "pending");
  offline = false;
  const restored = await restoreSlot(source, slot);
  assert.ok(restored.status === "ready");
  assert.equal(restored.raw, raw);
  assert.deepEqual(
    restored.controller.getSnapshot().run,
    played.getSnapshot().run,
  );
  assert.equal(await restoreSlot(source, restored), restored);

  assert.equal(source.preview(rosterSave)?.year, undefined);
  const draft = { ...JSON.parse(rosterSave), draftMode: {}, nickname: 42 };
  const drafting = source.preview(JSON.stringify(draft));
  assert.equal(drafting?.drafting, true);
  assert.equal(drafting?.nickname, "");
});

test("saves that need no files open at once, including unreadable ones", () => {
  const source = gameSource(manifest, async () =>
    assert.fail("Unexpected download"),
  );
  const fresh = createController(data).save();
  assert.equal(peekSlot(source, () => null).status, "ready");
  assert.equal(peekSlot(source, () => fresh).status, "ready");
  for (const raw of ["{", "", "null", "{}"])
    assert.equal(peekSlot(source, () => raw).status, "blocked");
  const denied = peekSlot(source, () => {
    throw Error("access denied");
  });
  assert.equal(denied.status, "unavailable");
});

test("expansion clubs preload and restore only eligible years", async () => {
  const source = gameSource(manifest, async (path) => files.get(path)!);
  await source.roster();
  const controller = createController(source.data);
  const setup = controller.getSnapshot().game;
  const era = source.data.windows.find((w) => w.d === 1960)!;
  controller.updateSetup({
    ...setup,
    era,
    team: "SDP",
    draft: autofill(setup.draft, era, "SDP"),
  });
  await source.season(controller.getSnapshot().game, 42);
  controller.start(42);
  controller.advance(1);
  const run = controller.getSnapshot().run!;
  assert.equal(run.year, 1969);
  assert.equal(run.standings.length, 24);
  const save = controller.save();
  const next = gameSource(manifest, async (path) => files.get(path)!);
  await next.saved(save);
  const resumed = createController(next.data, save);
  assert.deepEqual(resumed.getSnapshot().run!.boxes, run.boxes);
  resumed.edit();
  resumed.updateSetup({
    ...resumed.getSnapshot().game,
    era: next.data.windows.at(-1)!,
  });
  assert.equal(resumed.getSnapshot().game.team, "LAD");
});
