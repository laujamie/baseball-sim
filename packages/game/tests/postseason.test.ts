import assert from "node:assert/strict";
import test from "node:test";
import { members } from "@eras/data";
import { races } from "../src/season/postseason.ts";

function standings(wins: Record<string, number>, played: number) {
  return members(2026)
    .map((name) => {
      const w = wins[name] ?? 70;
      return {
        name,
        w,
        l: played - w,
        opponents: {} as Record<string, number>,
      };
    })
    .sort((a, b) => b.w - a.w);
}

test("division titles break ties head to head and take priority over wild cards", () => {
  const clubs = standings(
    { BOS: 100, NYY: 100, TOR: 98, BAL: 97, TBR: 96, MIN: 85, SEA: 81 },
    162,
  );
  clubs.find((c) => c.name === "NYY")!.opponents.BOS = 4;
  clubs.find((c) => c.name === "BOS")!.opponents.NYY = 2;
  const [al] = races(clubs);
  assert.deepEqual(al.seeds, ["NYY", "MIN", "SEA", "BOS", "TOR", "BAL"]);
  assert.equal(al.wild[3].name, "TBR");
  assert.equal(al.wild[3].status, "Eliminated");
  assert.equal(al.wild[3].gb, 1);
  assert.equal(al.divisions[0].rows[0].status, "Bye");
});

test("clinching accounts for both qualification paths and keeps ties alive", () => {
  const clubs = standings(
    { NYY: 101, BOS: 95, TOR: 90, BAL: 89, TBR: 87, MIN: 89, SEA: 88 },
    160,
  );
  const [al] = races(clubs);
  const east = al.divisions[0].rows;
  assert.equal(east[0].status, "Division");
  assert.equal(east[1].status, "Clinched");
  assert.equal(east[4].elimination, 1);
  assert.equal(east[4].status, "");
  const rays = clubs.find((c) => c.name === "TBR")!;
  rays.l++;
  assert.equal(races(clubs)[0].divisions[0].rows[4].status, "Eliminated");
});

test("the revised 1981 split season rewards a sweep and uses the second-half runner-up", () => {
  const standings = [
    ["A", 40, 35],
    ["B", 38, 20],
    ["C", 15, 30],
    ["D", 30, 20],
    ["E", 24, 31],
    ["F", 29, 29],
  ] as const;
  const clubs = standings.map(([name, a, b]) => ({
    name,
    w: a + b,
    l: 100 - a - b,
    total: 100,
    first: { w: a, l: 50 - a },
    opponents: {},
  }));
  const [league] = races(
    clubs,
    { "NL East": ["A", "B", "C"], "NL West": ["D", "E", "F"] },
    1981,
  );
  assert.deepEqual(league.seeds, ["A", "C", "D", "E"]);
  assert.deepEqual(league.sweeps, ["A"]);
});

test("unequal schedules rank by percentage even when the leader has fewer wins", () => {
  const clubs = [
    { name: "A", w: 30, l: 28, total: 58, opponents: {} },
    { name: "B", w: 31, l: 29, total: 60, opponents: {} },
  ];
  assert.deepEqual(races(clubs, { NL: ["A", "B"] }, 1961)[0].seeds, ["A"]);
});
