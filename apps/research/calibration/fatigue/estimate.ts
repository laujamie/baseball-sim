import { sum } from "@eras/data/import";
import { addMatrices, invertByGaussJordan, multiply } from "../matrix.ts";
import {
  byRole,
  laterWorkloadBandStarts,
  metrics,
  repeatMeetingGroups,
} from "./study.ts";
import type { CrossProductsByPitcher, Season } from "./summarize.ts";

type PercentagePointsByContrastAndMetric = number[][];
export type Fit = {
  pp: PercentagePointsByContrastAndMetric;
  ci95_half_width: PercentagePointsByContrastAndMetric;
};
export type Estimates = {
  bins: string[];
  n: number[];
  raw_pct: number[][];
  contrasts: string[];
  adjusted: Fit;
  same_bf: Fit;
};

export function estimateEffects(seasons: Season[]) {
  return byRole((role): Estimates => {
    const summaries = seasons.map((season) => season[role]);
    const bins = bandLabels(laterWorkloadBandStarts[role]);
    const n = bins.map((_, band) =>
      sum(summaries.map((s) => s.appearancesByBand[band])),
    );
    const contrasts = [
      ...bins.slice(1),
      ...repeatMeetingGroups.map((group) => group + " meeting"),
    ];
    return {
      bins,
      n,
      raw_pct: bins.map((_, band) =>
        metrics.map(
          (_, m) =>
            (100 * sum(summaries.map((s) => s.outcomesByBand[band][m]))) /
            n[band],
        ),
      ),
      contrasts,
      adjusted: fitLeastSquaresClusteredByPitcher(
        summaries.map((s) => s.adjusted),
        contrasts.length,
      ),
      same_bf: fitLeastSquaresClusteredByPitcher(
        summaries.map((s) => s.adjustedForHittersFaced),
        contrasts.length,
      ),
    };
  });
}

function bandLabels(cuts: number[]) {
  const starts = [0, ...cuts];
  return starts.map((start, i) =>
    i < cuts.length ? `${start}–${cuts[i] - 1}` : `${start}+`,
  );
}

function fitLeastSquaresClusteredByPitcher(
  seasons: CrossProductsByPitcher[],
  contrasts: number,
): Fit {
  const pitchers = poolByPitcher(seasons, contrasts + metrics.length);
  const total = pitchers.reduce(addMatrices);
  const inverse = invertByGaussJordan(
    total.map((row) => row.slice(0, contrasts)),
  );
  const beta = multiply(
    inverse,
    total.map((row) => row.slice(contrasts)),
  );

  const squared = beta.map((row) => row.map(() => 0));
  for (const products of pitchers) {
    const residualProducts = products.map((row) =>
      metrics.map(
        (_, m) =>
          row[contrasts + m] - sum(beta.map((effect, k) => row[k] * effect[m])),
      ),
    );
    const influences = multiply(inverse, residualProducts);
    influences.forEach((row, i) => {
      row.forEach((influence, m) => {
        squared[i][m] += influence ** 2;
      });
    });
  }
  return {
    pp: beta.map((row) => row.map((effect) => 100 * effect)),
    ci95_half_width: squared.map((row) => row.map((v) => 196 * Math.sqrt(v))),
  };
}

function poolByPitcher(seasons: CrossProductsByPitcher[], width: number) {
  const pooled = new Map<number, Float64Array>();
  for (const { pitchers, sumsByPitcherRegressorAndColumn: sums } of seasons) {
    const size = sums.length / pitchers.length;
    pitchers.forEach((pitcher, p) => {
      const season = sums.subarray(p * size, (p + 1) * size);
      const career = pooled.get(pitcher);
      if (career) season.forEach((value, i) => (career[i] += value));
      else pooled.set(pitcher, season.slice());
    });
  }
  return Array.from(pooled.values(), (products) =>
    Array.from({ length: products.length / width }, (_, i) =>
      Array.from(products.subarray(i * width, (i + 1) * width)),
    ),
  );
}
