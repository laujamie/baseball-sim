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
import { data } from "@eras/data/test-fixture";
import { extended } from "./extended.ts";
import {
  playerSearchText,
  teams,
  members,
  alignment,
  seasonCode,
  eraMembers,
} from "@eras/data";

const { windows, codes } = data;

test("the windows contain distinct cards and every team-season", () => {
  assert.equal(windows.length, 14);
  assert.equal(period(windows.at(-1)!.d), "1895–99");
  assert.equal(period(windows[0].d), "2020–26");
  assert.deepEqual(
    [...new Set(windows.flatMap((w) => w.draws))].sort(),
    Array.from({ length: 132 }, (_, i) => 1895 + i),
  );
  const pool = windows.flatMap((w) => w.pool);
  assert.equal(new Set(pool.map(cardKey)).size, pool.length);
  for (const w of windows) {
    const years = Array.from(
      { length: Math.min(2027, w.d + 10) - Math.max(1895, w.d) },
      (_, i) => Math.max(w.d, 1895) + i,
    );
    assert.deepEqual([...new Set(w.draws)], years);
    for (const c of w.pool) {
      assert.equal(c.source, w.d);
      assert.ok(teams[c.team], c.team);
      assert.ok(c.years.every((y) => years.includes(y)));
      assert.ok(
        [...Object.values(c.factors), ...c.totals].every(
          (v) => Number.isFinite(v) && v >= 0,
        ),
      );
    }
    assert.deepEqual(Object.keys(w.legends).sort(), eraMembers(w));
    for (const y of years) {
      assert.equal(Object.keys(w.seasons[y]).length, members(y).length);
      for (const team of members(y).map((c) => seasonCode(c, y))) {
        const annual = w.seasons[y][team];
        assert.ok(annual.starts.length >= (y < 2000 ? 30 : 58));
        for (const [pitcher, ...order] of annual.starts) {
          assert.ok(annual.starters[pitcher]);
          assert.equal(new Set(order).size, 9);
          assert.ok(order.every((i) => annual.hitters[i]));
        }
      }
    }
  }
});

test("every era is playable against pre-expansion opponents", () => {
  for (const era of windows) {
    const team = eraMembers(era)[0];
    const game = begin(data, {
      ...restore(data, null),
      era,
      picks: fill(era.pool, team),
      team,
      hard: true,
    });
    assert.equal(game.run.standings().length, members(game.run.year).length);
    game.run.advance(2);
    assert.equal(game.run.boxes.length, 2);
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
});

test("historical franchise searches and cross-era sandbox saves", () => {
  const old = windows[2];
  const expo = old.pool.find(
    (c) =>
      c.role === "bat" && c.team === "WSN" && c.years.every((y) => y <= 2004),
  )!;
  assert.match(playerSearchText(expo), /montreal expos/);
  const marlin = old.pool.find(
    (c) =>
      c.role === "bat" &&
      c.team === "MIA" &&
      c.id !== expo.id &&
      windows[1].pool.some(
        (later) => later.id === c.id && later.role === "bat",
      ),
  )!;
  assert.match(playerSearchText(marlin), /florida marlins/);
  const draft = empty();
  for (const c of [
    expo,
    marlin,
    windows[1].pool.find((c) => c.team === "LAD" && c.role === "sp")!,
  ]) {
    const i = target(draft, c);
    assert.ok(i >= 0);
    draft[i].c = c;
  }
  assert.equal(
    target(
      draft,
      windows[1].pool.find((c) => c.id === marlin.id && c.role === "bat")!,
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
      if (era.d >= 2000) {
        assert.equal(n, c.pa);
        assert.deepEqual(
          [s + d + t + hr, hr, k, bb, s + 2 * d + 3 * t + 4 * hr],
          c.totals,
        );
      }
      for (const side of ["L", "R"] as const)
        assert.ok(
          Object.values(cardStats(c, era, false, side)).every(Number.isFinite),
        );
    }
});
test("optimized orders share hitters, follow the opposing starter, and preserve individual totals on replay", async () => {
  const {
    optimize,
    hittingOrder,
    cardStats,
    catchingRuns,
    rangeRuns,
    speedRuns,
  } = await import("@eras/game");
  const { runsPerOPS } = await import("../src/stats/catching.ts");
  const g = restore(data, null);
  for (const era of windows)
    for (const code of codes) {
      const base = fill(era.pool, code);
      for (const side of ["L", "R"] as const) {
        const chosen = optimize(base, era, side);
        const total = (rows: typeof base) =>
          rows.slice(0, 9).reduce((s, { pos, c }) => {
            let glove = 0;
            if (pos === "C") glove = catchingRuns(c, era) ?? 0;
            if (pos === "OF") glove = rangeRuns(c) ?? 0;
            const { OPS } = cardStats(c, era, false, side);
            const runs = glove + (speedRuns(c) ?? 0);
            return s + OPS + runs / runsPerOPS;
          }, 0);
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
  const seen = new Set();
  const totals = Array(13).fill(0);
  for (let i = 0; i < sim.run.length; i++) {
    if (!extended && seen.size === 2) break;
    sim.run.advance(1);
    const pair = sim.run.boxes.at(-1)!;
    const us = pair.find((b) => b.name === g.team)!,
      opp = pair.find((b) => b.name !== g.team)!;
    seen.add(opp.starterHand);
    const expected = (opp.starterHand === "L" ? left : g.picks).filter(
      (p) => p.c.role === "bat",
    );
    const hitters = g.picks.filter((p) => p.c.role === "bat");
    const rows = us.battingOrder ?? hitters.map((_, row) => row);
    assert.deepEqual(
      us.hitters.map((h) => h.name),
      rows.map((row) => hitters[row].c.name),
    );
    // A day off for the catcher trades places with one or two other hitters.
    const moved = expected.filter((p, i) => p.c !== hitters[rows[i]].c);
    assert.ok(moved.length <= 3);
    if (moved.length) assert.ok(moved.some(({ pos }) => pos === "C"));
    us.hitters.forEach((h, i) => (totals[rows[i]] += h.PA));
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

test("historic fixtures and series lengths follow the drawn year through the final game", () => {
  for (const [year, length, counts, bestOf] of [
    [1895, 133, [1], [7]],
    [1903, 139, [1], [9]],
    [1961, 154, [1], [7]],
    [1981, 110, [4, 2, 1], [5, 5, 7]],
    [1994, 114, [], []],
    [2020, 60, [8, 4, 2, 1], [3, 5, 7, 7]],
  ] as const) {
    const era = { ...windows.find((w) => w.calendars[year])!, draws: [year] };
    const { run } = begin(data, {
      ...restore(data, null),
      era,
      team: "LAD",
      picks: fill(era.pool, "LAD"),
    });
    assert.equal(run.length, length);
    assert.deepEqual(
      run.stages.map((s) => s.hosts.length),
      bestOf,
    );
    const fixtures = era.calendars[year].games.filter(
      (g) => g.home === run.team || g.away === run.team,
    );
    for (let i = 0; i < length; i++) {
      run.advance(1);
      assert.equal(run.boxes.length, i + 1);
      assert.deepEqual(
        run.boxes[i].map((b) => b.name),
        [fixtures[i].away, fixtures[i].home],
      );
    }
    assert.ok(run.standings().every((c) => c.w + c.l === c.total));
    for (const count of counts) {
      assert.equal(run.nextSeries().length, count);
      run.playoffs();
    }
    assert.deepEqual(run.nextSeries(), []);
    assert.throws(() => run.playoffs());
  }
});

test("2019 interleague games change both orders, relieve pinch-hit pitchers and reconcile batting totals", () => {
  const era = { ...windows[1], draws: [2019] };
  const picks = fill(era.pool, "LAD");
  const dh = picks.find((p) => p.pos === "DH")!.c.name;
  const al = Object.entries(alignment(2019))
    .filter(([division]) => division.startsWith("AL"))
    .flatMap(([, clubs]) => clubs);
  const game = begin(data, { ...restore(data, null), era, team: "LAD", picks });
  const { run } = game;
  run.advance(run.length);
  let withDH = 0,
    withoutDH = 0,
    changes = 0,
    pa = 0;
  for (const pair of run.boxes) {
    const usesDH = al.includes(pair[1].name);
    for (const box of pair) {
      assert.equal(!box.pitcherRows, usesDH);
      if (!box.pitcherRows) continue;
      const rows = box.pitcherRows;
      assert.deepEqual(
        [
          rows[0],
          ...box.substitutions
            .filter((s) => rows.includes(s.to))
            .map((s) => s.to),
        ],
        box.pitcherOrder.map((i) => rows[i]),
      );
      for (const i of box.pitcherOrder)
        assert.equal(box.hitters[rows[i]].name, box.pitchers[i].name);
      const swaps = box.substitutions.filter((s) => s.slot === rows[0]);
      for (const [i, swap] of swaps.entries()) {
        if (rows.includes(swap.to) || !swaps[i + 1]) continue;
        assert.ok(rows.includes(swaps[i + 1].to));
        assert.notEqual(swaps[i + 1].to, swap.from);
        changes++;
      }
    }
    const us = pair.find((c) => c.name === "LAD")!;
    pa += us.hitters.reduce((n, h) => n + h.PA, 0);
    if (usesDH) {
      withDH++;
      assert.ok(us.hitters.slice(0, 9).some((h) => h.name === dh));
    } else {
      withoutDH++;
      assert.equal(us.pitcherRows![0], 8);
      assert.equal(us.hitters[13].name, dh);
    }
  }
  assert.ok(withDH && withoutDH && changes && run.pitcherBatting.size);
  assert.equal(
    [...run.batting, ...run.pitcherBatting.values()].reduce(
      (n, h) => n + h.PA,
      0,
    ),
    pa,
  );
  for (const stage of run.stages) {
    run.playoffs();
    for (const series of run.rounds.at(-1)!)
      for (const g of series.results)
        for (const box of g.boxes)
          assert.equal(!box.pitcherRows, al.includes(g.home), stage.name);
  }
});

test("a 2021 draw uses the universal DH through the World Series", () => {
  const era = { ...windows[0], draws: [2021] };
  const { run } = begin(data, {
    ...restore(data, null),
    era,
    team: "LAD",
    picks: fill(era.pool, "LAD"),
  });
  assert.equal(run.year, 2021);
  run.advance(run.length);
  assert.equal(run.pitcherBatting.size, 0);
  for (const pair of run.boxes)
    for (const box of pair) assert.equal(box.pitcherRows, undefined);
  for (const stage of run.stages) {
    run.playoffs();
    for (const series of run.rounds.at(-1)!)
      for (const game of series.results)
        for (const box of game.boxes)
          assert.equal(box.pitcherRows, undefined, stage.name);
  }
});
