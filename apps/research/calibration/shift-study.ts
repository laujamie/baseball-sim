/**
 * Compare non-bunt grounders for returning hitters around the 2023 shift
 * restrictions, with 2018 as a placebo.
 *
 * The information used here was obtained free of charge from and is copyrighted
 * by Retrosheet. Interested parties may contact Retrosheet at
 * "www.retrosheet.org".
 */
import {
  getOrAdd,
  round,
  runParallel,
  sum,
  yearsBetween,
} from "@eras/data/import";
import { type Grounders, readGrounders } from "./grounders.ts";

const boundaries = [2018, 2023];
const minimumGrounders = 100;

type Hitter = {
  hand: Grounders["hand"];
  located: number;
  pulled: number;
  before: number;
  beforeSingles: number;
  after: number;
  afterSingles: number;
};

/**
 * Measure pull tendencies in the first three years, then singles in the two
 * years on either side of the boundary.
 */
function followHitters(boundary: number) {
  const hitters = new Map<string, Hitter>();
  for (const year of yearsBetween(boundary - 5, boundary + 1)) {
    for (const [key, season] of seasons.get(year)!) {
      const hitter = getOrAdd(hitters, key, () => ({
        hand: season.hand,
        located: 0,
        pulled: 0,
        before: 0,
        beforeSingles: 0,
        after: 0,
        afterSingles: 0,
      }));
      if (year < boundary - 2) {
        hitter.located += season.located;
        hitter.pulled += season.pulled;
      } else if (year < boundary) {
        hitter.before += season.total;
        hitter.beforeSingles += season.singles;
      } else {
        hitter.after += season.total;
        hitter.afterSingles += season.singles;
      }
    }
  }
  return [...hitters.values()].filter(
    ({ located, before, after }) =>
      Math.min(located, before, after) >= minimumGrounders,
  );
}

function compare(boundary: number) {
  console.log("First year after boundary", boundary);
  const eligible = followHitters(boundary);
  for (const hand of ["L", "R"] as const) {
    const hitters = eligible.filter((hitter) => hitter.hand === hand);
    const pullShare = (hitter: Hitter) => hitter.pulled / hitter.located;
    const cutoff = median(hitters.map(pullShare));
    console.log(hand, "median pull share", round(cutoff, 3));
    const change = (hitter: Hitter) =>
      hitter.afterSingles / hitter.after - hitter.beforeSingles / hitter.before;
    const lower = hitters.filter((h) => pullShare(h) < cutoff).map(change);
    const higher = hitters.filter((h) => pullShare(h) >= cutoff).map(change);
    for (const [label, changes] of [
      ["Lower", lower],
      ["Higher", higher],
    ] as const)
      console.log(
        label,
        changes.length,
        "change (pp)",
        round(100 * mean(changes), 2),
      );
    const difference = mean(higher) - mean(lower);
    const error = Math.sqrt(
      variance(lower) / lower.length + variance(higher) / higher.length,
    );
    console.log(
      "Difference (pp)",
      round(100 * difference, 2),
      "SE",
      round(100 * error, 2),
    );
  }
}

function mean(values: number[]) {
  return sum(values) / values.length;
}

function variance(values: number[]) {
  const center = mean(values);
  return (
    sum(values.map((value) => (value - center) ** 2)) / (values.length - 1)
  );
}

function median(values: number[]) {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

const years = [
  ...new Set(boundaries.flatMap((b) => yearsBetween(b - 5, b + 1))),
];
const totals = await Promise.all(
  runParallel(new URL("grounders.ts", import.meta.url), readGrounders, years),
);
const seasons = new Map(years.map((year, i) => [year, totals[i]]));
boundaries.forEach(compare);
