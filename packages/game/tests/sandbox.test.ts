import {
  empty,
  target,
  complete,
  autofill,
  order,
  rates,
  blank,
  begin,
  serialize,
  restore,
} from "@eras/game";
import test from "node:test";
import assert from "node:assert/strict";
import { gameData } from "@eras/data/windows";

const data = gameData();
const { windows } = data;
const [now, then] = windows;
const judge = then.pool.find((c) => c.name === "Aaron Judge")!;
test("a sandbox card keeps its source and can play in either league", () => {
  const g = blank(data);
  assert.throws(() => begin(data, g));
  const rows = empty();
  const i = target(rows, judge);
  assert.equal(rows[i].pos, "OF");
  rows[i].c = judge;
  assert.equal(
    target(
      rows,
      now.pool.find((c) => c.id === judge.id)!,
    ),
    -1,
  );
  assert.equal(target(rows, judge, 0), -1);
  assert.equal(target(empty(), judge, 8), 8);
  g.draft = rows;
  const saved = restore(data, serialize(data, g));
  assert.equal(saved.draft![i].c, judge);
  assert.equal(saved.era, now);
  assert.notDeepEqual(rates(judge, now), rates(judge, then));
  assert.deepEqual(rates(judge, now, true), rates(judge, then, true));
  assert.ok(Math.abs(rates(judge, now, true)[1] - (110 * 600) / 1718) < 1e-6);
  saved.draft = order(autofill(saved.draft!, now, "LAD"), now);
  assert.ok(complete(saved.draft).some((p) => p.c === judge));
  const started = begin(data, saved);
  started.run.advance(162);
  const resumed = restore(data, serialize(data, started));
  assert.deepEqual(resumed.run!.standings(), started.run.standings());
  assert.equal(resumed.picks.find((p) => p.c.id === judge.id)!.c, judge);
});
test("two-way picks are legal and repeated arms are blocked", () => {
  const both = now.pool.filter(
    (c) => c.name === "Shohei Ohtani" && c.team === "LAA",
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
  assert.equal(complete(autofill(rows, then, "TOR")).length, 22);
});
test("all cards have finite historical and translated rates", () => {
  for (const e of windows)
    for (const c of e.pool)
      for (const league of windows)
        for (const v of [...rates(c, league, true), ...rates(c, league)])
          assert.ok(Number.isFinite(v) && v >= 0);
});
