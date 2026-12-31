import { offense } from "./offense.ts";
import type { Bases, Batter, Rates } from "../model.ts";
import { regulationInnings } from "../rules.ts";

export type Situation = {
  inning: number;
  lead: number;
  hitters: Batter[];
  catcherOdds: number;
  pitcherOdds: number;
  pitcherAttempts: number;
  catcherAttempts: number;
  // Relative chance of a wild pitch or passed ball.
  catcherPasses: number;
  rates: Rates;
  era: Rates;
  walkoff: boolean;
};

// Relative log-odds weights. Defensive ratings measure the odds of an out.
// The catcher's weight comes from pnpm audit:catchers. The others are settings.
export function stealSuccessOdds(s: Situation, slot: number) {
  const runner = s.hitters[slot].tendencies.stealOdds;
  const catcher = s.catcherOdds;
  const pitcher = s.pitcherOdds;
  const runnerAdvantage = runner ** 0.35;
  const defensiveAdvantage = pitcher ** 0.5 * catcher ** 0.75;
  return runnerAdvantage / defensiveAdvantage;
}

// A one-run margin carries no penalty. Larger margins discourage bunts
// throughout the game and discourage steals increasingly in later innings.
function closeGameFactor(lead: number, penalty: number) {
  const excessRuns = Math.max(0, Math.abs(lead) - 1);
  return 1 / (1 + penalty * excessRuns ** 2);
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
  const activity = s.hitters[runner.slot].tendencies.steal;
  const late = Math.min(1, s.inning / regulationInnings);
  const close = closeGameFactor(s.lead, late);
  const tyingRun = s.lead === -1 && from === 0;
  let urgency = 1;
  if (tyingRun || s.lead === 0) urgency += 0.45 * late;
  // With two outs, a runner on second is already in scoring position.
  let risk = 1;
  if (outs === 2 && from === 1) risk -= 0.7 * late;
  const power = Math.max(0.55, 1 - 5 * (s.rates.HR - s.era.HR));
  // Each attempt is observed against both defenders. Blend the two rates
  // instead of applying both in full, with more weight on the pitcher.
  const battery = Math.cbrt(s.pitcherAttempts ** 2 * s.catcherAttempts);
  // Offset the drop in overall attempts from suppressing lopsided games.
  const baselineAttempts = 1.4 * Math.min(6, activity);
  return baselineAttempts * close * urgency * risk * power * battery;
}

export function buntFactor(s: Situation, slot: number, outs: number) {
  if (outs >= 2) return 0;
  const activity = s.hitters[slot].tendencies.bunt;
  const late = Math.min(1, s.inning / regulationInnings);
  const close = closeGameFactor(s.lead, 1 + late);
  const oneRun = s.lead === 0 || s.lead === -1;
  let urgency = 0.85;
  if (oneRun) urgency = 0.7 + 1.7 * late ** 2;
  const offensiveShortfall = offense(s.era) - offense(s.rates);
  const matchup = Math.max(0.15, Math.min(2, 1 + 3 * offensiveShortfall));
  const secondOutPenalty = outs === 1 ? 0.65 : 1;
  const winningRun = s.walkoff && s.lead === 0 ? 1.35 : 1;
  // The historical tables already include bunting by light hitters. Temper
  // individual usage so the matchup adjustment doesn't count that twice.
  const baselineBunts = 1.65 * Math.sqrt(Math.min(4, activity));
  return (
    baselineBunts * close * urgency * matchup * secondOutPenalty * winningRun
  );
}
