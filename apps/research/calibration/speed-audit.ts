/**
 * Check speed ratings on seasons they have not seen. Rate each runner from the
 * odd or even seasons of a decade and predict the others, then measure what
 * speed is worth in simulated runs.
 *
 * The information used here was obtained free of charge from and is copyrighted
 * by Retrosheet. Interested parties may contact Retrosheet at
 * "www.retrosheet.org".
 */
import {
  type AdvanceComparison,
  type AdvanceKind,
  advancementYears,
  compareAdvances,
  decadeOf,
  getOrAdd,
  poolAdvances,
  readAdvancementSeason,
  readSource,
  restoreCoverage,
  runParallel,
  speedSigns,
} from "@eras/data/import";
import { speedRating } from "@eras/data/speed";
import { speedEffects } from "@eras/engine";
import { speedValue } from "./speed-value.ts";

const kinds = Object.keys(speedEffects) as AdvanceKind[];
const valueDecades = [1910, 1950, 2000, 2020];
/** Recorded chances that make a runner a regular. */
const regularChances = 60;
const groups = 5;

const values = runParallel(
  new URL("speed-value.ts", import.meta.url),
  speedValue,
  valueDecades,
);
const seasons = await Promise.all(
  runParallel(
    new URL(
      "../../../packages/data/src/import/advancement-season.ts",
      import.meta.url,
    ),
    readAdvancementSeason,
    advancementYears,
  ),
);

type Prediction = AdvanceComparison & { rating: number; regular: boolean };
const predictions = new Map<number, Prediction[]>();
for (const decade of new Set(advancementYears.map(decadeOf))) {
  const input = readSource(`${decade}s`);
  restoreCoverage(input, decade);
  const signs = speedSigns(input);
  const halves = [0, 1].map((parity) =>
    advancementYears.flatMap((year, i) =>
      decadeOf(year) === decade && year % 2 === parity
        ? compareAdvances(seasons[i])
        : [],
    ),
  );
  const rows = getOrAdd(predictions, decade, (): Prediction[] => []);
  for (const [half, comparisons] of halves.entries()) {
    const records = poolAdvances(halves[1 - half]);
    for (const comparison of comparisons) {
      const { player } = comparison;
      const record = records.get(player);
      rows.push({
        ...comparison,
        rating: speedRating(
          signs.get(player) ?? 0,
          record ?? { surplus: 0, variance: 0 },
        ),
        regular: (record?.chances ?? 0) >= regularChances,
      });
    }
  }
}

const odds = (rate: number) => rate / (1 - rate);
function predict({ leagueRate, rating }: Prediction, scale: number) {
  const adjusted = odds(leagueRate) * Math.exp(scale * rating);
  return adjusted / (1 + adjusted);
}

/** The effect that fits best, and how much better it predicts than the league. */
function fitEffect(rows: Prediction[]) {
  let effect = 0;
  let variance = 0;
  for (let step = 0; step < 8; step++) {
    let slope = 0;
    variance = 0;
    for (const row of rows) {
      const rate = predict(row, effect);
      slope += row.rating * (row.taken - row.chances * rate);
      variance += row.rating ** 2 * row.chances * rate * (1 - rate);
    }
    effect += slope / variance;
  }
  return { effect, error: 1 / Math.sqrt(variance) };
}

function gain(rows: Prediction[]) {
  let total = 0;
  let chances = 0;
  for (const row of rows) {
    const rate = predict(row, speedEffects[row.kind]);
    total +=
      row.taken * Math.log(rate / row.leagueRate) +
      (row.chances - row.taken) * Math.log((1 - rate) / (1 - row.leagueRate));
    chances += row.chances;
  }
  return (1000 * total) / chances;
}

const percent = (rate: number) => (100 * rate).toFixed(1) + "%";
const all = [...predictions.values()].flat();
console.log("Fitted effect, engine effect and gain in log loss per 1,000");
for (const kind of kinds) {
  const rows = all.filter((row) => row.kind === kind);
  const { effect, error } = fitEffect(rows);
  console.log(
    kind.padEnd(16),
    `${effect.toFixed(2)} (SE ${error.toFixed(2)})`,
    speedEffects[kind].toFixed(2),
    gain(rows).toFixed(1),
  );
}
console.log("\nEffect on every advance except double plays, by decade");
for (const [decade, rows] of predictions) {
  const advances = rows.filter((row) => row.kind !== "avoidDoublePlay");
  const { effect, error } = fitEffect(advances);
  console.log(
    decade,
    `${effect.toFixed(2)} (SE ${error.toFixed(2)})`,
    gain(advances).toFixed(1),
  );
}

console.log("\nRegulars since 2000, slowest to fastest fifth");
const regulars = [2000, 2010, 2020]
  .flatMap((decade) => predictions.get(decade)!)
  .filter((row) => row.regular)
  .sort((a, b) => a.rating - b.rating);
for (const kind of kinds) {
  const rows = regulars.filter((row) => row.kind === kind);
  const cells = Array.from({ length: groups }, (_, i) => {
    let taken = 0;
    let expected = 0;
    let chances = 0;
    const start = Math.floor((i * rows.length) / groups);
    const end = Math.floor(((i + 1) * rows.length) / groups);
    for (const row of rows.slice(start, end)) {
      taken += row.taken;
      chances += row.chances;
      expected += row.chances * predict(row, speedEffects[kind]);
    }
    return `${percent(taken / chances)} (predicted ${percent(expected / chances)})`;
  });
  console.log(kind.padEnd(16), cells.join("  "));
}

console.log("\nRuns per player per 162 games for each point of rating");
for (const [i, value] of (await Promise.all(values)).entries())
  console.log(
    valueDecades[i],
    value.runs.toFixed(1),
    `(SE ${value.error.toFixed(1)})`,
  );
