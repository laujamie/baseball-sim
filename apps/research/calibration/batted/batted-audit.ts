/**
 * Forward tests of batted-ball interactions. Fits logistic models on 2004–14,
 * then scores 2015 onward. Every season uses the four before it as history.
 *
 * --mode continuous  Compare how far players depart from average (default)
 * --mode binary      Flag above-average tendencies instead
 * --mode one-side    Exclude hitters seen batting from both sides
 * --mode outs        Use batted outs, as the player cards do
 * --mode swings      Count fouls as contact by pitchers
 *
 * The information used here was obtained free of charge from and is copyrighted
 * by Retrosheet. Interested parties may contact Retrosheet at
 * "www.retrosheet.org".
 */
import { parseArgs } from "node:util";
import {
  addTo,
  firstCompleteYear,
  getOrAdd,
  lastYear,
  runParallel,
  round,
  yearsBetween,
} from "@eras/data/import";
import { readContactSeason } from "./contact.ts";
import { buildFeatures, type Features, type Mode, modes } from "./features.ts";
import {
  fitLogistic,
  type LogisticProblem,
  predict,
  probability,
} from "./logistic.ts";

const lookback = 4;
const firstTestYear = 2015;
const outcomes = ["HR", "non-HR hit"] as const;
type Outcome = (typeof outcomes)[number];
/** The game's coefficients on the fly–ground contrast. */
const gameCoefficients: Record<Outcome, number> = {
  HR: -8.58,
  "non-HR hit": -4.02,
};

function readMode(): Mode {
  const { values } = parseArgs({
    options: { mode: { type: "string", default: "continuous" } },
  });
  const mode = modes.find((name) => name === values.mode);
  if (!mode) throw Error("Expected --mode to be one of " + modes.join(", "));
  return mode;
}

/** Home runs count on all contact. Other hits only count without one. */
function selectRows(features: Features, outcome: Outcome) {
  if (outcome === "HR") return { ...features, outcomes: features.homer };
  const keep = (column: Float64Array) =>
    column.filter((_, row) => features.homer[row] === 0);
  return {
    base: features.base.map(keep),
    candidates: Object.fromEntries(
      Object.entries(features.candidates).map(([name, columns]) => [
        name,
        columns.map(keep),
      ]),
    ),
    outcomes: keep(features.hit),
  };
}

/** Join seasons in shared memory, so every worker can read the same copy. */
function stack(seasons: Float64Array[]) {
  const length = seasons.reduce((total, rows) => total + rows.length, 0);
  const joined = new Float64Array(
    new SharedArrayBuffer(length * Float64Array.BYTES_PER_ELEMENT),
  );
  let offset = 0;
  for (const rows of seasons) {
    joined.set(rows, offset);
    offset += rows.length;
  }
  return joined;
}

/** Fit the baseline alone, then with each candidate added. */
async function fitModels(training: Features[], outcome: Outcome) {
  const seasons = training.map((features) => selectRows(features, outcome));
  const results = stack(seasons.map((season) => season.outcomes));
  const base = seasons[0].base.map((_, i) =>
    stack(seasons.map((season) => season.base[i])),
  );
  const problems = new Map<string, LogisticProblem>([
    ["base", { columns: base, outcomes: results }],
  ]);
  for (const [name, columns] of Object.entries(seasons[0].candidates))
    problems.set(name, {
      columns: [
        ...base,
        ...columns.map((_, i) =>
          stack(seasons.map((season) => season.candidates[name][i])),
        ),
      ],
      outcomes: results,
    });
  const fits = await Promise.all(
    runParallel(new URL("logistic.ts", import.meta.url), fitLogistic, [
      ...problems.values(),
    ]),
  );
  const models = new Map(
    [...problems.keys()].map((name, i) => [name, fits[i]]),
  );
  for (const [name, coefficients] of models)
    if (name !== "base")
      console.log("Fit", outcome, name, coefficients.slice(base.length));
  return models;
}

/** How much better one set of predictions fits than another. */
function compareScores(
  results: Float64Array,
  before: Float64Array,
  after: Float64Array,
) {
  const gain = { logGain: 0, brierGain: 0 };
  results.forEach((result, row) => {
    gain.logGain +=
      logLikelihood(result, after[row]) - logLikelihood(result, before[row]);
    gain.brierGain +=
      (result - probability(before[row])) ** 2 -
      (result - probability(after[row])) ** 2;
  });
  return gain;
}

function logLikelihood(result: number, logOdds: number) {
  const softplus =
    Math.max(0, logOdds) + Math.log1p(Math.exp(-Math.abs(logOdds)));
  return result * logOdds - softplus;
}

const mode = readMode();
const years = yearsBetween(firstCompleteYear, lastYear);
const seasons = await Promise.all(
  runParallel(new URL("contact.ts", import.meta.url), readContactSeason, years),
);
const featuresFor = (year: number) => {
  const i = years.indexOf(year);
  return buildFeatures(
    seasons.slice(i - lookback, i),
    seasons[i].contacts,
    mode,
  );
};

const training = yearsBetween(
  firstCompleteYear + lookback,
  firstTestYear - 1,
).map(featuresFor);
const models = new Map<Outcome, Map<string, number[]>>();
for (const outcome of outcomes) {
  const fitted = await fitModels(training, outcome);
  // Apply the game's coefficient without refitting the baseline.
  if (mode === "outs")
    fitted.set("game", [...fitted.get("base")!, gameCoefficients[outcome]]);
  models.set(outcome, fitted);
}

const totals = new Map<
  string,
  Record<"opportunities" | "improved" | "logGain" | "brierGain", number>
>();
for (const year of yearsBetween(firstTestYear, lastYear)) {
  const features = featuresFor(year);
  if (mode === "outs") features.candidates.game = features.candidates.balance;
  for (const outcome of outcomes) {
    const {
      base,
      candidates,
      outcomes: results,
    } = selectRows(features, outcome);
    const fitted = models.get(outcome)!;
    const baseline = predict(base, fitted.get("base")!);
    for (const [name, columns] of Object.entries(candidates)) {
      const gain = compareScores(
        results,
        baseline,
        predict([...base, ...columns], fitted.get(name)!),
      );
      addTo(
        getOrAdd(totals, `${outcome} ${name}`, () => ({
          opportunities: 0,
          improved: 0,
          logGain: 0,
          brierGain: 0,
        })),
        {
          opportunities: results.length,
          improved: Number(gain.logGain > 0),
          ...gain,
        },
      );
      console.log(
        year,
        outcome,
        name,
        results.length,
        round(gain.logGain, 4),
        round(gain.brierGain, 4),
      );
    }
  }
}
for (const [name, total] of totals) console.log("Total", name, total);
