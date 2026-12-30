import test from "node:test";
import assert from "node:assert/strict";
import { parseGameData } from "@eras/data";
import { windows } from "@eras/data/windows";
test("each decade has valid transitions and situational weights in all 24 states", () => {
  for (const era of windows) {
    const { tables, situations, pitchCounts } = era.running;
    assert.equal(pitchCounts?.length, 12);
    if (era.d >= 2000) {
      assert.ok(
        era.pool.every((card) =>
          Number.isFinite(card.pitchProfile?.flyGroundBalance),
        ),
      );
      for (const side of [
        era.seasons[era.draws[0]].LAD.hitters,
        era.seasons[era.draws[0]].LAD.starters,
      ]) {
        assert.ok(side.some((player) => player.pitchProfile?.flyGroundBalance));
      }
      assert.ok(era.legends.LAD.rotation[0].pitchProfile);
      assert.ok(era.seasons[era.draws[0]].LAD.hitters[0].pitchProfile);
    } else assert.ok(era.pool.every((c) => !c.pitchProfile));
    assert.equal(situations.length, 24);
    for (const [state, weights] of situations.entries()) {
      assert.equal(Object.keys(weights).length, 10);
      assert.ok(
        Object.values(weights).every((v) => Number.isFinite(v) && v > 0),
      );
      for (const event of ["run", "K", "1B", "2B", "GO", "FO", "LO"]) {
        const table = tables[state + ":" + event];
        assert.ok(table.length);
        for (const row of table) {
          assert.ok(row[0] > 0);
          if (row.length === 1) {
            assert.equal(event, "run");
            continue;
          }
          const [, outs, dest, scored] = row;
          const used = [...dest, ...scored].filter((id) => id >= 0);
          assert.equal(used.length, new Set(used).size);
          assert.ok(
            used.every((id) =>
              id === 0 ? event !== "run" : Boolean(state & (1 << (id - 1))),
            ),
          );
          assert.ok(outs >= 0 && outs + Math.floor(state / 8) <= 3);
        }
      }
    }
  }
});

test("historical steal success is pooled across clubs and smoothed for small samples", () => {
  for (const era of windows) {
    const players = new Map();
    for (const c of era.pool) {
      if (c.role !== "bat") continue;
      const t = c.tendencies;
      assert.ok(
        t &&
          t.attempts !== undefined &&
          t.stolen !== undefined &&
          t.stealOdds !== undefined,
      );
      assert.ok(t.stolen >= 0 && t.attempts >= t.stolen);
      assert.ok(Number.isFinite(t.stealOdds) && t.stealOdds > 0);
      if (!t.attempts) assert.equal(t.stealOdds, 1);
      if (t.attempts === 1 && t.stolen === 1)
        assert.ok(t.stealOdds > 1 && t.stealOdds < 1.1);
      if (players.has(c.id)) assert.deepEqual(t, players.get(c.id));
      players.set(c.id, t);
    }
  }
});

test("catcher ratings use fielding records from the player's source decade", () => {
  const pool = windows.find((w) => w.d === 2000)!.pool;
  const defense = (name: string) =>
    pool.filter((c) => c.role === "bat").find((c) => c.name === name)!
      .tendencies.catcher!;
  const molina = defense("Yadier Molina");
  assert.equal(molina.caught, 129);
  assert.equal(molina.attempts, 278);
  assert.ok(molina.caughtOdds > 1);
  assert.ok(defense("Mike Piazza").caughtOdds < 1);
  for (const window of windows) {
    for (const card of window.pool) {
      if (card.role !== "bat") continue;
      const catcher = card.tendencies.catcher;
      if (!catcher) continue;
      assert.ok(
        catcher.attemptRatio &&
          catcher.attemptRatio > 0 &&
          Number.isFinite(catcher.attemptRatio),
      );
      assert.ok(catcher.caught >= 0 && catcher.attempts >= catcher.caught);
      assert.ok(Number.isFinite(catcher.caughtOdds) && catcher.caughtOdds > 0);
      if (!catcher.attempts) assert.equal(catcher.caughtOdds, 1);
    }
  }
});

test("starter and reliever cards share hold ratings across clubs within a decade", () => {
  for (const w of windows) {
    const profiles = new Map();
    for (const c of w.pool) {
      if (c.role === "bat") continue;
      const p = c.holdRunners;
      assert.ok(p && p.caught <= p.attempts && p.caught >= 0);
      assert.ok(
        p.attemptRatio && p.attemptRatio > 0 && Number.isFinite(p.attemptRatio),
      );
      assert.ok(p.caughtOdds > 0 && Number.isFinite(p.caughtOdds));
      if (!p.attempts) assert.equal(p.caughtOdds, 1);
      if (profiles.has(c.id)) assert.deepEqual(p, profiles.get(c.id));
      profiles.set(c.id, p);
    }
  }
});

test("game data import rejects invalid rosters and ratings", () => {
  const era = windows[0];
  const card = era.pool.find((c) => c.role === "bat")!;
  const club = era.legends.LAD;
  const year = era.draws[0];
  const season = era.seasons[year].LAD;
  function sample() {
    return structuredClone({
      d: era.d,
      era: era.era,
      average: era.average,
      running: { pitchCounts: era.running.pitchCounts },
      pool: [card],
      legends: { LAD: club },
      seasons: { [year]: { LAD: season } },
    });
  }
  const load = () => parseGameData(JSON.stringify({ windows: [window] }));
  let window = sample();
  assert.doesNotThrow(load);
  window.running.pitchCounts![0].X = 0;
  assert.throws(load, /Invalid pitch counts/);
  window = sample();
  window.pool[0].pitchProfile!.flyGroundBalance = 1.5;
  assert.throws(load, /Invalid fly-ground balance/);
  window = sample();
  window.pool[0].pitchProfile!.S = -1;
  assert.throws(load, /Invalid pitch profile/);
  window = sample();

  window.seasons[year].LAD.starts[0].pop();
  assert.throws(load, /Incomplete lineup/);

  window = sample();
  window.seasons[year].LAD.starts[0][0] = -1;
  assert.throws(load, /Incomplete lineup/);

  window = sample();
  window.legends.LAD.rotation.pop();
  assert.throws(load, /Invalid roster/);

  window = sample();
  window.era.HR = -0.01;
  assert.throws(load, { message: "Invalid HR rate for " + era.d + "s" });

  window = sample();
  Reflect.deleteProperty(window.era, "K");
  assert.throws(load, /Invalid K rate/);

  window = sample();
  window.era.BB = NaN;
  assert.throws(load, /Invalid BB rate/);

  window = sample();
  Reflect.deleteProperty(window.pool[0].tendencies, "stealOdds");
  assert.throws(load, { message: "Invalid tendencies for " + card.name });

  window = sample();
  window.legends.LAD.bench[0].share = NaN;
  assert.throws(load, /Invalid platoon ratings/);

  window = sample();
  Reflect.deleteProperty(
    window.seasons[year].LAD.relievers[0].holdRunners,
    "attemptRatio",
  );
  assert.throws(load, /Invalid steal defense/);

  window = sample();
  Reflect.deleteProperty(window.average.L.factors, "HR");
  assert.throws(load, /Invalid HR factor/);

  window = sample();
  window.legends.LAD.rotation[0].pitchesPerGame = -1;
  assert.throws(load, /Invalid pitching ratings/);

  window = sample();
  window.legends.LAD.rotation[0].limit = 0;
  assert.throws(load, /Invalid pitching ratings/);
});

test("the 2023 split accounts for every runner-only observation in each state", () => {
  const { tables, runnerPeriods } = windows.find((w) => w.d === 2020)!.running;
  assert.ok(runnerPeriods);
  for (let state = 0; state < 24; state++) {
    const key = state + ":run";
    const counts = (rows: (typeof tables)[string]) => {
      const totals = new Map<string, number>();
      for (const [count, ...play] of rows) {
        const id = JSON.stringify(play);
        totals.set(id, (totals.get(id) ?? 0) + count);
      }
      return totals;
    };
    assert.deepEqual(
      counts([
        ...runnerPeriods.before2023[key],
        ...runnerPeriods.since2023[key],
      ]),
      counts(tables[key]),
    );
  }
});

test("pitch-tracked decades supply pitching styles and hitter responses to the season engine", () => {
  for (const { pool, seasons, draws } of windows.filter((w) => w.d >= 2000)) {
    const arms = pool.filter((c) => c.role !== "bat");
    const styles = new Set(
      arms.map((c) => c.pitchProfile?.style).filter(Boolean),
    );
    assert.deepEqual(
      styles,
      new Set(["whiff", "called", "ground", "fly", "control", "contact"]),
    );
    const club = seasons[draws[0]].LAD;
    assert.ok(club.starters.some((p) => p.pitchProfile?.style));
    for (const event of ["KByStyle", "BBByStyle"] as const) {
      assert.ok(
        club.hitters.some((b) =>
          Object.values(b.pitchProfile?.[event] ?? {}).some((x) => x > 0),
        ),
      );
      assert.ok(
        pool.some((b) =>
          Object.values(b.pitchProfile?.[event] ?? {}).some((x) => x < 0),
        ),
      );
    }
  }
});
