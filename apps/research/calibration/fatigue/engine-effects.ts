import { round, sum } from "@eras/data/import";
import type { Estimates } from "./estimate.ts";
import type { Season } from "./summarize.ts";
import {
  byRole,
  metrics,
  repeatMeetings,
  type Role,
  workloadBand,
  workloadCuts,
} from "./study.ts";

const strikeout = metrics.indexOf("K");
const hit = metrics.indexOf("H");
const homer = metrics.indexOf("HR");

/** Probability shifts for the engine, centered on the mix in player cards. */
export function engineEffects(
  estimates: Record<Role, Estimates>,
  seasons: Season[],
) {
  return byRole((role) => {
    const summaries = seasons.map((season) => season[role]);
    return {
      workload: workloadCurve(
        role,
        estimates[role],
        addCounts(summaries.map((s) => s.pitchCounts)),
      ),
      strikeoutByMeeting: strikeoutsByMeeting(
        role,
        estimates[role],
        addCounts(summaries.map((s) => s.meetings)),
      ),
    };
  });
}

/** `frequencies` counts plate appearances at each prior pitch count. */
function workloadCurve(
  role: Role,
  { adjusted, same_bf }: Estimates,
  frequencies: number[],
) {
  const cuts = workloadCuts[role];
  // Few starters reach the last band, so their curve levels off before it.
  const lastBand = role === "starter" ? cuts.length - 1 : cuts.length;

  // Average both pitch-count specifications to temper the uncertain
  // contribution of extra pitches.
  const shifts = (metric: number) =>
    neverFalling(
      Array.from(
        { length: lastBand },
        (_, i) =>
          (adjusted.pp[i][metric] / 100 + same_bf.pp[i][metric] / 100) / 2,
      ),
    );
  // Split hits into mutually exclusive categories.
  const hits = shifts(hit);
  const homers = shifts(homer).map((value, i) => Math.min(value, hits[i]));
  const otherHits = hits.map((value, i) => value - homers[i]);

  const pitchCounts = frequencies.map((_, pitches) => pitches);
  const knots = Array.from({ length: lastBand + 1 }, (_, band) => {
    const inBand = pitchCounts.filter((n) => workloadBand(cuts, n) === band);
    return weightedMean(
      inBand,
      inBand.map((n) => frequencies[n]),
    );
  });
  const center = (values: number[]) => {
    const curve = pitchCounts.map((n) => interpolate(n, knots, values));
    return subtract(values, weightedMean(curve, frequencies));
  };
  const nonHR = center([0, ...otherHits]);
  const HR = center([0, ...homers]);
  return knots.map((pitches, i) => ({
    pitches: round(pitches, 4),
    nonHR: round(nonHR[i], 8),
    HR: round(HR[i], 8),
  }));
}

function strikeoutsByMeeting(
  role: Role,
  { adjusted }: Estimates,
  frequencies: number[],
) {
  // Hold the reliever estimate at meeting three. Very few relief outings
  // include a fourth matchup with the same hitter.
  const repeats = role === "starter" ? repeatMeetings : repeatMeetings - 1;
  const firstRepeat = workloadCuts[role].length;
  const shifts = [
    0,
    ...adjusted.pp
      .slice(firstRepeat, firstRepeat + repeats)
      .map((row) => row[strikeout] / 100),
  ];
  const weights = [
    ...frequencies.slice(0, repeats),
    sum(frequencies.slice(repeats)),
  ];
  return subtract(shifts, weightedMean(shifts, weights)).map((value) =>
    round(value, 8),
  );
}

/** Ignore reversals in the sparse tail rather than rewarding overuse. */
function neverFalling(values: number[]) {
  let highest = 0;
  return values.map((value) => (highest = Math.max(highest, value)));
}

/** Follow straight lines between knots and stay level beyond either end. */
function interpolate(x: number, knots: number[], values: number[]) {
  const next = knots.findIndex((knot) => knot >= x);
  if (next === 0) return values[0];
  if (next < 0) return values[values.length - 1];
  const previous = next - 1;
  const progress = (x - knots[previous]) / (knots[next] - knots[previous]);
  return values[previous] + progress * (values[next] - values[previous]);
}

function weightedMean(values: number[], weights: number[]) {
  return sum(values.map((value, i) => value * weights[i])) / sum(weights);
}

function addCounts(seasons: number[][]) {
  const length = Math.max(...seasons.map((counts) => counts.length));
  return Array.from({ length }, (_, i) =>
    sum(seasons.map((counts) => counts[i] ?? 0)),
  );
}

function subtract(values: number[], amount: number) {
  return values.map((value) => value - amount);
}
