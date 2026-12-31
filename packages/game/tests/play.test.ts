import { season, fill, roster } from "@eras/game";
import test from "node:test";
import assert from "node:assert/strict";
import { data } from "@eras/data/test-fixture";
import { schedule } from "@eras/data";

const { codes, windows } = data;

test("all franchise presets are legal and invalid edits are rejected", () => {
  for (const w of windows)
    for (const c of codes) {
      const p = fill(w.pool, c);
      const t = roster(p);
      assert.equal(t.bench.length, 4);
      assert.equal(t.lineup.length, 9);
      assert.equal(t.rotation.length, 5);
      assert.equal(t.bullpen.length, 8);
      assert.equal(t.bullpen[0].closer, 1);
      assert.equal(t.bullpen[1].setup, 1);
      p[10] = p[9];
      assert.throws(() => roster(p));
      const other = fill(w.pool, c);
      other[0].pos = "SP";
      assert.throws(() => roster(other));
    }
});
test("default league replaces one historical team, 162 games and 12-team postseason", () => {
  const w = windows[0],
    p = fill(w.pool, "LAD");
  const hitters = p.filter(({ c }) => c.role === "bat");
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
  for (const box of s.boxes.flat()) {
    for (const line of box.pitchers) assert.ok(line.pitches >= line.BF);
  }
  assert.equal(s.boxes.filter((b) => b[1].name === "LAD").length, 81);
  const rank = s.standings();
  assert.equal(
    rank.reduce((s, c) => s + c.w, 0),
    w.calendars[s.year].games.length,
  );
  assert.equal(
    rank.reduce((s, c) => s + c.rs - c.ra, 0),
    0,
  );
  assert.ok(rank.every((c) => c.l + c.w === c.total));
  for (const box of s.boxes) {
    const opponent = box.find((t) => t.name !== "LAD")!;
    const club = w.seasons[s.year][opponent.name];
    assert.ok(
      club.starts.some((order) =>
        opponent.hitters
          .slice(0, 9)
          .every((h, i) => club.hitters[order[i + 1]].name === h.name),
      ),
    );
  }
  for (const name of ["LAD", "opponents"]) {
    const boxes = s.boxes.map((pair) =>
      pair.find((b) => (b.name === "LAD") === (name === "LAD"))!,
    );
    const substitutions = boxes.flatMap((box) => box.substitutions);
    assert.ok(substitutions.some((sub) => sub.inning < 7));
    assert.ok(substitutions.some((sub) => sub.inning >= 7));
    for (const box of boxes) {
      assert.equal(box.hitters.length, 13);
      assert.equal(
        box.substitutions.length,
        box.hitters.slice(9).filter((h) => h.PA > 0).length,
      );
      for (const sub of box.substitutions) {
        assert.ok(sub.inning >= 1 && sub.inning <= box.innings.length);
        if (name === "LAD") {
          // The bench changes when the catcher has a day off.
          const row = box.battingOrder?.[sub.to] ?? sub.to;
          const card = hitters[row].c;
          const pos = p[sub.slot].pos;
          assert.ok(
            card.role === "bat" &&
              (pos === "DH" || card.positions.includes(pos)),
          );
        }
      }
    }
  }
  const us = rank.find((t) => t.name === "LAD")!;
  assert.equal(
    s.batting.reduce((t, x) => t + x.R, 0),
    us.rs,
  );
  assert.equal(
    [...s.pitching.values()].reduce((t, x) => t + x.R, 0),
    us.ra,
  );
  const races = s.races();
  assert.equal(new Set(races.flatMap((r) => r.seeds)).size, 12);
  for (const race of races) {
    assert.deepEqual(
      new Set(race.seeds.slice(0, 3)),
      new Set(race.divisions.map((d) => d.rows[0].name)),
    );
    assert.deepEqual(
      race.seeds.slice(3),
      race.wild.slice(0, 3).map((c) => c.name),
    );
  }
  for (const stage of s.stages) {
    const pairs = s.nextSeries();
    s.playoffs();
    const round = s.rounds.at(-1)!;
    assert.deepEqual(
      round.map((r) => [r.high, r.low]),
      pairs,
    );
    for (const series of round) {
      assert.equal(
        Math.max(series.wins, series.losses),
        Math.ceil(stage.hosts.length / 2),
      );
      assert.equal(series.results.length, series.wins + series.losses);
      assert.equal(series.results.at(-1)!.win, series.winner);
      assert.ok(series.results[0].log.some((play) => play.pitches?.length));
      assert.equal(
        series.results
          .map((g) => (g.home === series.high ? "H" : "A"))
          .join(""),
        stage.hosts.slice(0, series.results.length),
      );
    }
  }
  assert.deepEqual(
    s.rounds.map((round) => round.length),
    [4, 4, 2, 1],
  );
  assert.deepEqual(
    s.stages.map((stage) => stage.hosts),
    ["HHH", "HHAAH", "HHAAAHH", "HHAAAHH"],
  );
  assert.throws(() => s.playoffs());
  for (const [i, { seeds }] of races.entries()) {
    const start = i * 2;
    const wc = s.rounds[0].slice(start, start + 2);
    const ds = s.rounds[1].slice(start, start + 2);
    assert.deepEqual(
      wc.map((t) => [t.high, t.low]),
      [
        [seeds[3], seeds[4]],
        [seeds[2], seeds[5]],
      ],
    );
    assert.deepEqual(
      ds.map((t) => [t.high, t.low]),
      [
        [seeds[0], wc[0].winner],
        [seeds[1], wc[1].winner],
      ],
    );
    const cs = s.rounds[2][i];
    assert.deepEqual(
      [cs.high, cs.low],
      seeds.filter((c) => ds.some((t) => t.winner === c)),
    );
  }
  const world = s.rounds[3][0];
  assert.deepEqual(
    new Set([world.high, world.low]),
    new Set(s.rounds[2].map((t) => t.winner)),
  );
  assert.ok(
    rank.find((c) => c.name === world.high)!.w >=
      rank.find((c) => c.name === world.low)!.w,
  );
  assert.equal(s.boxes.length, 162);
  for (const box of s.boxes.flat()) {
    for (const line of box.pitchers) assert.ok(line.pitches >= line.BF);
  }
});

test("save restores the custom roster, progress and playoff results", async () => {
  const { restore, serialize, begin } = await import("@eras/game");

  const game = restore(data, null);
  [game.picks[0], game.picks[1]] = [game.picks[1], game.picks[0]];
  const before = begin(data, game);
  before.run.advance(14);
  const saved = serialize(before);
  assert.equal(JSON.parse(saved).games, 14);
  const resumed = restore(data, saved);
  assert.deepEqual(resumed.picks, before.picks);
  before.run.advance(162);
  resumed.run!.advance(162);
  assert.deepEqual(resumed.run!.standings(), before.run.standings());
  before.run.playoffs();
  const bracket = restore(data, serialize(before));
  bracket.run!.playoffs();
  before.run.playoffs();
  assert.deepEqual(bracket.run!.rounds, before.run.rounds);
});
