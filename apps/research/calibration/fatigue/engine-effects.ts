import { roundHalfToEven, sum } from "@eras/data/import";
import type { Estimates } from "./estimate.ts";
import type { Season } from "./summarize.ts";
import {
  byRole,
  laterWorkloadBandStarts,
  metrics,
  repeatMeetingGroups,
  type Role,
  workloadBand,
} from "./study.ts";

const strikeout = metrics.indexOf("K");
const hit = metrics.indexOf("H");
const homer = metrics.indexOf("HR");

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
        addCounts(summaries.map((s) => s.appearancesByPitchCount)),
      ),
      strikeoutByMeeting: strikeoutsByMeeting(
        role,
        estimates[role],
        addCounts(summaries.map((s) => s.appearancesByPriorMeetings)),
      ),
    };
  });
}

function workloadCurve(
  role: Role,
  { adjusted, same_bf }: Estimates,
  appearancesByPitchCount: number[],
) {
  const starts = laterWorkloadBandStarts[role];
  const lastBandWithEnoughData =
    role === "starter" ? starts.length - 1 : starts.length;

  const averageOfBothModels = (band: number, metric: number) =>
    (adjusted.pp[band][metric] / 100 + same_bf.pp[band][metric] / 100) / 2;
  const shifts = (metric: number) =>
    runningMaximum(
      Array.from({ length: lastBandWithEnoughData }, (_, band) =>
        averageOfBothModels(band, metric),
      ),
    );
  const hits = shifts(hit);
  const homers = shifts(homer).map((value, i) => Math.min(value, hits[i]));
  const otherHits = hits.map((value, i) => value - homers[i]);

  const pitchCounts = appearancesByPitchCount.map((_, pitches) => pitches);
  const knots = Array.from(
    { length: lastBandWithEnoughData + 1 },
    (_, band) => {
      const inBand = pitchCounts.filter(
        (n) => workloadBand(starts, n) === band,
      );
      return weightedMean(
        inBand,
        inBand.map((n) => appearancesByPitchCount[n]),
      );
    },
  );
  const center = (values: number[]) => {
    const curve = pitchCounts.map((n) =>
      interpolateWithFlatEnds(n, knots, values),
    );
    return subtract(values, weightedMean(curve, appearancesByPitchCount));
  };
  const nonHR = center([0, ...otherHits]);
  const HR = center([0, ...homers]);
  return knots.map((pitches, i) => ({
    pitches: roundHalfToEven(pitches, 4),
    nonHR: roundHalfToEven(nonHR[i], 8),
    HR: roundHalfToEven(HR[i], 8),
  }));
}

function strikeoutsByMeeting(
  role: Role,
  { adjusted }: Estimates,
  appearancesByPriorMeetings: number[],
) {
  const repeatsWithEnoughData =
    role === "starter"
      ? repeatMeetingGroups.length
      : repeatMeetingGroups.length - 1;
  const firstRepeat = laterWorkloadBandStarts[role].length;
  const shifts = [
    0,
    ...adjusted.pp
      .slice(firstRepeat, firstRepeat + repeatsWithEnoughData)
      .map((row) => row[strikeout] / 100),
  ];
  const weights = [
    ...appearancesByPriorMeetings.slice(0, repeatsWithEnoughData),
    sum(appearancesByPriorMeetings.slice(repeatsWithEnoughData)),
  ];
  return subtract(shifts, weightedMean(shifts, weights)).map((value) =>
    roundHalfToEven(value, 8),
  );
}

function runningMaximum(values: number[]) {
  let highest = 0;
  return values.map((value) => (highest = Math.max(highest, value)));
}

function interpolateWithFlatEnds(x: number, knots: number[], values: number[]) {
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
