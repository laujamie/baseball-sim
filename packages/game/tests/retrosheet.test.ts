import {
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

import { opponentManager } from "../src/season/opponents.ts";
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
        const annual = w.seasons[y][team];
        assert.ok(annual.starts.length >= 58);
        for (const [pitcher, ...order] of annual.starts) {
          assert.ok(annual.starters[pitcher]);
          assert.equal(new Set(order).size, 9);
          assert.ok(order.every((i) => annual.hitters[i]));
        }
      }
  }
});

test("single-season boxes use the selected opponent's roster names", () => {
  const game = begin(data, restore(data, null));
  game.run.advance(1);
  const box = game.run.boxes[0].find((side) => side.name !== game.team)!;
  const club = game.era.seasons[game.run.year][box.name];
  const staff = new Set(
    [...club.starters, ...club.relievers].map((p) => p.name),
  );
  assert.ok(box.pitchers.every((p) => staff.has(p.name)));
  const dodgers = windows[0].seasons[2024].LAD;
  const [starter, ...order] = dodgers.starts[0];
  assert.equal(dodgers.starters[starter].name, "Tyler Glasnow");
  assert.deepEqual(
    order.slice(0, 3).map((i) => dodgers.hitters[i].name),
    ["Mookie Betts", "Shohei Ohtani", "Freddie Freeman"],
  );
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
  const saved = restore(data, serialize(g));
  assert.deepEqual(
    new Set(saved.draft!.map((r) => r.c!.source)),
    new Set([2000, 2010, 2020]),
  );
  const started = begin(data, saved);
  started.run.advance(14);
  assert.deepEqual(
    restore(data, serialize(started)).run!.boxes,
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
    const saved = serialize(game);
    const resumed = restore(
      { ...data, windows: [...windows].reverse() },
      saved,
    );
    assert.equal(resumed.era.d, era.d);
    assert.deepEqual(resumed.run?.rounds, game.run.rounds);
  });

test("all-decade opponents replay after reload", () => {
  const game = begin(data, { ...restore(data, null), hard: true });
  game.run.advance(14);
  assert.deepEqual(restore(data, serialize(game)).run!.boxes, game.run.boxes);
});

test("individual opponents rotate reserves, spot starters and relief staff", () => {
  const game = begin(data, restore(data, null));
  const team = "NYY";
  const club = game.era.seasons[game.run.year][team];
  const hitters = new Set<string>();
  const starters = new Set<string>();
  const relievers = new Set<string>();
  game.run.advance(162, (boxes) => {
    const box = boxes.find((b) => b.name === team);
    if (!box) return;
    box.hitters.forEach((h) => hitters.add(h.name));
    const [starter, ...pen] = box.pitchers;
    starters.add(starter.name);
    assert.ok(pen.every((p) => p.name !== starter.name));
    for (const p of pen) if (p.BF) relievers.add(p.name);
  });
  assert.equal(hitters.size, club.hitters.length);
  assert.ok(starters.size > 5);
  assert.ok(relievers.size > 8);
});

test("historical splits reconcile and both projected sides remain finite", async () => {
  const { cardStats } = await import("@eras/game");
  for (const era of windows)
    for (const c of era.pool) {
      assert.ok(c.hand && c.splits);
      const [n, k, bb, , s, d, t, hr] = c.splits[0].map(
        (v, i) => v + c.splits![1][i],
      );
      assert.equal(n, c.pa);
      assert.deepEqual(
        [s + d + t + hr, hr, k, bb, s + 2 * d + 3 * t + 4 * hr],
        c.totals,
      );
      for (const side of ["L", "R"] as const)
        assert.ok(
          Object.values(cardStats(c, era, false, side)).every(Number.isFinite),
        );
    }
  const ruf = windows[0].pool.find(
    (c) => c.name === "Darin Ruf" && c.team === "SFG",
  )!;
  assert.equal(cardStats(ruf, windows[0], true, "L").OPS.toFixed(3), "0.925");
  assert.equal(cardStats(ruf, windows[0], true, "R").OPS.toFixed(3), "0.709");
});
test("optimized orders share hitters, follow the opposing starter, and preserve individual totals on replay", async () => {
  const { optimize, hittingOrder, cardStats } = await import("@eras/game");
  const g = restore(data, null);
  for (const era of windows)
    for (const code of codes) {
      const base = fill(era.pool, code);
      for (const side of ["L", "R"] as const) {
        const chosen = optimize(base, era, side);
        const total = (rows: typeof base) =>
          rows
            .slice(0, 9)
            .reduce((s, p) => s + cardStats(p.c, era, false, side).OPS, 0);
        assert.ok(total(chosen) + 1e-9 >= total(base));
        assert.deepEqual(
          chosen.map((p) => cardKey(p.c)).sort(),
          base.map((p) => cardKey(p.c)).sort(),
        );
      }
    }
  const left = optimize(g.picks, g.era, "L");
  g.vsLeft = hittingOrder(left);
  const sim = begin(data, g);
  sim.run.advance(162);
  const seen = new Set();
  const totals = Array(13).fill(0);
  for (const pair of sim.run.boxes) {
    const us = pair.find((b) => b.name === g.team)!,
      opp = pair.find((b) => b.name !== g.team)!;
    seen.add(opp.starterHand);
    const expected = (opp.starterHand === "L" ? left : g.picks).filter(
      (p) => p.c.role === "bat",
    );
    assert.deepEqual(
      us.hitters.map((h) => h.name),
      expected.map((p) => p.c.name),
    );
    us.hitters.forEach(
      (h, i) =>
        (totals[
          g.picks
            .filter((p) => p.c.role === "bat")
            .findIndex((p) => p.c === expected[i].c)
        ] += h.PA),
    );
  }
  assert.equal(seen.size, 2);
  assert.deepEqual(
    sim.run.batting.map((h) => h.PA),
    totals,
  );
  assert.deepEqual(restore(data, serialize(sim)).run!.boxes, sim.run.boxes);
  const invalid = JSON.parse(serialize(sim));
  invalid.vsLeft[0] = invalid.vsLeft[1];
  assert.throws(() => restore(data, JSON.stringify(invalid)));
});

test("opponent relief availability tracks the previous outing's pitch count", () => {
  const club = windows[0].seasons[2024].LAD;
  const pitcher = opponentManager(club, 0, 2024).prepare(1, new Map(), false)
    .bullpen[0];
  function available(pitches: number, gap: number) {
    const history = new Map([[pitcher.id, { day: 1, pitches, streak: 1 }]]);
    const team = opponentManager(club, 0, 2024).prepare(
      1 + gap,
      history,
      false,
    );
    return team.bullpen.some((p) => p.id === pitcher.id);
  }
  assert.ok(available(26, 1));
  assert.ok(!available(27, 1));
  assert.ok(available(27, 2));
  assert.ok(!available(39, 4));
  assert.ok(available(39, 5));
});
