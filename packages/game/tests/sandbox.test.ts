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
  const saved = restore(data, serialize(g));
  assert.equal(saved.draft![i].c, judge);
  assert.equal(saved.era, now);
  assert.notDeepEqual(cardStats(judge, now), cardStats(judge, then));
  assert.deepEqual(cardStats(judge, now, true), cardStats(judge, then, true));
  assert.ok(
    Math.abs(cardStats(judge, now, true)["HR/600"] - (110 * 600) / 1718) < 1e-6,
  );
  saved.draft = order(autofill(saved.draft!, now, "LAD"), now);
  assert.ok(complete(saved.draft).some((p) => p.c === judge));
  const started = begin(data, saved);
  started.run.advance(162);
  const resumed = restore(data, serialize(started));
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
        for (const historical of [false, true])
          assert.ok(
            Object.values(cardStats(c, league, historical)).every(
              Number.isFinite,
            ),
            c.name,
          );
});

test("historical slash lines and pitching stats use recorded denominators", () => {
  const cards = windows.find((w) => w.d === 2010)!.pool;
  const jd = cards.find((c) => c.name === "J.D. Martinez" && c.team === "ARI")!;
  const line = cardStats(jd, now, true);
  assert.equal(line.AVG, 70 / 232);
  assert.equal(line.OBP, 94 / 257);
  assert.equal(line.SLG, 172 / 232);
  assert.equal(line.OPS, line.OBP + line.SLG);
  const k = cards.find(
    (c) => c.name === "Clayton Kershaw" && c.team === "LAD" && c.role === "sp",
  )!;
  const pitching = cardStats(k, now, true);
  assert.equal(pitching.IP, 1995);
  assert.equal(pitching.ERA.toFixed(2), "2.31");
  assert.equal(pitching.WHIP.toFixed(2), "0.96");
});
