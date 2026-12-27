import {
  history,
  annualRates,
  adjustedFactors,
  playerFactors,
  type SeasonLine,
} from "@eras/data/node";
import { type Rates } from "@eras/engine";

function original(line: SeasonLine, era: Rates) {
  const { year, pa, id, team, role, HR, BB, HBP, K, doubles, triples } = line;
  const hits = line.hits - HR;
  const counts: Partial<Rates> = { HR, BB, HBP, K };
  if (role === "bat")
    Object.assign(counts, {
      "1B": hits - doubles - triples,
      "2B": doubles,
      "3B": triples,
    });
  // Reproduce the original importer's league prior and seven-decimal rounding.
  const weight = role === "bat" ? 100 : 80;
  const ratios: Partial<Rates> = {};
  for (const e of Object.keys(counts) as (keyof Rates)[]) {
    ratios[e] = Number(
      (
        (counts[e]! / annualRates[year].era[e] + weight) /
        (pa + weight)
      ).toFixed(7),
    );
  }
  return adjustedFactors(
    { id, team, role, pa, ratios, name: String(id), decade: year },
    era,
    {
      [[year, team, id, role].join("/")]: [
        pa - HR - K - BB - HBP,
        hits,
        doubles + 2 * triples,
      ],
    },
  );
}

function measures(
  pa: number,
  HR: number,
  K: number,
  BB: number,
  HBP: number,
  hits: number,
  extra: number,
) {
  return [
    (600 * HR) / pa,
    (100 * K) / pa,
    (100 * BB) / pa,
    (1000 * hits) / (pa - K - BB - HBP - HR),
    (600 * extra) / pa,
  ];
}
function estimate(era: Rates, f: Rates) {
  const extra = era["2B"] * f["2B"] + era["3B"] * f["3B"];
  return measures(
    1,
    era.HR * f.HR,
    era.K * f.K,
    era.BB * f.BB,
    era.HBP * f.HBP,
    era["1B"] * f["1B"] + extra,
    extra,
  );
}
const players = new Map<number, SeasonLine[]>();
for (const line of history) {
  if (!players.has(line.id)) players.set(line.id, []);
  players.get(line.id)!.push(line);
}
const errors = new Map<string, number[][]>();
for (const lines of players.values()) {
  for (const line of lines) {
    const { year, role, pa } = line;
    if (year < 2003 || year > 2024 || pa < 200) continue;
    const next = lines.filter((x) => x.year === year + 1 && x.role === role);
    const total = (key: keyof SeasonLine) =>
      next.reduce((sum, x) => sum + Number(x[key]), 0);
    if (total("pa") < 200) continue;
    const past = lines.filter((x) => x.role === role && x.year < year);
    const era = annualRates[year + 1].era;
    const actual = measures(
      total("pa"),
      total("HR"),
      total("K"),
      total("BB"),
      total("HBP"),
      total("hits") - total("HR"),
      total("doubles") + total("triples"),
    );
    const models = {
      original: original(line, era),
      nearby: playerFactors([line], past, annualRates, era, "nearby"),
      career: playerFactors([line], past, annualRates, era),
    };
    for (const [name, factors] of Object.entries(models)) {
      const key = [role, pa < 400 ? "200–399" : "400+", name].join(" ");
      if (!errors.has(key)) errors.set(key, []);
      errors
        .get(key)!
        .push(estimate(era, factors).map((v, i) => (v - actual[i]) ** 2));
    }
  }
}
console.log(
  "Next-season RMSE    n    HR/600    K%    BB%    hits/1000 BIP    2B+3B/600",
);
for (const [key, rows] of errors) {
  const rmse = rows[0].map((_, i) =>
    Math.sqrt(rows.reduce((sum, x) => sum + x[i], 0) / rows.length),
  );
  console.log(key, rows.length, rmse.map((v) => v.toFixed(3)).join(" "));
}
