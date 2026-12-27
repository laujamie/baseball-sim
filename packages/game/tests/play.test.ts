import { season, fill, roster } from "@eras/game";
import test from "node:test";
import assert from "node:assert/strict";
import { gameData } from "@eras/data/windows";
import { codes as franchises, schedule } from "@eras/data/node";
const codes = [...franchises];
const data = gameData();
const { windows } = data;

test("all 90 franchise presets are legal and invalid edits are rejected", () => {
  for (const w of windows)
    for (const c of codes) {
      const p = fill(w.pool, c);
      const t = roster(p);
      assert.equal(t.bullpen[0].closer, 1);
      assert.equal(t.bullpen[1].setup, 1);
      p[10] = p[9];
      assert.throws(() => roster(p));
      const other = fill(w.pool, c);
      other[0].pos = "SP";
      assert.throws(() => roster(other));
    }
});
test("default league replaces one representative team, 162 games and best-of-seven bracket", () => {
  const w = windows[0],
    p = fill(w.pool, "LAD");
  const sim = () => season(w, schedule(), "LAD", p, 42);
  const s = sim();
  assert.throws(() => s.playoffs());
  s.advance(1);
  s.advance(14);
  s.advance(162);
  const all = sim();
  all.advance(162);
  assert.deepEqual(s.standings(), all.standings());
  assert.deepEqual(s.batting, all.batting);
  assert.equal(s.boxes.length, 162);
  assert.equal(s.boxes.filter((b) => b[1].name === "LAD").length, 81);
  const rank = s.standings();
  assert.equal(
    rank.reduce((s, c) => s + c.w, 0),
    2430,
  );
  assert.equal(
    rank.reduce((s, c) => s + c.rs - c.ra, 0),
    0,
  );
  assert.ok(rank.every((c) => c.l + c.w === 162));
  assert.ok(
    s.boxes.every((b) =>
      b.find((t) => t.name !== "LAD")!.hitters[0].name.includes(String(s.year)),
    ),
  );
  const us = rank.find((t) => t.name === "LAD")!;
  assert.equal(
    s.batting.reduce((t, x) => t + x.R, 0),
    us.rs,
  );
  assert.equal(
    [...s.pitching.values()].reduce((t, x) => t + x.R, 0),
    us.ra,
  );
  s.playoffs();
  s.playoffs();
  assert.throws(() => s.playoffs());
  assert.equal(s.rounds[0][0].low, rank[3].name);
  assert.deepEqual(
    new Set(s.rounds[0].map((x) => x.winner)),
    new Set([s.rounds[1][0].high, s.rounds[1][0].low]),
  );
  for (const series of s.rounds.flat()) {
    assert.equal(Math.max(series.wins, series.losses), 4);
    assert.equal(series.results.length, series.wins + series.losses);
    assert.equal(series.results.at(-1)!.win, series.winner);
  }
  assert.equal(s.boxes.length, 162);
});

test("v2 save restores the custom roster, progress and playoff results", async () => {
  const { restore, serialize, begin } = await import("@eras/game");

  const game = restore(data, null);
  [game.picks[0], game.picks[1]] = [game.picks[1], game.picks[0]];
  const before = begin(data, game);
  before.run.advance(14);
  const saved = serialize(data, before);
  assert.equal(JSON.parse(saved).games, 14);
  const resumed = restore(data, saved);
  assert.deepEqual(resumed.picks, before.picks);
  before.run.advance(162);
  resumed.run!.advance(162);
  assert.deepEqual(resumed.run!.standings(), before.run.standings());
  before.run.playoffs();
  const bracket = restore(data, serialize(data, before));
  bracket.run!.playoffs();
  before.run.playoffs();
  assert.deepEqual(bracket.run!.rounds, before.run.rounds);
});
