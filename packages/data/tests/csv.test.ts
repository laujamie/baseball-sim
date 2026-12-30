import test from "node:test";
import assert from "node:assert/strict";
import { readCsv, selectColumns } from "../src/import/csv.ts";

function read(text: string, ...names: string[]) {
  const columns = selectColumns(...names);
  return Array.from(readCsv(Buffer.from(text), columns), (row) =>
    names.map((name) => row.text(columns[name])),
  );
}

test("selected columns are read in any order past a byte-order mark", () => {
  const text = "\ufeffa,b,c\r\n1,2,3\r\n4,,\r\n";
  assert.deepEqual(read(text, "c", "a"), [
    ["3", "1"],
    ["", "4"],
  ]);
  assert.deepEqual(read("a,b\n1,2", "b"), [["2"]]);
});

test("quoted fields can contain commas, line breaks and quotes", () => {
  const text = 'a,b,c\n1,"x,y",3\n"p\nq",,""\n5,"said ""hi""",7\n8,9,10\n';
  assert.deepEqual(read(text, "a", "b", "c"), [
    ["1", "x,y", "3"],
    ["p\nq", "", ""],
    ["5", 'said "hi"', "7"],
    ["8", "9", "10"],
  ]);
});

test("damaged files are rejected", () => {
  assert.throws(() => read("a\n1\n", "b"), /Missing column b/);
  assert.throws(() => read("a,b\n1\n", "b"), /Short record/);
  assert.throws(() => read('a,b\n1,"2\n', "b"), /Unclosed quote/);
});

test("numbers treat blanks as zero and reject other text", () => {
  const columns = selectColumns("n");
  const values = (text: string) =>
    Array.from(readCsv(Buffer.from(text), columns), (row) =>
      row.integerOrZero(columns.n),
    );
  assert.deepEqual(values("n,x\n12,\n,\n-3,\n"), [12, 0, -3]);
  assert.throws(() => values("n\n?\n"), /Expected a number, found \?/);
});
