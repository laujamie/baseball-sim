import type { BattingDecision, Rates } from "../model.ts";
import { regulationInnings, benchSize } from "../rules.ts";

function value(r: Rates, contact = false, sacrifice = false) {
  const hit = r["1B"] + r["2B"] + r["3B"] + r.HR;
  const reach = hit + r.BB + r.HBP;
  if (contact) {
    let score = 2 * hit + reach;
    if (sacrifice) score += r.FO * 0.25;
    return score;
  }
  const extraBases = r["2B"] + 2 * r["3B"] + 3 * r.HR;
  return reach + hit + extraBases;
}

function requiredGain(
  decision: BattingDecision,
  benchRatio: number,
  remaining: number,
) {
  const { bases, lead, outs, reserves } = decision;
  const runners = bases.filter(Boolean).length;
  const inScoringPosition = bases.slice(1).filter(Boolean).length;

  // A single plate appearance can erase a deficit of runners + 1.
  const deficitAfterHomeRun = -lead - runners - 1;
  const gap = Math.max(0, lead, deficitAfterHomeRun);
  let urgency = 1 + 0.18 * runners + 0.35 * inScoringPosition;
  if (lead < 0 && gap === 0) urgency += 0.25;
  if (outs === 2 && gap === 0) urgency += 0.2;

  // Spend reserves less freely early in games and when the bench is thin.
  const baseCost = 0.045;
  const inningsCost = 0.004 * remaining ** 2;
  const earlyGamePenalty = 0.0001 * remaining ** 4;
  const marginPenalty = 0.07 * gap ** 2;
  const cost = baseCost + inningsCost + earlyGamePenalty + marginPenalty;
  const scarcity = 1 + (benchSize - reserves) * 0.15;
  return (cost * scarcity) / (urgency * benchRatio);
}

export function selectBatter(decision: BattingDecision, benchRatio: number) {
  const {
    inning,
    outs,
    lead,
    bases,
    current,
    candidates,
    rates,
    neutralRates,
  } = decision;
  const remaining = Math.max(0, regulationInnings - inning);
  const margin = requiredGain(decision, benchRatio, remaining);
  const contact = lead === 0 && !!(bases[1] || bases[2]);
  const sacrifice = outs < 2 && !!bases[2];
  let choice = current;
  let best = value(rates(current), contact, sacrifice) + margin;
  for (const i of candidates) {
    let score = value(rates(i), contact, sacrifice);
    if (score <= best) continue;
    if (remaining) {
      // Roughly one more trip through the order every 2.3 innings.
      const downgrade = Math.max(
        0,
        value(neutralRates(current)) - value(neutralRates(i)),
      );
      score -= (downgrade * remaining) / 2.3;
    }
    if (score > best) {
      choice = i;
      best = score;
    }
  }
  return choice;
}
