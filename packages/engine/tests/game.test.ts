import test from "node:test";
import assert from "node:assert/strict";
import {
  createTeam,
  inferPositions,
  neutralFactors,
  averagePlayer,
  neutralTendencies,
  simulate,
  resolve,
  matchup,
  sample,
  events,
  type Bases,
  type Player,
  type Rules,
} from "@eras/engine";
import { teams, era } from "./fixtures.ts";

const runner = (slot: number) => ({ slot, owner: 0 });
const full: Bases = [runner(1), runner(2), runner(3)];
const batter = runner(0),
  low = () => 0;
test("position searches can reassign a versatile catcher and preserve the DH", () => {
  const lineup = [
    ["C", "1B"],
    ["C"],
    ["2B"],
    ["3B"],
    ["SS"],
    ["OF"],
    ["OF"],
    ["OF"],
    ["1B", "OF"],
  ].map((positions) => ({ positions }));
  assert.deepEqual(inferPositions(lineup, 8), [
    "1B",
    "C",
    "2B",
    "3B",
    "SS",
    "OF",
    "OF",
    "OF",
    "DH",
  ]);
});

test("standalone teams reject invalid roster sizes at construction", () => {
  const team = teams[0];
  assert.throws(
    () => createTeam({ ...team, lineup: team.lineup.slice(1) }),
    /Invalid lineup/,
  );
  assert.throws(
    () => createTeam({ ...team, bench: team.lineup }),
    /Oversized bench/,
  );
  assert.throws(() => createTeam({ ...team, staff: [] }), /Missing pitcher/);
});

test("a scoreless tie stops at the inning limit", () => {
  let plays = 0;
  const rules: Rules = {
    automaticRunner: false,
    transition(_event, bases, outs) {
      plays++;
      return { bases, outs: outs + 1, scored: [], dp: false, sf: false };
    },
  };
  assert.throws(() => simulate(teams, era, 42, false, rules), /Inning limit/);
  assert.equal(plays, 500 * 2 * 3);
});

test("a play that never advances the game stops at the event limit", () => {
  let plays = 0;
  const rules: Rules = {
    automaticRunner: false,
    transition(_event, bases, outs) {
      plays++;
      return { bases, outs, scored: [], dp: false, sf: false };
    },
  };
  assert.throws(() => simulate(teams, era, 42, false, rules), /Event limit/);
  assert.equal(plays, 100_000);
});

test("the half-inning run limit applies immediately even on the third out", () => {
  const rules: Rules = {
    automaticRunner: false,
    transition(_event, bases, _outs, batter) {
      return {
        bases,
        outs: 3,
        scored: Array(10_001).fill(batter),
        dp: false,
        sf: false,
      };
    },
  };
  assert.throws(
    () => simulate(teams, era, 42, false, rules),
    /Half-inning run limit/,
  );
});

test("neutral matchup reproduces input and replay is deterministic", () => {
  const rates = matchup(era, averagePlayer, averagePlayer);
  for (const e of events) assert.ok(Math.abs(rates[e] - era[e]) < 1e-12);
  assert.deepEqual(simulate(teams, era, 42), simulate(teams, era, 42));
  assert.deepEqual(
    simulate(teams, era, 42, false).boxes,
    simulate(teams, era, 42).boxes,
  );
});
test("finite factors can overflow when combined", () => {
  const extreme = {
    ...averagePlayer,
    factors: { ...neutralFactors, HR: Number.MAX_VALUE },
  };
  assert.throws(
    () => matchup(era, extreme, extreme),
    /Invalid matchup weights/,
  );
});

test("a matchup needs at least one possible out", () => {
  const batter = {
    ...averagePlayer,
    factors: { ...neutralFactors, K: 0, GO: 0 },
  };
  const pitcher = {
    ...averagePlayer,
    factors: { ...neutralFactors, FO: 0, LO: 0 },
  };
  assert.throws(
    () => matchup(era, batter, pitcher),
    /Matchup cannot produce an out/,
  );
});

test("sampling follows each matchup probability interval", () => {
  const rates = matchup(era, teams[0].lineup[0], teams[1].staff[0]);
  let start = 0;
  for (const event of events) {
    assert.equal(sample(rates, start + rates[event] / 2), event);
    start += rates[event];
  }
  assert.ok(Math.abs(start - 1) < 1e-12);
});
test("forced advances, sacrifice, double play and walk-off rules", () => {
  assert.deepEqual(resolve("BB", full, 0, batter, low).scored, [runner(3)]);
  assert.deepEqual(
    resolve("HBP", [null, runner(2), null], 0, batter, low).bases,
    [batter, runner(2), null],
  );
  assert.equal(resolve("GO", full, 1, batter, low).outs, 3);
  assert.equal(resolve("GO", full, 2, batter, low).dp, false);
  assert.equal(resolve("FO", full, 2, batter, low).scored.length, 0);
  assert.equal(resolve("FO", full, 1, batter, low).sf, true);
  assert.equal(resolve("2B", full, 0, batter, low, 1).scored.length, 1);
  assert.equal(resolve("HR", full, 0, batter, low, 1).scored.length, 4);
});
test("all 24 base/out states conserve runners for every event", () => {
  for (let state = 0; state < 24; state++)
    for (const e of events)
      for (const draw of [0, 0.99]) {
        const bases = [1, 2, 3].map((n) =>
          state & (1 << (n - 1)) ? runner(n) : null,
        ) as Bases;
        const outs = Math.floor(state / 8);
        const result = resolve(e, bases, outs, batter, () => draw);
        const left = [...result.bases, ...result.scored].filter(Boolean);
        assert.equal(
          left.length + result.outs - outs,
          bases.filter(Boolean).length + 1,
        );
        assert.equal(new Set(left).size, left.length);
        assert.ok(result.outs <= 3);
      }
});
test("500 games reconcile play log, batting order, runs and pitcher responsibility", () => {
  let extras = 0,
    walkoffs = 0,
    skips = 0,
    inherited = 0;
  for (let seed = 0; seed < 500; seed++) {
    const { boxes, plays } = simulate(teams, era, seed);
    const last = plays.at(-1)!;
    assert.notEqual(boxes[0].runs, boxes[1].runs);
    assert.ok(last.inning >= 9);
    if (last.inning > 9) extras++;
    if (!last.side) {
      skips++;
      assert.ok(boxes[1].runs > boxes[0].runs);
      assert.equal(last.inning, 9);
    } else if (last.outs < 3) {
      walkoffs++;
      assert.ok(boxes[1].runs > boxes[0].runs);
    } else assert.ok(boxes[0].runs > boxes[1].runs);
    for (const [i, b] of boxes.entries()) {
      const staff = boxes[1 - i].pitchers,
        pa = plays.filter((p) => p.side === i).filter((p) => p.event !== "run");
      const charged = staff.map(() => 0);
      for (const [j, p] of pa.entries()) {
        assert.equal(p.batter, b.hitters[j % 9].name);
        for (const r of p.scored) {
          charged[r.owner]++;
          if (staff[r.owner].name !== p.pitcher) inherited++;
        }
      }
      assert.deepEqual(
        charged,
        staff.map((p) => p.R),
      );
      assert.equal(
        pa.length,
        staff.reduce((n, p) => n + p.BF, 0),
      );
      assert.equal(
        b.runs,
        b.innings.reduce((n, r) => n + r, 0),
      );
      assert.equal(
        b.runs,
        b.hitters.reduce((n, h) => n + h.R, 0),
      );
      assert.equal(
        b.runs,
        charged.reduce((n, r) => n + r, 0),
      );
      assert.equal(
        staff.reduce((n, p) => n + p.outs, 0),
        3 * (b.innings.length - 1) + pa.at(-1)!.outs,
      );
    }
  }
  assert.ok(extras && walkoffs && skips && inherited);
});

test("pinch hitters stay in order, get their own runs, and cannot re-enter", () => {
  const away: (typeof teams)[0] = {
    ...teams[0],
    positions: ["C", "SS", "1B", "2B", "3B", "OF", "OF", "OF", "DH"],
    bench: [
      {
        ...averagePlayer,
        tendencies: neutralTendencies,
        name: "Reserve",
        positions: ["C"],
        factors: { ...neutralFactors, HR: 1e8 },
      },
      {
        ...averagePlayer,
        name: "Utility",
        positions: ["SS"],
        tendencies: neutralTendencies,
      },
    ],
    selectBatter: ({ candidates, current }) =>
      candidates.includes(9) ? 9 : current,
  };
  const game = simulate([away, teams[1]], era, 42);
  const box = game.boxes[0];
  assert.deepEqual(box.substitutions, [{ inning: 1, slot: 0, from: 0, to: 9 }]);
  assert.equal(box.hitters[0].PA, 0);
  assert.ok(box.hitters[9].PA >= 3);
  assert.equal(box.hitters[9].R, box.hitters[9].PA);
  assert.equal(box.hitters[10].PA, 0);
  assert.deepEqual(
    simulate([away, teams[1]], era, 42, false).boxes,
    game.boxes,
  );
  const plays = game.plays.filter((p) => p.side === 0 && p.event !== "run");
  for (const [i, p] of plays.entries())
    if (i % 9 === 0) {
      assert.ok("batter" in p);
      assert.equal(p.batter, "Reserve");
      assert.equal(p.replaced, i === 0 ? away.lineup[0].name : undefined);
    }
  for (const index of [0, 9, 11]) {
    const invalid = {
      ...away,
      selectBatter: ({ current }: { current: number }) =>
        current === 0 ? 9 : index,
    };
    assert.throws(
      () => simulate([invalid, teams[1]], era, 42),
      /Invalid batting substitution/,
    );
  }
});

test("switch hitters change sides against a new arm and neutral projections stay unchanged", () => {
  const hitter = {
    ...averagePlayer,
    name: "Switch",
    hand: "B" as const,
  };
  const arm: Player = {
    name: "Arm",
    share: 0.5,
    contrast: [0, 0, 0, 0, 0, 0, 1],
    factors: neutralFactors,
  };
  assert.ok(matchup(era, hitter, { ...arm, hand: "R" }).HR > era.HR);
  assert.ok(matchup(era, hitter, { ...arm, hand: "L" }).HR < era.HR);
  assert.equal(matchup(era, hitter, arm).HR, matchup(era, hitter, hitter).HR);
});

test("the active catcher supplies defense after a batting substitution", () => {
  function catcher(name: string, caughtOdds: number) {
    return {
      ...averagePlayer,
      name,
      positions: ["C"],
      tendencies: {
        ...neutralTendencies,
        catcher: {
          caught: 1,
          attempts: 3,
          caughtOdds,
          attemptRatio: 1 / caughtOdds,
        },
      },
    };
  }
  const home = {
    ...teams[1],
    lineup: [
      catcher("Starter", 2),
      catcher("DH", 3),
      ...teams[1].lineup.slice(2),
    ],
    positions: ["C", "DH"],
    bench: [catcher("Reserve", 0.5)],
    selectBatter: ({ current }: { current: number }) =>
      current === 0 ? 9 : current,
  };
  const observed = new Map<number, Set<number>>();
  simulate([teams[0], home], era, 42, true, {
    automaticRunner: false,
    transition(
      _event,
      _bases,
      _outs,
      _batter,
      _random,
      _needed,
      _tactics,
      situation,
    ) {
      if (situation && situation.hitters[0] === teams[0].lineup[0]) {
        const values = observed.get(situation.inning) ?? new Set<number>();
        assert.equal(situation.catcherAttempts, 1 / situation.catcherOdds);
        values.add(situation.catcherOdds);
        observed.set(situation.inning, values);
      }
      return undefined;
    },
  });
  assert.deepEqual(observed.get(1), new Set([2]));
  assert.ok(observed.size > 1);
  for (const [inning, values] of observed)
    if (inning > 1) assert.deepEqual(values, new Set([0.5]));
});

test("a reliever's hold rating applies immediately to inherited runners", () => {
  const home = {
    ...teams[1],
    staff: teams[1].staff.map((p, i) => ({
      ...p,
      limit: i === 0 ? 1 : 30,
      holdRunners: {
        caught: i,
        attempts: 5,
        caughtOdds: i + 1,
        attemptRatio: 1 / (i + 1),
      },
    })),
  };
  let inherited = false;
  for (let seed = 1; seed <= 40 && !inherited; seed++) {
    simulate([teams[0], home], era, seed, false, {
      automaticRunner: false,
      transition(
        event,
        bases,
        _outs,
        batter,
        _random,
        _needed,
        _tactics,
        situation,
      ) {
        if (
          event === "run" &&
          situation?.hitters[0] === teams[0].lineup[0] &&
          batter.owner === 1 &&
          bases.some((r) => r?.owner === 0)
        ) {
          inherited = true;
          assert.equal(situation.pitcherOdds, 2);
          assert.equal(situation.pitcherAttempts, 0.5);
        }
        return undefined;
      },
    });
  }
  assert.ok(inherited);
});
