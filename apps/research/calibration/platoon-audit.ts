// Compare split and neutral predictions on the same held-out opportunities.
// Condition on the year's league rates, holding player factors fixed.
import {
  history,
  annualRates,
  platoonModel,
  playerFactors,
} from "@eras/data/node";
import { matchup, events, type Rates } from "@eras/engine";
function loss(r: Rates, counts: number[]) {
  let total = counts[0],
    result = 0;
  for (const [i, event] of events.slice(0, 7).entries()) {
    const n = counts[i + 1];
    total -= n;
    if (n) result -= n * Math.log(r[event]);
  }
  return result - total * Math.log(r.GO + r.FO + r.LO);
}
const results = {
  bat: { n: 0, overall: 0, split: 0 },
  sp: { n: 0, overall: 0, split: 0 },
  rp: { n: 0, overall: 0, split: 0 },
};
for (const parity of [0, 1]) {
  const training = history.filter((x) => x.year % 2 === parity);
  const model = platoonModel(training);
  const byPlayer = new Map<number, typeof training>();
  for (const row of training) {
    if (!byPlayer.has(row.id)) byPlayer.set(row.id, []);
    byPlayer.get(row.id)!.push(row);
  }
  for (const row of history) {
    if (row.year % 2 === parity) continue;
    const { role, id, team, year } = row;
    const lines = (byPlayer.get(id) ?? []).filter((x) => x.role === role);
    const stint = lines.filter(
      (x) =>
        x.team === team && Math.floor(x.year / 10) === Math.floor(year / 10),
    );
    if (!stint.length) continue;
    const { era } = annualRates[year];
    const factors = playerFactors(
      stint,
      lines.filter((x) => !stint.includes(x)),
      annualRates,
      era,
    );
    const player = {
      name: row.name,
      factors,
      ...model.profile({ id, team, role, years: stint.map((x) => x.year) }),
    };
    const neutral = matchup(era, player, { name: "Average", factors: {} });
    for (const [i, counts] of row.splits.entries()) {
      const hand = i === 0 ? "L" : "R";
      const split =
        role === "bat"
          ? matchup(era, player, { name: "Average", hand, factors: {} })
          : matchup(era, model.average[hand], player);
      const out = results[role];
      out.n += counts[0];
      out.overall += loss(neutral, counts);
      out.split += loss(split, counts);
    }
  }
}
for (const [role, { n, overall, split }] of Object.entries(results)) {
  console.log(role, n, "opportunities, mean log loss (lower is better)", {
    overall: overall / n,
    split: split / n,
  });
}
