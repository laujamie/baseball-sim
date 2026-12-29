import { events, type Rates, type Player, type Event } from "./model.ts";

// Contrast arrays cover strikeouts through home runs, excluding batted outs.
const splitEvents = events.indexOf("GO");

export function matchup(era: Rates, batter: Player, pitcher: Player): Rates {
  const rates = {} as Rates;
  let throws = pitcher.hand;
  if (throws === "B") throws = batter.hand === "L" ? "L" : "R";
  let bats = batter.hand;
  if (bats === "B") bats = throws === "R" ? "L" : "R";
  // Contrast is relative to each player's usual share of left-handed opponents.
  const hasSplits = throws && bats;
  const batterExposure = Number(throws === "L") - batter.share;
  const pitcherExposure = Number(bats === "L") - pitcher.share;
  let sum = 0;
  for (let index = 0; index < events.length; index++) {
    const event = events[index];
    const batterFactor = batter.factors[event];
    const pitcherFactor = pitcher.factors[event];
    if (!(era[event] >= 0 && batterFactor >= 0 && pitcherFactor >= 0))
      throw Error("Invalid event factor");
    let weight = era[event] * batterFactor * pitcherFactor;
    if (hasSplits && index < splitEvents) {
      const battingSplit = batter.contrast[index] * batterExposure;
      const pitchingSplit = pitcher.contrast[index] * pitcherExposure;
      weight *= Math.exp(battingSplit + pitchingSplit);
    }
    rates[event] = weight;
    sum += weight;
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
