import { events, type Rates, type Player, type Event } from "./model.ts";

export function matchup(era: Rates, batter: Player, pitcher: Player): Rates {
  const rates = {} as Rates;
  let throws = pitcher.hand;
  if (throws === "B") throws = batter.hand === "L" ? "L" : "R";
  let bats = batter.hand;
  if (bats === "B") bats = throws === "R" ? "L" : "R";
  const split = throws && bats;
  let index = 0;
  let sum = 0;
  for (const e of events) {
    const b = batter.factors[e] ?? 1,
      p = pitcher.factors[e] ?? 1;
    if (!(era[e] >= 0 && b >= 0 && p >= 0)) throw Error("Invalid event factor");
    let weight = era[e] * b * p;
    if (split && index < 7) {
      const adjustment =
        (batter.contrast?.[index] ?? 0) *
          (Number(throws === "L") - (batter.share ?? 0)) +
        (pitcher.contrast?.[index] ?? 0) *
          (Number(bats === "L") - (pitcher.share ?? 0));
      weight *= Math.exp(adjustment);
    }
    sum += rates[e] = weight;
    index++;
  }
  if (!Number.isFinite(sum) || !(rates.K + rates.GO + rates.FO + rates.LO > 0))
    throw Error("Matchup needs finite weights and possible outs");
  for (const e of events) rates[e] /= sum;
  return rates;
}

export function sample(rates: Rates, roll: number): Event {
  for (const e of events) if ((roll -= rates[e]) < 0) return e;
  return events.findLast((e) => rates[e] > 0)!;
}
