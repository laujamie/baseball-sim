import test from "node:test";
import assert from "node:assert/strict";
import { manage, type History } from "@eras/engine";
import { data } from "@eras/data/test-fixture";
import { playoffStaff } from "../src/season/rotation.ts";

test("the spare fifth starter can enter in relief without dropping any bullpen arm", () => {
  const club = Object.values(data.windows[0].legends)[0];
  const fifth = club.rotation[4];
  const history: History = new Map();
  const pitching = playoffStaff(club, history, 10);
  const { team, staff, finish } = manage(
    { ...club, ...pitching, name: "Test" },
    history,
    10,
    42,
  );
  assert.equal(staff.length, 10);
  assert.equal(new Set(staff.map((p) => p.id)).size, 10);
  const index = staff.findIndex((p) => p.id === fifth.id);
  assert.ok(index > 0);
  const lines = staff.map((_, i) => ({
    BF: i === index ? 0 : 5,
    pitches: i === index ? 0 : 30,
    outs: 1,
    R: 0,
    H: 0,
    BB: 0,
  }));
  assert.equal(
    team.selectPitcher!({
      current: 1,
      mustChange: true,
      inning: 10,
      lead: 0,
      runners: 0,
      outs: 1,
      lines,
    }),
    index,
  );
  lines[index].BF = 10;
  lines[index].pitches = 40;
  finish(lines);
  assert.equal(history.get(fifth.id)?.pitches, 40);
  assert.equal(playoffStaff(club, history, 11).bullpen.length, 8);
  assert.equal(club.bullpen.length, 8);
});

test("a needed fifth starter is never also in the pen", () => {
  const club = Object.values(data.windows[0].legends)[0];
  const history: History = new Map(
    club.rotation
      .slice(0, 4)
      .map((p, i) => [p.id, { day: 6 + i, pitches: 90, streak: 1 }]),
  );
  const { starter, bullpen } = playoffStaff(club, history, 10);
  assert.equal(starter, club.rotation[4]);
  assert.equal(bullpen, club.bullpen);
});
