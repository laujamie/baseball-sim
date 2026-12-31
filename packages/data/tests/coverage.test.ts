import test from "node:test";
import assert from "node:assert/strict";
import { readCsv } from "../src/import/csv.ts";
import { emptyPlayTotals, emptySplits } from "../src/import/play-totals.ts";
import { totalPlayers } from "../src/import/player-stats.ts";
import { buildDecade } from "../src/import/decade.ts";
import type { SeasonTables } from "../src/import/season-tables.ts";
import { leagueTotals } from "../src/import/season.ts";
import { playerFactors } from "../src/ratings/regression.ts";

function sample() {
  const tables: SeasonTables = {
    year: 1940,
    games: new Set(["A", "B"]),
    players: new Map(),
    positions: new Map(),
    catching: [],
    rows(table, columns) {
      const names = Object.keys(columns);
      const common = {
        id: "testa001",
        team: "KCM",
        gametype: "regular",
        stattype: "value",
      };
      const complete = {
        ...common,
        b_pa: 200,
        b_ab: 180,
        b_h: 60,
        b_k: 20,
        b_d: 10,
        b_t: 2,
        b_hr: 5,
        b_w: 16,
        b_hbp: 2,
        b_sh: 1,
        b_sf: 1,
        b_sb: 1,
        b_cs: 1,
        p_bfp: 200,
        p_h: 60,
        p_k: 20,
        p_d: 10,
        p_t: 2,
        p_hr: 5,
        p_w: 16,
        p_hbp: 2,
        p_ipouts: 122,
        p_r: 0,
        p_gs: 1,
      };
      const partial = {
        ...common,
        b_pa: 100,
        b_ab: 87,
        b_h: 24,
        b_d: 0,
        b_sb: 4,
        p_bfp: 100,
        p_h: 24,
        p_hr: 0,
        p_d: 0,
        p_gs: 1,
        p_ipouts: 70,
      };
      const line = (row: Record<string, string | number>) =>
        names.map((n) => row[n] ?? "").join(",");
      return readCsv(
        Buffer.from(
          [names.join(","), line(complete), line(partial)].join("\n"),
        ),
        columns,
      );
    },
  };
  const plays = emptyPlayTotals();
  const players = totalPlayers(tables, plays);
  const totals = leagueTotals(tables, plays, players);
  const file = buildDecade(1940, [
    {
      year: 1940,
      totals,
      stints: players.map((p) => ({
        ...p,
        name: "Test",
        hand: "R",
        positions: [],
        splits: emptySplits(),
      })),
      catching: [],
      stealAttempts: plays.stealAttempts,
      records: { schedules: {}, wins: {} },
    },
  ]);
  return { players, totals, file };
}

test("annual rates and running chances exclude games with blank fields", () => {
  const { players, totals } = sample();
  const bat = players[0].stats;
  assert.equal(bat.pa, 300);
  assert.equal(totals.era.K, 20 / 200);
  assert.equal(totals.era.BB, 16 / 200);
  assert.equal(totals.era.HBP, 2 / 200);
  assert.equal(totals.era.HR, 5 / 200);
  assert.equal(totals.era["2B"], 10 / 300);
  assert.equal(totals.era["3B"], 2 / 200);
  assert.equal(totals.flyPA, 200);
  assert.equal(bat.buntPA, 200);
  assert.equal(bat.stealChances, 73);
  assert.equal(players[1].stats.unknownRunGames, 1);
  assert.equal(bat.trackedAttempts, 2);
  assert.equal(bat.stealAttempts, 2);
});

test("missing event fields preserve other samples for batters and pitchers", () => {
  const { file, totals } = sample();
  const [bat, arm] = file.history;
  assert.equal(bat.coverage!.inPlayHits, 55);
  assert.equal(arm.coverage!.doubleChances, 79);
  assert.equal(arm.coverage!.tripleChances, 55);
  assert.equal(arm.coverage!.homerPA, 300);
  for (const row of [bat, arm]) {
    const factors = playerFactors([row], [], file.annual, totals.era);
    assert.equal(factors.BB, 1);
    assert.equal(factors.HBP, 1);
    assert.equal(factors.K, 1);
    if (row.role === "bat") assert.equal(factors.HR, 1);
    else assert.ok(factors.HR < 1);
  }
});
