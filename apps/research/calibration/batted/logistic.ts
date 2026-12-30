import { solve } from "../matrix.ts";

export type LogisticProblem = {
  /** Predictors stored by column. */
  columns: Float64Array[];
  outcomes: Float64Array;
};

const maximumSteps = 8;
const tolerance = 1e-7;
/** Rows handled at once, few enough to stay in the processor's cache. */
const blockSize = 1024;

/** Fit a logistic regression with Newton's method. */
export function fitLogistic({ columns, outcomes }: LogisticProblem) {
  const size = columns.length;
  const mean = outcomes.reduce((a, b) => a + b, 0) / outcomes.length;
  const coefficients = columns.map(() => 0);
  // The first column is constant, so start from the overall rate.
  coefficients[0] = Math.log(mean / (1 - mean));
  const weighted = columns.map(() => new Float64Array(blockSize));
  for (let step = 0; step < maximumSteps; step++) {
    const gradient = columns.map(() => 0);
    const information = columns.map(() => Array<number>(size).fill(0));
    for (let start = 0; start < outcomes.length; start += blockSize) {
      const end = Math.min(start + blockSize, outcomes.length);
      const block = columns.map((column) => column.subarray(start, end));
      const rates = predict(block, coefficients).map(probability);
      for (let i = 0; i < size; i++) {
        let slope = 0;
        for (let row = 0; row < rates.length; row++) {
          const rate = rates[row];
          slope += block[i][row] * (outcomes[start + row] - rate);
          weighted[i][row] = block[i][row] * rate * (1 - rate);
        }
        gradient[i] += slope;
        for (let j = 0; j <= i; j++)
          information[i][j] += dot(weighted[i], block[j]);
      }
    }
    for (let i = 0; i < size; i++)
      for (let j = 0; j < i; j++) information[j][i] = information[i][j];
    const change = solve(information, gradient);
    change.forEach((value, i) => (coefficients[i] += value));
    if (Math.max(...change.map(Math.abs)) < tolerance) break;
  }
  return coefficients;
}

/** Log odds for every row. */
export function predict(columns: Float64Array[], coefficients: number[]) {
  const logOdds = new Float64Array(columns[0].length);
  columns.forEach((column, i) => {
    const coefficient = coefficients[i];
    for (let row = 0; row < column.length; row++)
      logOdds[row] += coefficient * column[row];
  });
  return logOdds;
}

export function probability(logOdds: number) {
  return 1 / (1 + Math.exp(-logOdds));
}

/** Multiply matching entries over the length of `b`. */
function dot(a: Float64Array, b: Float64Array) {
  let total = 0;
  for (let i = 0; i < b.length; i++) total += a[i] * b[i];
  return total;
}
