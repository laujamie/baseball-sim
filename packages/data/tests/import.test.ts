import test from "node:test";
import assert from "node:assert/strict";
import { fetchArchive } from "../src/import/download.ts";
import { roundHalfToEven } from "../src/import/numbers.ts";
import { decodePitches } from "../src/import/pitch-sequences.ts";
import { playerId } from "../src/import/players.ts";

test("CI never downloads archives", (t) => {
  const { CI } = process.env;
  t.after(() => {
    if (CI === undefined) delete process.env.CI;
    else process.env.CI = CI;
  });
  process.env.CI = "true";
  const unreachable = "http://127.0.0.1:9/2025.zip";
  const discarded = new URL("file:///dev/null");
  assert.throws(() => fetchArchive(unreachable, discarded), /in CI/);
});

test("exact ties roundHalfToEven to the even digit", () => {
  assert.equal(roundHalfToEven(38.5), 38);
  assert.equal(roundHalfToEven(115.5), 116);
  assert.equal(roundHalfToEven(0.125, 2), 0.12);
  assert.equal(roundHalfToEven(0.375, 2), 0.38);
  assert.equal(roundHalfToEven(-0.125, 2), -0.12);
  const storedJustBelowTie = { low: 1.005, high: 2.675 };
  assert.equal(roundHalfToEven(storedJustBelowTie.low, 2), 1);
  assert.equal(roundHalfToEven(storedJustBelowTie.high, 2), 2.67);
  assert.equal(roundHalfToEven(1.2345678, 4), 1.2346);
});

test("player codes become distinct safe integers", () => {
  assert.equal(playerId("00000001"), 1);
  assert.equal(playerId("00000010"), 37);
  assert.ok(Number.isSafeInteger(playerId("--------")));
  assert.throws(() => playerId("short"), /Invalid player code/);
  assert.throws(() => playerId("ABCDE001"), /Invalid player code/);
});

test("pitch sequences replay the count", () => {
  assert.deepEqual(decodePitches("BCFFX"), [
    { count: 0, pitch: "B" },
    { count: 3, pitch: "C" },
    { count: 4, pitch: "F" },
    { count: 5, pitch: "F" },
    { count: 5, pitch: "X" },
  ]);
});

test("pickoffs and markers are not pitches", () => {
  assert.equal(decodePitches("1B+2B.*BB")?.length, 4);
});

test("a foul bunt ends the appearance only with two strikes", () => {
  assert.equal(decodePitches("CCL")?.at(-1)?.pitch, "S");
  assert.equal(decodePitches("CL"), undefined);
});

test("unknown, unfinished and overlong sequences are skipped", () => {
  for (const sequence of ["", "BC", "BU", "BBBBX", "XB"])
    assert.equal(decodePitches(sequence), undefined, sequence);
});
