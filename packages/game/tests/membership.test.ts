import assert from "node:assert/strict";
import test from "node:test";
import { alignment, members, schedule, seasonCode } from "@eras/data";
import { races } from "../src/season/postseason.ts";

test("membership follows contraction, expansion, relocations and league switches", () => {
  for (const [year, count] of [
    [1899, 12],
    [1900, 8],
    [1901, 16],
    [1960, 16],
    [1961, 18],
    [1962, 20],
    [1969, 24],
    [1977, 26],
    [1993, 28],
    [1998, 30],
  ]) {
    assert.equal(members(year).length, count);
  }
  assert.deepEqual(Object.keys(alignment(1900)), ["NL"]);
  assert.ok(alignment(1895).NL.includes("CL4"));
  assert.ok(alignment(1957).NL.includes("BRO"));
  assert.ok(alignment(1958).NL.includes("LAD"));
  assert.ok(alignment(1969)["AL West"].includes("SEP"));
  assert.ok(alignment(1972)["AL East"].includes("MIL"));
  assert.ok(alignment(1997)["AL Central"].includes("MIL"));
  assert.ok(alignment(1998)["NL Central"].includes("MIL"));
  assert.ok(alignment(2004)["NL East"].includes("MON"));
  assert.ok(alignment(2005)["NL East"].includes("WSN"));
  assert.ok(alignment(2012)["NL Central"].includes("HOU"));
  assert.ok(alignment(2013)["AL West"].includes("HOU"));
});
test("every year has unique clubs, balanced synthetic schedules and valid playoff seeds", () => {
  for (let year = 1895; year <= 2026; year++) {
    const codes = members(year).map((c) => seasonCode(c, year));
    const divisions = alignment(year);
    assert.equal(new Set(codes).size, codes.length);
    assert.deepEqual(Object.values(divisions).flat().sort(), [...codes].sort());
    const games = schedule(codes);
    const home = new Map(codes.map((c) => [c, 0]));
    const days = new Map<number, Set<string>>();
    for (const { day, away, home: host } of games) {
      const playing = days.get(day) ?? new Set<string>();
      assert.ok(!playing.has(away) && !playing.has(host) && away !== host);
      playing.add(away);
      playing.add(host);
      days.set(day, playing);
      home.set(host, home.get(host)! + 1);
    }
    assert.equal(days.size, 162);
    for (const clubs of days.values()) assert.equal(clubs.size, codes.length);
    for (const n of home.values()) assert.equal(n, 81);
    const standings = codes.map((name) => ({
      name,
      w: 81,
      l: 81,
      opponents: {},
    }));
    for (const race of races(standings, divisions, year)) {
      function qualifiers() {
        if (year <= 1897 || year === 1900) return 2;
        if (year < 1903 || year === 1904 || year === 1994) return 0;
        if (year < 1969) return 1;
        if (year === 1981) return 4;
        if (year < 1995) return 2;
        if (year < 2012) return 4;
        if (year === 2020) return 8;
        return year < 2022 ? 5 : 6;
      }
      assert.equal(new Set(race.seeds).size, qualifiers(), String(year));
    }
  }
});
