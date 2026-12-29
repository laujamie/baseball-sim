import type { Bases, Player, Rates } from "../model.ts";
import { regulationInnings } from "../rules.ts";

export type Situation = {
  inning: number;
  lead: number;
  hitters: Player[];
  catcherOdds?: number;
  pitcherOdds?: number;
  pitcherAttempts?: number;
  catcherAttempts?: number;
  rates: Rates;
  era: Rates;
  walkoff: boolean;
};

// Relative log-odds weights. Defensive ratings measure the odds of an out.
export function stealSuccessOdds(s: Situation, slot: number) {
  const runner = s.hitters[slot].tendencies?.stealOdds ?? 1;
  const catcher = s.catcherOdds ?? 1;
  const pitcher = s.pitcherOdds ?? 1;
  return runner ** 0.35 / (pitcher ** 0.5 * catcher ** 0.15);
}

function offense(r: Rates) {
  return r.BB + r.HBP + 2 * r["1B"] + 3 * r["2B"] + 4 * r["3B"] + 5 * r.HR;
}

// Base occupancy and outs already determine the historical play distribution.
// Adjust the odds of calling a play, leaving its success mix intact.
export function stealFactor(
  s: Situation,
  bases: Bases,
  outs: number,
  from: number,
) {
  const runner = bases[from];
  if (!runner) return 0;
  const activity = s.hitters[runner.slot].tendencies?.steal ?? 1;
  const late = Math.min(1, s.inning / regulationInnings);
  const margin = Math.abs(s.lead);
  const close = 1 / (1 + late * Math.max(0, margin - 1) ** 2);
  const tyingRun = s.lead === -1 && from === 0;
  const urgency = tyingRun || s.lead === 0 ? 1 + 0.45 * late : 1;
  const risk = outs === 2 && from === 1 ? 1 - 0.7 * late : 1;
  const power = Math.max(0.55, 1 - 5 * (s.rates.HR - s.era.HR));
  // Each attempt is observed against both defenders. Blend the two rates
  // instead of applying both in full, with more weight on the pitcher.
  const battery = Math.cbrt(
    (s.pitcherAttempts ?? 1) ** 2 * (s.catcherAttempts ?? 1),
  );
  // Offset the drop in overall attempts from suppressing lopsided games.
  return 1.4 * Math.min(6, activity) * close * urgency * risk * power * battery;
}

export function buntFactor(s: Situation, slot: number, outs: number) {
  if (outs >= 2) return 0;
  const activity = s.hitters[slot].tendencies?.bunt ?? 1;
  const late = Math.min(1, s.inning / regulationInnings);
  const margin = Math.abs(s.lead);
  const close = 1 / (1 + (1 + late) * Math.max(0, margin - 1) ** 2);
  const oneRun = s.lead === 0 || s.lead === -1;
  const urgency = oneRun ? 0.7 + 1.7 * late ** 2 : 0.85;
  const matchup = Math.max(
    0.15,
    Math.min(2, 1 + 3 * (offense(s.era) - offense(s.rates))),
  );
  const cost = outs === 1 ? 0.65 : 1;
  const winningRun = s.walkoff && s.lead === 0 ? 1.35 : 1;
  // The historical tables already include bunting by light hitters. Temper
  // individual usage so the matchup adjustment doesn't count that twice.
  return (
    1.65 *
    Math.sqrt(Math.min(4, activity)) *
    close *
    urgency *
    matchup *
    cost *
    winningRun
  );
}
