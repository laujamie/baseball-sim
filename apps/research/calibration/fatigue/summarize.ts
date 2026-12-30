import { type AppearanceColumns, extractSeason } from "./extract.ts";
import { FixedEffects, groupRows, type Grouping } from "./fixed-effects.ts";
import {
  byRole,
  laterWorkloadBandStarts,
  metrics,
  repeatMeetingGroups,
  type Role,
  workloadBand,
} from "./study.ts";

export type CrossProductsByPitcher = {
  pitchers: number[];
  sumsByPitcherRegressorAndColumn: Float64Array;
};

export type SeasonSummary = {
  appearancesByBand: number[];
  outcomesByBand: number[][];
  adjusted: CrossProductsByPitcher;
  adjustedForHittersFaced: CrossProductsByPitcher;
  appearancesByPitchCount: number[];
  appearancesByPriorMeetings: number[];
};

export type Season = Record<Role, SeasonSummary>;

export async function readSeasonSummary(year: number): Promise<Season> {
  const appearances = await extractSeason(year);
  return byRole((role) => summarize(role, appearances[role]));
}

function summarize(role: Role, rows: AppearanceColumns): SeasonSummary {
  const laterBands = laterWorkloadBandStarts[role];
  const bandCount = laterBands.length + 1;
  const bands = rows.priorPitches.map((n) => workloadBand(laterBands, n));
  const lastMeetingGroup = repeatMeetingGroups.length;
  const meetings = rows.priorMeetingsInGame.map((n) =>
    Math.min(n, lastMeetingGroup),
  );

  const regressors = [
    ...indicatorsAgainstFirstGroup(bands, bandCount),
    ...indicatorsAgainstFirstGroup(meetings, lastMeetingGroup + 1),
  ];
  const outcomes = metrics.map((metric) => Float64Array.from(rows[metric]));
  const regressorsThenOutcomes = [...regressors, ...outcomes];

  const pitchers = groupRows(rows.pitcher);
  const hitters = groupRows(rows.hitter);
  const [main, other] =
    hitters.sortedValues.length > pitchers.sortedValues.length
      ? [hitters, pitchers]
      : [pitchers, hitters];
  const controls = [
    other,
    groupRows(rows.baseOutState),
    groupRows(rows.sameHand),
  ];
  const hittersFaced = groupRows(rows.priorHitters);
  const effects = new FixedEffects(main, [...controls, hittersFaced]);
  effects.replaceWithResiduals(regressorsThenOutcomes, controls.length);
  const adjusted = crossProducts(pitchers, regressors, regressorsThenOutcomes);
  effects.replaceWithResiduals(regressorsThenOutcomes);
  const adjustedForHittersFaced = crossProducts(
    pitchers,
    regressors,
    regressorsThenOutcomes,
  );

  return {
    appearancesByBand: countValues(bands, bandCount),
    outcomesByBand: totalsByBand(rows, bands, bandCount),
    adjusted,
    adjustedForHittersFaced,
    appearancesByPitchCount: countValues(rows.priorPitches),
    appearancesByPriorMeetings: countValues(meetings, lastMeetingGroup + 1),
  };
}

function indicatorsAgainstFirstGroup(groups: number[], groupCount: number) {
  return Array.from({ length: groupCount - 1 }, (_, i) =>
    Float64Array.from(groups, (group) => (group === i + 1 ? 1 : 0)),
  );
}

function countValues(values: number[], length = 0) {
  const counts = Array<number>(length).fill(0);
  for (const value of values) {
    while (counts.length <= value) counts.push(0);
    counts[value]++;
  }
  return counts;
}

function totalsByBand(
  rows: AppearanceColumns,
  bands: number[],
  bandCount: number,
) {
  const totals = Array.from({ length: bandCount }, () => metrics.map(() => 0));
  metrics.forEach((metric, m) => {
    rows[metric].forEach((value, row) => {
      totals[bands[row]][m] += value;
    });
  });
  return totals;
}

function crossProducts(
  { sortedValues: pitchers, groupOfRow }: Grouping,
  regressors: Float64Array[],
  columns: Float64Array[],
): CrossProductsByPitcher {
  const perPitcher = regressors.length * columns.length;
  const sums = new Float64Array(pitchers.length * perPitcher);
  regressors.forEach((x, i) => {
    columns.forEach((y, j) => {
      const cell = i * columns.length + j;
      for (let row = 0; row < groupOfRow.length; row++)
        sums[groupOfRow[row] * perPitcher + cell] += x[row] * y[row];
    });
  });
  return { pitchers, sumsByPitcherRegressorAndColumn: sums };
}
