import {
  empty,
  target,
  complete,
  autofill,
  order,
  cardStats,
  blank,
  begin,
  serialize,
  restore,
} from "@eras/game";
import test from "node:test";
import assert from "node:assert/strict";
import { data } from "@eras/data/test-fixture";
import { extended } from "./extended.ts";

const { windows } = data;
const [now, then] = windows;
// An outfielder who bats in both decades.
const veteran = then.pool.find((c) => {
  const later = now.pool.filter((other) => other.id === c.id);
  return (
    c.role === "bat" &&
    c.positions.join() === "OF" &&
    later.length > 0 &&
    later.every((other) => other.role === "bat")
  );
})!;
test("a sandbox card keeps its source and can play in either league", () => {
  const g = blank(data);
  assert.throws(() => begin(data, g));
  const rows = empty();
  const i = target(rows, veteran);
  assert.equal(rows[i].pos, "OF");
  rows[i].c = veteran;
  assert.equal(
    target(
      rows,
      now.pool.find((c) => c.id === veteran.id)!,
    ),
    -1,
  );
  assert.equal(target(rows, veteran, 0), -1);
  assert.equal(target(empty(), veteran, 8), 8);
  g.draft = rows;
  const saved = restore(data, serialize(g));
  assert.equal(saved.draft![i].c, veteran);
  assert.equal(saved.era, now);
  assert.notDeepEqual(cardStats(veteran, now), cardStats(veteran, then));
  assert.deepEqual(
    cardStats(veteran, now, true),
    cardStats(veteran, then, true),
  );
  assert.ok(
    Math.abs(
      cardStats(veteran, now, true)["HR/600"] -
        (veteran.totals[1] * 600) / veteran.pa,
    ) < 1e-6,
  );
  saved.draft = order(autofill(saved.draft!, now, "LAD"), now);
  assert.ok(complete(saved.draft).some((p) => p.c === veteran));
  const started = begin(data, saved);
  started.run.advance(extended ? started.run.length : 14);
  const resumed = restore(data, serialize(started));
  assert.deepEqual(resumed.run!.standings(), started.run.standings());
  assert.equal(resumed.picks.find((p) => p.c.id === veteran.id)!.c, veteran);
});
test("two-way picks are legal and repeated arms are blocked", () => {
  const twoWay = now.pool.find(
    (arm) =>
      arm.role === "sp" &&
      now.pool.some(
        (c) => c.role === "bat" && c.id === arm.id && c.team === arm.team,
      ),
  )!;
  const both = now.pool.filter(
    (c) => c.id === twoWay.id && c.team === twoWay.team && c.role !== "rp",
  );
  const rows = empty();
  for (const c of both) {
    const i = target(rows, c);
    assert.ok(i >= 0);
    rows[i].c = c;
  }
  assert.equal(both.length, 2);
  assert.equal(
    target(
      rows,
      both.find((c) => c.role === "sp")!,
    ),
    -1,
  );
  assert.equal(complete(autofill(rows, then, "TOR")).length, 26);
});
test("all cards have finite historical and translated rates", () => {
  for (const e of windows)
    for (const c of e.pool)
      for (const league of windows)
        for (const historical of [false, true])
          assert.ok(
            Object.values(cardStats(c, league, historical)).every(
              Number.isFinite,
            ),
            c.name,
          );
});

test("incomplete earned runs do not produce a zero ERA", () => {
  const old = windows.find((w) => w.d === 1900)!;
  const arm = old.pool.find((c) => c.role === "sp" && c.scorebook.er === null)!;
  const line = cardStats(arm, old, true);
  assert.ok(line.IP > 0);
  assert.equal(line.ERA, undefined);
});

test("restore rejects a roster with missing slots in either mode", () => {
  for (const game of [blank(data), restore(data, null)]) {
    const saved = JSON.parse(serialize(game));
    saved.roster.pop();
    assert.throws(
      () => restore(data, JSON.stringify(saved)),
      /Invalid .*roster/,
    );
  }
});

test("auto placement fills DH before the bench and enforces the 26-slot cap", () => {
  const rows = autofill(empty(), now, "LAD");
  const dh = rows.findIndex((r) => r.pos === "DH");
  const bat = rows[dh].c!;
  const reserve = rows[22].c;
  rows[dh].c = null;
  rows[22].c = null;
  assert.equal(target(rows, bat), dh);
  rows[dh].c = reserve;
  assert.equal(target(rows, bat), 22);
  rows[22].c = bat;
  assert.equal(complete(rows).length, 26);
  rows[dh].c = bat;
  assert.throws(() => complete(rows));
  const full = autofill(empty(), now, "LAD");
  assert.throws(() => complete([...full, full[22]]));
  assert.throws(() =>
    complete([...full.slice(0, 25), { pos: "BN", c: full[9].c }]),
  );
});

test("lineup edits preserve the other batting order while sharing players and pitchers", async () => {
  const { syncLineups, withOrder } = await import("@eras/game");
  const base = complete(autofill(empty(), now, "LAD"));
  const left = base.slice();
  [left[0], left[1]] = [left[1], left[0]];
  const first = syncLineups(base, base, left, "L", now);
  assert.deepEqual(first.right, base);
  assert.deepEqual(withOrder(first.right, first.vsLeft), left);
  const edit = structuredClone(left);
  const dh = edit.findIndex((p) => p.pos === "DH");
  const replacement = now.pool.find(
    (c) => c.role === "bat" && !base.some((p) => p.c.id === c.id),
  )!;
  edit[dh].c = replacement;
  [edit[9], edit[10]] = [edit[10], edit[9]];
  const result = syncLineups(left, base, edit, "L", now);
  assert.deepEqual(withOrder(result.right, result.vsLeft), edit);
  assert.equal(result.right.find((p) => p.pos === "DH")!.c, replacement);
  assert.equal(result.right[9].c.id, base[10].c.id);
  assert.deepEqual(base[9], edit[10]);
});

test("manager choices persist and replay the same season", () => {
  const initial = restore(data, null);
  const game = begin(data, { ...initial, manager: "cashk001" });
  game.run.advance(5);
  const saved = serialize(game);
  // A season stores setup and progress only. The current engine supplies all rules.
  assert.deepEqual(Object.keys(JSON.parse(saved)).sort(), [
    "decade",
    "games",
    "hard",
    "manager",
    "roster",
    "rounds",
    "sandbox",
    "seed",
    "team",
  ]);
  const resumed = restore(data, saved);
  assert.equal(resumed.manager, "cashk001");
  assert.deepEqual(resumed.run!.boxes, game.run.boxes);
  const average = begin(data, restore(data, serialize(initial)));
  average.run.advance(5);
  assert.notDeepEqual(average.run.boxes, game.run.boxes);
  assert.throws(
    () =>
      restore(
        data,
        JSON.stringify({ ...JSON.parse(saved), manager: "constructor" }),
      ),
    /Invalid manager/,
  );
});

test("partial box scores hide only affected historical metrics", () => {
  const hitter = now.pool.find((c) => c.role === "bat")!;
  const partial = {
    ...hitter,
    scorebook: { ...hitter.scorebook, incomplete: ["SF"] },
  };
  const stats = cardStats(partial, now, true);
  assert.equal(stats.OPS, undefined);
  assert.equal(stats.OBP, undefined);
  assert.ok(stats.AVG > 0 && stats.SLG > 0);
  assert.deepEqual(cardStats(partial, now), cardStats(hitter, now));
  const arm = now.pool.find((c) => c.role === "sp")!;
  const pitching = cardStats(
    { ...arm, scorebook: { ...arm.scorebook, incomplete: ["HR"] } },
    now,
    true,
  );
  assert.equal(pitching.FIP, undefined);
  assert.equal(pitching["HR/9"], undefined);
  assert.ok(pitching.WHIP > 0);
});
