// Recorded facts. Run with pnpm test:real after importing the Retrosheet data.
import { cardStats } from "@eras/game";
import test from "node:test";
import assert from "node:assert/strict";
import { gameData } from "@eras/data/windows";

const { windows } = gameData();
const [now, then] = windows;

test("early stars have cards for their own clubs", () => {
  const first = windows.at(-1)!;
  assert.ok(first.pool.some((c) => c.name === "Cy Young" && c.team === "CL4"));
  assert.ok(
    windows
      .find((w) => w.d === 1920)!
      .pool.some((c) => c.name === "Babe Ruth" && c.team === "NYY"),
  );
});

test("season clubs keep their recorded opening lineup", () => {
  const dodgers = windows[0].seasons[2024].LAD;
  const [starter, ...order] = dodgers.starts[0];
  assert.equal(dodgers.starters[starter].name, "Tyler Glasnow");
  assert.deepEqual(
    order.slice(0, 3).map((i) => dodgers.hitters[i].name),
    ["Mookie Betts", "Shohei Ohtani", "Freddie Freeman"],
  );
});

test("historical splits match recorded OPS", () => {
  const ruf = windows[0].pool.find(
    (c) => c.name === "Darin Ruf" && c.team === "SFG",
  )!;
  assert.equal(cardStats(ruf, windows[0], true, "L").OPS.toFixed(3), "0.925");
  assert.equal(cardStats(ruf, windows[0], true, "R").OPS.toFixed(3), "0.709");
});

test("home run rates use recorded plate appearances", () => {
  const judge = then.pool.find((c) => c.name === "Aaron Judge")!;
  assert.ok(
    Math.abs(cardStats(judge, now, true)["HR/600"] - (110 * 600) / 1718) < 1e-6,
  );
});

test("two-way players have one hitting and one pitching card", () => {
  const both = now.pool.filter(
    (c) => c.name === "Shohei Ohtani" && c.team === "LAA",
  );
  assert.equal(both.length, 2);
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
