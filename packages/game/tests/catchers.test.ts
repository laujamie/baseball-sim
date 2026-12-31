import test from "node:test";
import assert from "node:assert/strict";
import { data } from "@eras/data/test-fixture";
import {
  benchStart,
  catchingRuns,
  empty,
  fill,
  lacksBackupCatcher,
  lineupSize,
  optimize,
  season,
  type Pick,
} from "@eras/game";
import { matchup, averagePlayer, type Batter } from "@eras/engine";
import {
  catcherFatigue,
  catcherSchedule,
  tiredCatcher,
} from "../src/season/catchers.ts";

const [now] = data.windows;
const picks = fill(now.pool, "LAD");
const catches = ({ c }: Pick) => c.role === "bat" && c.positions.includes("C");
const catcherRow = picks.findIndex(({ pos }) => pos === "C");
const catcher = picks[catcherRow].c;

const used = new Set(picks.map(({ c }) => c.id));
const others = now.pool.filter(
  (c) => c.role === "bat" && !c.positions.includes("C") && !used.has(c.id),
);
const withoutBackup = picks.map((pick, i) =>
  i !== catcherRow && catches(pick) ? { ...pick, c: others.shift()! } : pick,
);

function hitters(rows: Pick[]) {
  const bats = rows.map(({ c }) => c as Batter);
  return {
    lineup: bats.slice(0, lineupSize),
    positions: rows.slice(0, lineupSize).map(({ pos }) => pos),
    bench: bats.slice(benchStart),
  };
}

/** Prepare a game on each of these days, returning who caught. */
function play(rows: Pick[], days: number[]) {
  const prepare = catcherSchedule();
  const club = hitters(rows);
  const slot = club.positions.indexOf("C");
  return days.map((day) => prepare(club, day).lineup[slot]);
}
// Twenty-six weeks of six games.
const calendar = Array.from({ length: 182 }, (_, day) => day).filter(
  (day) => day % 7 !== 6,
);

test("a backup gives the catcher regular days off", () => {
  const caught = play(picks, calendar);
  const starts = caught.filter((c) => c.name === catcher.name).length;
  assert.ok(starts > 115 && starts < 140, String(starts));
  // Someone who gets days off never tires.
  assert.ok(caught.every((c) => c.name !== catcher.name || c === catcher));
});

test("without a backup the catcher starts every game and wears down", () => {
  const caught = play(withoutBackup, calendar);
  assert.ok(caught.every((c) => c.name === catcher.name));
  assert.equal(caught[0], catcher);
  const homers = caught.map((c) => c.factors.HR);
  assert.ok(homers.at(-1)! < homers[80] && homers[80] < homers[0]);
});

test("a catcher sits out one game of a doubleheader", () => {
  const [first, second] = play(picks, [0, 0]);
  assert.equal(first, catcher);
  assert.notEqual(second.name, catcher.name);
  const [, alone] = play(withoutBackup, [0, 0]);
  assert.equal(alone, catcher);
});

test("a day off keeps every hitter in the right row of the totals", () => {
  const prepare = catcherSchedule();
  const club = hitters(picks);
  const everyone = [...club.lineup, ...club.bench];
  prepare(club, 0);
  const { lineup, bench, positions, battingOrder } = prepare(club, 0);
  assert.deepEqual(
    battingOrder!.map((row) => everyone[row]),
    [...lineup, ...bench],
  );
  for (const [i, position] of positions.entries())
    assert.ok(position === "DH" || lineup[i].positions!.includes(position));
});

test("a catcher at another position can trade places or be covered", () => {
  const club = hitters(withoutBackup);
  const move = (row: number, positions: string[]) =>
    withoutBackup.map((pick, i) =>
      i === row ? { ...pick, c: { ...pick.c, positions } as Pick["c"] } : pick,
    );
  const dh = club.positions.indexOf("DH");
  const [, traded] = play(move(dh, ["C"]), [0, 0]);
  assert.equal(traded.name, club.lineup[dh].name);
  assert.ok(!lacksBackupCatcher(move(dh, ["C"])));

  // The shortstop can only catch if someone else plays shortstop.
  const short = club.positions.indexOf("SS");
  const flexible = move(short, ["C", "SS"]).map((pick, i) =>
    i >= benchStart
      ? { ...pick, c: { ...pick.c, positions: ["OF"] } as Pick["c"] }
      : pick,
  );
  assert.ok(lacksBackupCatcher(flexible));
  const covered = flexible.map((pick, i) =>
    i === benchStart
      ? { ...pick, c: { ...pick.c, positions: ["SS"] } as Pick["c"] }
      : pick,
  );
  assert.ok(!lacksBackupCatcher(covered));
});

test("the backup warning waits for a catcher and works with open slots", () => {
  assert.ok(!lacksBackupCatcher(empty()));
  assert.ok(!lacksBackupCatcher(picks));
  assert.ok(lacksBackupCatcher(withoutBackup));
  const alone = empty();
  alone[0] = picks[catcherRow];
  assert.ok(lacksBackupCatcher(alone));
});

test("exhaustion costs a catcher offense and throwing", () => {
  assert.equal(catcherFatigue(12), 0);
  assert.equal(catcherFatigue(500), 1);
  const card = catcher as Batter;
  assert.equal(tiredCatcher(card, 0), card);
  const tired = tiredCatcher(card, 1);
  const woba = (batter: Batter) => {
    const r = matchup(now.era, batter, averagePlayer);
    return (
      0.7 * (r.BB + r.HBP) +
      0.88 * r["1B"] +
      1.25 * r["2B"] +
      1.58 * r["3B"] +
      2.03 * r.HR
    );
  };
  const cost = woba(card) - woba(tired);
  assert.ok(cost > 0.03 && cost < 0.08, String(cost));
  const before = card.tendencies.catcher!;
  const after = tired.tendencies.catcher!;
  assert.ok(after.caughtOdds < before.caughtOdds);
  assert.ok(after.receiving!.passes > before.receiving!.passes);
});

test("fatigue applies to the regular season and not the playoffs", () => {
  const run = season(now, data.games, "LAD", withoutBackup, 3);
  run.advance(run.length);
  const caught = (boxes: (typeof run.boxes)[number]) =>
    boxes.find(({ name }) => name === run.team)!.hitters[catcherRow].name;
  assert.ok(run.boxes.every((boxes) => caught(boxes) === catcher.name));

  const rested = season(now, data.games, "LAD", picks, 3);
  rested.advance(rested.length);
  const starts = rested.boxes.filter((b) => caught(b) === catcher.name).length;
  assert.ok(starts < rested.length * 0.9);
  for (const stage of rested.stages) {
    assert.ok(stage);
    rested.playoffs();
  }
  const october = rested.rounds
    .flat()
    .flatMap((series) => series.results)
    .map(({ boxes }) => boxes)
    .filter((boxes) => boxes.some(({ name }) => name === rested.team));
  assert.ok(october.every((boxes) => caught(boxes) === catcher.name));
});

test("Optimize gives up a little offense for a much better glove", () => {
  const backup = picks.findIndex((pick, i) => i >= benchStart && catches(pick));
  const card = catcher as Extract<Pick["c"], { role: "bat" }>;
  function glove(id: number, passes: number): Pick["c"] {
    const defense = card.tendencies.catcher!;
    return {
      ...card,
      id,
      positions: ["C"],
      tendencies: {
        ...card.tendencies,
        catcher: {
          ...defense,
          receiving: {
            ...defense.receiving!,
            K: 2 - passes,
            BB: passes,
            passes,
          },
        },
      },
    };
  }
  const poor = glove(1, 1.1);
  const strong = glove(2, 0.9);
  assert.ok(catchingRuns(strong, now)! - catchingRuns(poor, now)! > 30);
  const rows = picks.map((pick, i) => {
    if (i === catcherRow) return { ...pick, c: poor };
    return i === backup ? { ...pick, c: strong } : pick;
  });
  const best = optimize(rows, now, "R");
  assert.equal(best.find(({ pos }) => pos === "C")!.c.id, 2);
});
