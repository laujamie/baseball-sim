import type { BattingDecision, Rates } from "../model.ts";
import { regulationInnings, benchSize } from "../rules.ts";

function value(r: Rates, contact = false, sacrifice = false) {
  const hit = r["1B"] + r["2B"] + r["3B"] + r.HR;
  const reach = hit + r.BB + r.HBP;
  if (contact) return 2 * hit + reach + (sacrifice ? r.FO * 0.25 : 0);
  const power = r["2B"] + 2 * r["3B"] + 3 * r.HR;
  return reach + hit + power;
}

// Existing saves reconstruct every game from the seed and original decisions.
function legacyMargin(d: BattingDecision, ratio: number) {
  let first = 7;
  if (ratio >= 1.1) first = 6;
  if (ratio <= 0.9) first = 8;
  if (
    d.inning < first ||
    d.lead > 1 ||
    d.lead < -3 - d.bases.filter(Boolean).length
  )
    return Infinity;
  return d.inning >= regulationInnings ? 0.04 : 0.065;
}

function requiredGain(d: BattingDecision, ratio: number, remaining: number) {
  const runners = d.bases.filter(Boolean).length;
  // The tying run can be on base or at the plate. Distant deficits and
  // comfortable leads leave little reason to spend a reserve.
  const gap = Math.max(0, d.lead, -d.lead - runners - 1);
  const scoring = Number(!!d.bases[1]) + Number(!!d.bases[2]);
  const urgency =
    1 +
    0.18 * runners +
    0.35 * scoring +
    (d.lead < 0 && gap === 0 ? 0.25 : 0) +
    (d.outs === 2 && d.lead <= 0 && gap === 0 ? 0.2 : 0);
  const scarcity = 1 + (benchSize - d.reserves) * 0.15;
  const cost =
    0.045 + 0.004 * remaining ** 2 + 0.0001 * remaining ** 4 + 0.07 * gap ** 2;
  return (cost * scarcity) / (urgency * ratio);
}

export function selectBatter(
  d: BattingDecision,
  ratio: number,
  legacy = false,
) {
  const {
    inning,
    outs,
    lead,
    bases,
    current,
    candidates,
    rates,
    neutralRates,
  } = d;
  const remaining = Math.max(0, regulationInnings - inning);
  const margin = legacy
    ? legacyMargin(d, ratio)
    : requiredGain(d, ratio, remaining);
  if (!Number.isFinite(margin)) return current;
  const contact = lead === 0 && !!(bases[1] || bases[2]);
  const sacrifice = outs < 2 && !!bases[2];
  let choice = current;
  let best = value(rates(current), contact, sacrifice) + margin;
  for (const i of candidates) {
    let score = value(rates(i), contact, sacrifice);
    if (score <= best) continue;
    if (!legacy && remaining) {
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
