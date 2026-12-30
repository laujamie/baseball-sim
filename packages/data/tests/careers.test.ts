import test from "node:test";
import assert from "node:assert/strict";
import {
  careerFactors,
  careerGrade,
  type ManagerSeason,
} from "../src/import/careers.ts";

function season(
  year: number,
  club: string,
  wins: number,
  winsExpectedFromRoster: number,
  clubWinRateYearBefore: number,
): ManagerSeason {
  return {
    year,
    club,
    wins,
    decisions: 162,
    winsExpectedFromRoster,
    clubWinRateYearBefore,
  };
}
const none = new Map<number, number>();

test("early rebuilding losses are eased and one season's deficit is capped", () => {
  const history = [0, 1, 2].map((year) => season(year, "A", 60, 80, 0.4));
  assert.ok(Math.abs(careerFactors(history, none).results + 0.8) < 1e-7);
  assert.equal(
    careerFactors([season(1, "A", 60, 80, 0.5)], none).results,
    -2 / 3,
  );
});

test("improvement uses the inherited record and resets after a gap", () => {
  const first = season(1, "A", 65, 65, 0.4);
  const second = season(2, "A", 90, 90, 0.4);
  assert.ok(careerFactors([first, second], none).improvement > 0);
  assert.equal(
    careerFactors([first, { ...second, year: 4 }], none).improvement,
    0,
  );
});

test("a title and peak survive a losing final season", () => {
  const history = [0, 1, 2, 3, 4].map((year) => season(year, "A", 95, 90, 0.4));
  const extended = [...history, season(5, "A", 60, 70, 0.6)];
  const title = new Map([[3, 5]]);
  const pennant = new Map([[3, 4]]);
  assert.equal(
    careerFactors(history, none).peak,
    careerFactors(extended, none).peak,
  );
  assert.ok(
    careerFactors(extended, title).postseason >
      careerFactors(extended, pennant).postseason,
  );
  assert.equal(careerGrade(extended, title), "A");
});

test("winning at several clubs helps and stronger rosters raise the bar", () => {
  const first = season(1, "A", 90, 90, 0.5);
  const same = careerFactors([first, season(2, "A", 90, 90, 0.5)], none);
  const other = careerFactors([first, season(2, "B", 90, 98, 0.5)], none);
  assert.ok(other.longevity > same.longevity);
  assert.ok(other.results < same.results);
  assert.ok(other.postseason < same.postseason);
});

test("a weaker roster avoids a penalty without earning improvement", () => {
  const first = season(1, "A", 95, 95, 0.6);
  for (const wins of [60, 70])
    assert.equal(
      careerFactors([first, season(2, "A", wins, 60, 0.59)], none).improvement,
      0,
    );
  assert.ok(
    careerFactors([first, season(2, "A", 55, 60, 0.59)], none).improvement < 0,
  );
});

test("a strong title run still needs elite results for an A", () => {
  for (const [wins, grade] of [
    [91, "B"],
    [92, "A"],
  ] as const) {
    const history = [0, 1, 2, 3, 4].map((year) =>
      season(year, "A", wins, 90, 0.4),
    );
    assert.equal(careerGrade(history, new Map([[3, 5]])), grade);
  }
});
