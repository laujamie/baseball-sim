import { readFileSync } from "node:fs";
import {
  IncompatibleSave,
  cardKey,
  period,
  autofill,
  empty,
  target,
  fill,
  begin,
  restore,
  serialize,
  blank,
} from "@eras/game";
import test from "node:test";
import assert from "node:assert/strict";

import { gameData } from "@eras/data/windows";
import { playerSearchText } from "@eras/data";

const data = gameData();
const { windows, codes } = data;

test("the three Retrosheet windows contain distinct cards and every team-season", () => {
  assert.deepEqual(
    windows.map((w) => period(w.d)),
    ["2020–26", "2010–19", "2000–09"],
  );
  const pool = windows.flatMap((w) => w.pool);
  assert.equal(new Set(pool.map(cardKey)).size, pool.length);
  for (const w of windows) {
    const years = Array.from(
      { length: w.d === 2020 ? 7 : 10 },
      (_, i) => w.d + i,
    );
    assert.deepEqual([...new Set(w.draws)], years);
    for (const c of w.pool) {
      assert.equal(c.source, w.d);
      assert.ok(c.years.every((y) => years.includes(y)));
      assert.ok(
        [...Object.values(c.factors), ...c.totals].every(
          (v) => Number.isFinite(v) && v >= 0,
        ),
      );
    }
    for (const y of years)
      for (const team of codes) {
        const club = w.years[y][team];
        assert.deepEqual(
          [club.lineup.length, club.rotation.length, club.bullpen.length],
          [9, 5, 8],
        );
      }
  }
});

test("historical franchise searches and cross-era sandbox saves", () => {
  const old = windows[2];
  const expo = old.pool.find(
    (c) => c.name === "Vladimir Guerrero" && c.team === "WSN",
  )!;
  assert.match(playerSearchText(expo), /montreal expos/);
  const marlin = old.pool.find(
    (c) => c.name === "Miguel Cabrera" && c.team === "MIA",
  )!;
  assert.match(playerSearchText(marlin), /florida marlins/);
  const draft = empty();
  for (const c of [
    expo,
    marlin,
    windows[1].pool.find(
      (c) => c.name === "Clayton Kershaw" && c.role === "sp",
    )!,
  ]) {
    const i = target(draft, c);
    assert.ok(i >= 0);
    draft[i].c = c;
  }
  assert.equal(
    target(
      draft,
      windows[1].pool.find((c) => c.id === marlin.id)!,
    ),
    -1,
  );
  const g = blank(data);
  g.draft = autofill(draft, g.era, g.team);
  const saved = restore(data, serialize(data, g));
  assert.deepEqual(
    new Set(saved.draft!.map((r) => r.c!.source)),
    new Set([2000, 2010, 2020]),
  );
  const started = begin(data, saved);
  started.run.advance(14);
  assert.deepEqual(
    restore(data, serialize(data, started)).run!.boxes,
    started.run.boxes,
  );
});

for (const era of windows)
  test(era.d + " season and playoffs replay after reload", () => {
    const base = restore(data, null);
    const game = begin(data, {
      ...base,
      era,
      picks: fill(era.pool, base.team),
    });
    assert.ok(game.run.year >= era.d && game.run.year < era.d + 10);
    game.run.advance(162);
    game.run.playoffs();
    game.run.playoffs();
    const saved = serialize(data, game);
    const resumed = restore(
      { ...data, windows: [...windows].reverse() },
      saved,
    );
    assert.equal(resumed.era.d, era.d);
    assert.deepEqual(resumed.run?.rounds, game.run.rounds);
    const old = JSON.parse(saved);
    delete old.decade;
    assert.equal(restore(data, JSON.stringify(old)).era.d, era.d);
  });

test("unversioned active saves keep 2025 transitions through subsequent reloads", () => {
  const base = restore(data, null);
  const original = begin(data, base, 42, false);
  original.run.advance(30);
  const saved = JSON.parse(serialize(data, original));
  delete saved.useEraRules;
  const resumed = restore(data, JSON.stringify(saved));
  assert.deepEqual(resumed.run!.boxes, original.run.boxes);
  assert.deepEqual(
    restore(data, serialize(data, resumed)).run!.boxes,
    original.run.boxes,
  );
  const fresh = begin(data, resumed);
  fresh.run.advance(30);
  assert.notDeepEqual(fresh.run.boxes, original.run.boxes);
});

test("the pre-versioning offline save reproduces its original season and bracket", () => {
  const raw = readFileSync(
    new URL("./fixtures/franchise-v2.json", import.meta.url),
    "utf8",
  );
  const restored = restore(data, raw);
  const run = restored.run!;
  assert.equal(run.year, 2024);
  const { w, l, rs, ra } = run.standings().find((team) => team.name === "LAD")!;
  assert.deepEqual([w, l, rs, ra], [108, 54, 903, 538]);
  assert.deepEqual(
    run.boxes[0].map((team) => team.runs),
    [5, 2],
  );
  assert.deepEqual(
    run.rounds.map((round) => round.map((series) => series.winner)),
    [["MIN", "ATL"], ["ATL"]],
  );
  const upgraded = JSON.parse(serialize(data, restored));
  assert.equal(upgraded.modelVersion, 1);
  assert.equal(upgraded.datasetVersion, data.previous[0].datasetVersion);
  assert.deepEqual(
    restore(data, serialize(data, restored)).run!.boxes,
    run.boxes,
  );
  assert.throws(
    () => restore({ ...data, datasetVersion: "new" }, raw),
    IncompatibleSave,
  );
});

test("incompatible model or dataset versions cannot silently change a replay", () => {
  const saved = JSON.parse(serialize(data, begin(data, restore(data, null))));
  for (const patch of [
    { modelVersion: 999 },
    { datasetVersion: "other" },
    { modelVersion: undefined },
  ]) {
    assert.throws(
      () => restore(data, JSON.stringify({ ...saved, ...patch })),
      IncompatibleSave,
    );
  }
});

for (const previous of data.previous)
  test(
    "all-decade save resumes and upgrades on replay " +
      previous.datasetVersion.slice(0, 8),
    () => {
      const game = { ...restore(data, null), hard: true };
      const original = begin(data, game, 42, true, false, previous);
      original.run.advance(20);
      const resumed = restore(data, serialize(data, original));
      assert.deepEqual(resumed.run!.boxes, original.run.boxes);
      const fresh = begin(data, resumed);
      fresh.run.advance(20);
      assert.notDeepEqual(fresh.run.boxes, original.run.boxes);
      assert.equal(
        JSON.parse(serialize(data, fresh)).datasetVersion,
        data.datasetVersion,
      );
    },
  );

test("both historical rating sets retain the exact saved fingerprints", () => {
  assert.deepEqual(
    data.previous.map((p) => p.datasetVersion),
    [
      "2144fcc013e63dc284a4136024c7e575f027178804b1be461405760e63cb2ebe",
      "e65d2e3ef4394c22e12f1ee695122c32ca16f3116c14f60a61684eae991ef3e1",
    ],
  );
});
