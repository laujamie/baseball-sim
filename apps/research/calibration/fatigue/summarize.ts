import { type Appearances, extractSeason } from "./extract.ts";
import { FixedEffects, groupRows, type Grouping } from "./fixed-effects.ts";
import {
  byRole,
  metrics,
  repeatMeetings,
  type Role,
  workloadBand,
  workloadCuts,
} from "./study.ts";

/**
 * For each pitcher, the sum of regressor × column over that pitcher's rows. The
 * columns are the regressors followed by the outcomes. Keeping pitchers apart
 * lets the final fit cluster its uncertainty by pitcher.
 */
export type CrossProducts = {
  pitchers: number[];
  /** Indexed by pitcher, then regressor, then column. */
  sums: Float64Array;
};

export type SeasonSummary = {
  /** Plate appearances in each workload band. */
  appearances: number[];
  /** Outcome totals by band, then metric. */
  outcomes: number[][];
  adjusted: CrossProducts;
  /** Also holds the number of hitters already faced constant. */
  sameHittersFaced: CrossProducts;
  /** Appearances by the pitcher's exact prior pitch count. */
  pitchCounts: number[];
  /** Appearances by prior meetings, with the last entry open-ended. */
  meetings: number[];
};

export type Season = Record<Role, SeasonSummary>;

export async function readSeasonSummary(year: number): Promise<Season> {
  const appearances = await extractSeason(year);
  return byRole((role) => summarize(role, appearances[role]));
}

function summarize(role: Role, rows: Appearances): SeasonSummary {
  const cuts = workloadCuts[role];
  const bands = rows.priorPitches.map((n) => workloadBand(cuts, n));
  const meetings = rows.priorMeetings.map((n) => Math.min(n, repeatMeetings));

  // The first band and first meeting are the reference groups.
  const regressors = [
    ...cuts.map((_, i) => indicator(bands, i + 1)),
    ...Array.from({ length: repeatMeetings }, (_, i) =>
      indicator(meetings, i + 1),
    ),
  ];
  const outcomes = metrics.map((metric) => Float64Array.from(rows[metric]));
  const columns = [...regressors, ...outcomes];

  const pitchers = groupRows(rows.pitcher);
  const hitters = groupRows(rows.hitter);
  const [main, other] =
    hitters.values.length > pitchers.values.length
      ? [hitters, pitchers]
      : [pitchers, hitters];
  // Hitters faced goes last so the main model can leave it out.
  const controls = [
    other,
    groupRows(rows.baseOutState),
    groupRows(rows.sameHand),
    groupRows(rows.priorHitters),
  ];
  const effects = new FixedEffects(main, controls);
  effects.residualize(columns, controls.length - 1);
  const adjusted = crossProducts(pitchers, regressors, columns);
  effects.residualize(columns);
  const sameHittersFaced = crossProducts(pitchers, regressors, columns);

  return {
    appearances: countValues(bands, cuts.length + 1),
    outcomes: totalsByBand(rows, bands, cuts.length + 1),
    adjusted,
    sameHittersFaced,
    pitchCounts: countValues(rows.priorPitches),
    meetings: countValues(meetings, repeatMeetings + 1),
  };
}

function indicator(values: number[], target: number) {
  return Float64Array.from(values, (value) => (value === target ? 1 : 0));
}

function countValues(values: number[], length = 0) {
  const counts = Array<number>(length).fill(0);
  for (const value of values) {
    while (counts.length <= value) counts.push(0);
    counts[value]++;
  }
  return counts;
}

function totalsByBand(rows: Appearances, bands: number[], bandCount: number) {
  const totals = Array.from({ length: bandCount }, () => metrics.map(() => 0));
  metrics.forEach((metric, m) => {
    rows[metric].forEach((value, row) => {
      totals[bands[row]][m] += value;
    });
  });
  return totals;
}

function crossProducts(
  { values: pitchers, groups }: Grouping,
  regressors: Float64Array[],
  columns: Float64Array[],
): CrossProducts {
  const perPitcher = regressors.length * columns.length;
  const sums = new Float64Array(pitchers.length * perPitcher);
  regressors.forEach((x, i) => {
    columns.forEach((y, j) => {
      const cell = i * columns.length + j;
      for (let row = 0; row < groups.length; row++)
        sums[groups[row] * perPitcher + cell] += x[row] * y[row];
    });
  });
  return { pitchers, sums };
}
