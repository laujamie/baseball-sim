// Recorded facts. Run with pnpm test:real after importing the Retrosheet data.
import test from "node:test";
import assert from "node:assert/strict";
import {
  history,
  annualRates,
  loadDecade,
  playerFactors,
} from "@eras/data/node";
import { windows } from "@eras/data/windows";

test("Arizona projection uses other clubs once and keeps the recorded home runs", () => {
  const { cards, era, rate } = loadDecade(2010);
  const card = cards.find((c) => c.retro === "martj006" && c.team === "ARI")!;
  const stint = history.filter(
    (row) => row.id === card.id && row.role === "bat" && row.team === "ARI",
  );
  const other = history.filter(
    (row) => row.id === card.id && row.role === "bat" && row.team !== "ARI",
  );
  assert.equal(card.totals[1], 29);
  assert.equal(card.pa, 257);
  assert.ok(other.some((row) => row.team === "DET" && row.year === 2017));
  const projection = rate(card, era);
  assert.deepEqual(projection, playerFactors(stint, other, annualRates, era));
  assert.ok(projection.HR > playerFactors(stint, [], annualRates, era).HR);
  assert.ok(projection.HR * era.HR < 29 / 257);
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
});

test("catchers from decades without play-by-play keep their throwing records", () => {
  const catcher = (decade: number, name: string) =>
    windows
      .find((w) => w.d === decade)!
      .pool.filter((c) => c.role === "bat")
      .find((c) => c.name === name && c.positions.includes("C"))!.tendencies
      .catcher!;
  assert.ok(catcher(1970, "Johnny Bench").caughtOdds > 1.2);
  assert.ok(catcher(1990, "Ivan Rodriguez").caughtOdds > 1.5);
  for (const { pool } of windows)
    for (const card of pool)
      if (card.role === "bat" && card.positions.includes("C"))
        assert.ok(card.tendencies.catcher?.receiving, card.name);
});

test("part-time catchers rate below regulars", () => {
  const rated = windows
    .find((w) => w.d === 2010)!
    .pool.flatMap((c) =>
      c.role === "bat" && c.positions.includes("C")
        ? [c.tendencies.catcher!]
        : [],
    );
  const average = (rows: typeof rated, field: "BB" | "passes") =>
    rows.reduce((sum, r) => sum + r.receiving![field], 0) / rows.length;
  const novices = rated.filter((r) => r.receiving!.starts < 20);
  const regulars = rated.filter((r) => r.receiving!.starts > 300);
  assert.ok(novices.length && regulars.length);
  assert.ok(average(novices, "passes") > average(regulars, "passes") + 0.15);
  assert.ok(average(novices, "BB") > average(regulars, "BB"));
  assert.ok(novices.every((r) => r.caughtOdds < 0.9));
});

test("partial strikeout records do not make Brown a near-zero strikeout hitter", () => {
  for (const decade of [1930, 1940]) {
    const card = windows
      .find((w) => w.d === decade)!
      .pool.find(
        (c) =>
          c.team === "KCM" && c.name === "Willard Brown" && c.role === "bat",
      )!;
    assert.ok(card.totals[2] / card.pa < 0.02);
    assert.ok(card.factors.K > 0.5);
  }
});

test("both Brown cards use the exact recorded opportunities", () => {
  for (const [decade, pa, tracked, walks, homers] of [
    [1930, 586, 30, 576, 567],
    [1940, 1133, 105, 1115, 1112],
  ]) {
    const rows = history.filter(
      (r) =>
        r.name === "Willard Brown" &&
        r.team === "KCM" &&
        r.role === "bat" &&
        Math.floor(r.year / 10) * 10 === decade,
    );
    assert.equal(
      rows.reduce((n, r) => n + r.pa, 0),
      pa,
    );
    assert.equal(
      rows.reduce((n, r) => n + r.trackedStrikeoutPA!, 0),
      tracked,
    );
    assert.equal(
      rows.reduce((n, r) => n + (r.coverage?.walkPA ?? r.pa), 0),
      walks,
    );
    assert.equal(
      rows.reduce((n, r) => n + (r.coverage?.homerPA ?? r.pa), 0),
      homers,
    );
  }
});

test("speed ratings separate runners in every kind of decade", () => {
  const speed = (decade: number, name: string) =>
    windows
      .find((w) => w.d === decade)!
      .pool.filter((c) => c.role === "bat")
      .find((c) => c.name === name)!.tendencies.speed!;
  assert.ok(speed(1950, "Willie Mays").rating > 0.6);
  assert.ok(speed(1950, "Ted Williams").rating < -0.4);
  assert.ok(speed(2010, "Billy Hamilton").rating > 0.6);
  assert.ok(speed(2010, "Billy Butler").rating < -0.6);
  // The 1970s and 1990s have no play-by-play.
  assert.ok(speed(1970, "Lou Brock").rating > 0.4);
  assert.ok(speed(1990, "Cecil Fielder").rating < -0.6);
  assert.equal(speed(1990, "Cecil Fielder").chances, 0);
});
