import type { BattingDecision } from "../model.ts";
import { regulationInnings } from "../rules.ts";

const pinchHitFrom = 7;

// Compare projected outcomes against the pitcher who will face this batter.
export function selectBatter({
  inning,
  outs,
  lead,
  bases,
  current,
  candidates,
  rates,
}: BattingDecision) {
  if (
    inning < pinchHitFrom ||
    lead > 1 ||
    lead < -3 - bases.filter(Boolean).length
  )
    return current;
  const scoringPosition = bases[1] || bases[2];
  function value(index: number) {
    const r = rates(index);
    const hit = r["1B"] + r["2B"] + r["3B"] + r.HR;
    const reach = hit + r.BB + r.HBP;
    const power = r["2B"] + 2 * r["3B"] + 3 * r.HR;
    if (lead === 0 && scoringPosition)
      return 2 * hit + reach + (outs < 2 && bases[2] ? r.FO * 0.25 : 0);
    return reach + hit + power;
  }
  let choice = current,
    best = value(current) + (inning >= regulationInnings ? 0.04 : 0.065);
  for (const i of candidates) {
    const score = value(i);
    if (score > best) {
      choice = i;
      best = score;
    }
  }
  return choice;
}
