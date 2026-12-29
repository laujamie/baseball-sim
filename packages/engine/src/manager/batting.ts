import { runnersOnBase } from "../baserunning.ts";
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

// A pinch hitter must clear a higher threshold while the starter still
// has several trips through the lineup left. Extra innings use zero remaining.
const pinchHitCost = {
  minimum: 0.045,
  perInningSquared: 0.004,
  earlyGame: 0.0001,
  perRunSquared: 0.07,
  perMissingReserve: 0.15,
};
const urgencyBonus = {
  perRunner: 0.18,
  inScoringPosition: 0.35,
  tyingRunInReach: 0.25,
  twoOuts: 0.2,
};
const inningsPerLineupTurn = 2.3;
const inningCosts = Array.from(
  { length: regulationInnings },
  (_, remaining) =>
    pinchHitCost.minimum +
    pinchHitCost.perInningSquared * remaining ** 2 +
    pinchHitCost.earlyGame * remaining ** 4,
);

function requiredGain(
  decision: BattingDecision,
  benchRatio: number,
  remaining: number,
) {
  const { bases, lead, outs, reserves } = decision;
  const runners = runnersOnBase(bases);
  const inScoringPosition = runners - (bases[0] ? 1 : 0);

  // A single plate appearance can erase a deficit of runners + 1.
  const deficitAfterHomeRun = -lead - runners - 1;
  const gap = Math.max(0, lead, deficitAfterHomeRun);
  let urgency =
    1 +
    urgencyBonus.perRunner * runners +
    urgencyBonus.inScoringPosition * inScoringPosition;
  if (lead < 0 && gap === 0) urgency += urgencyBonus.tyingRunInReach;
  if (outs === 2 && gap === 0) urgency += urgencyBonus.twoOuts;

  // Spend reserves less freely early in games and when the bench is thin.
  const cost = inningCosts[remaining] + pinchHitCost.perRunSquared * gap ** 2;
  const scarcity = 1 + (benchSize - reserves) * pinchHitCost.perMissingReserve;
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
      const downgrade = Math.max(
        0,
        value(neutralRates(current)) - value(neutralRates(i)),
      );
      score -= (downgrade * remaining) / inningsPerLineupTurn;
    }
    if (score > best) {
      choice = i;
      best = score;
    }
  }
  return choice;
}
