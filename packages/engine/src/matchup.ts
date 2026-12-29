import {
  familiarityEffect,
  workloadEffect,
  liveRates,
} from "./effectiveness.ts";
import { pitchAppearance, pitchMatchup, type PitchCounts } from "./pitches.ts";
import {
  type Random,
  averagePlayer,
  events,
  type Rates,
  type Player,
  type Event,
} from "./model.ts";

// Contrast arrays cover strikeouts through home runs, excluding batted outs.
const splitEvents = events.indexOf("GO");

function platoonExposure(batter: Player, pitcher: Player) {
  let throws = pitcher.hand;
  if (throws === "B") throws = batter.hand === "L" ? "L" : "R";
  let bats = batter.hand;
  if (bats === "B") bats = throws === "R" ? "L" : "R";
  // Contrast is relative to each player's usual share of left-handed opponents.
  if (!throws || !bats) return undefined;
  const batterExposure = Number(throws === "L") - batter.share;
  const pitcherExposure = Number(bats === "L") - pitcher.share;
  return { batterExposure, pitcherExposure };
}

function platoonMultiplier(
  index: number,
  batter: Player,
  pitcher: Player,
  exposure: ReturnType<typeof platoonExposure>,
) {
  if (!exposure || index >= splitEvents) return 1;
  const battingSplit = batter.contrast[index] * exposure.batterExposure;
  const pitchingSplit = pitcher.contrast[index] * exposure.pitcherExposure;
  // Contrasts are on a log scale. Zero means a multiplier of one.
  return Math.exp(battingSplit + pitchingSplit);
}

// Both callers supply fresh weights. Never normalize a cached projection in place.
function normalize(weights: Rates, total: number): Rates {
  for (const event of events) weights[event] /= total;
  return weights;
}

export function matchup(era: Rates, batter: Player, pitcher: Player): Rates {
  const exposure = platoonExposure(batter, pitcher);
  const weights = {} as Rates;
  let total = 0;
  for (let index = 0; index < events.length; index++) {
    const event = events[index];
    const battingWeight = era[event] * batter.factors[event];
    const matchupWeight = battingWeight * pitcher.factors[event];
    weights[event] =
      matchupWeight * platoonMultiplier(index, batter, pitcher, exposure);
    total += weights[event];
  }
  if (!Number.isFinite(total)) throw Error("Invalid matchup weights");
  const outWeight = weights.K + weights.GO + weights.FO + weights.LO;
  if (outWeight <= 0) throw Error("Matchup cannot produce an out");
  if (batter.pitchProfile || pitcher.pitchProfile)
    distributeBattedOuts(weights, batter, pitcher);
  return normalize(weights, total);
}

// Keep the projected chance of a hit intact. Change which outs are available
// to the runner tables (notably double plays and sacrifice flies).
function distributeBattedOuts(weights: Rates, batter: Player, pitcher: Player) {
  const original = weights.GO + weights.FO + weights.LO;
  if (!original) return;
  const bat = batter.pitchProfile;
  const arm = pitcher.pitchProfile;
  const ground = weights.GO * (bat?.ground ?? 1) * (arm?.ground ?? 1);
  const fly = weights.FO * (bat?.fly ?? 1) * (arm?.fly ?? 1);
  const line = weights.LO * (bat?.line ?? 1) * (arm?.line ?? 1);
  const scale = original / (ground + fly + line);
  weights.GO = ground * scale;
  weights.FO = fly * scale;
  weights.LO = line * scale;
}

export function contextualRates(projected: Rates, adjustments?: Rates): Rates {
  if (!adjustments) return projected;
  const weights = {} as Rates;
  // Preserve event order for floating-point rounding in seeded replays.
  let total = 0;
  for (const event of events) {
    weights[event] = projected[event] * adjustments[event];
    total += weights[event];
  }
  return normalize(weights, total);
}

// Cache only the part that stays fixed when runners move or outs change.
export function gameMatchups(
  era: Rates,
  hitters: Player[],
  staff: Player[],
  pitchCounts?: PitchCounts[],
) {
  const counts = hitters.map(() => [] as ReturnType<typeof pitchMatchup>[]);
  const meetings = hitters.map(() => new Uint32Array(staff.length));
  const projections = hitters.map(() => [] as Rates[]);
  const neutral: Rates[] = [];
  return {
    play(
      hitter: number,
      pitcher: number,
      rates: Rates,
      random: Random,
      record: boolean,
    ) {
      // Only a plate appearance consumes a meeting. Projections and runner plays do not.
      meetings[hitter][pitcher]++;
      if (!pitchCounts)
        return {
          event: sample(rates, random()),
          pitches: 0,
          sequence: undefined,
        };
      const matchupCounts = (counts[hitter][pitcher] ??= pitchMatchup(
        pitchCounts,
        hitters[hitter],
        staff[pitcher],
      ));
      return pitchAppearance(matchupCounts, rates, random, record);
    },
    neutralRates(hitter: number) {
      return (neutral[hitter] ??= matchup(era, hitters[hitter], averagePlayer));
    },
    against(pitcher: number, adjustments?: Rates, pitches = 0) {
      const starter = pitcher === 0;
      const workload = workloadEffect(starter, pitches);
      return (hitter: number) => {
        const projected = (projections[hitter][pitcher] ??= matchup(
          era,
          hitters[hitter],
          staff[pitcher],
        ));
        const rates = contextualRates(projected, adjustments);
        const familiarity = familiarityEffect(
          starter,
          meetings[hitter][pitcher],
        );
        return liveRates(rates, workload, familiarity);
      };
    },
  };
}

export function sample(rates: Rates, roll: number): Event {
  // Each event occupies an interval of width rates[event] on [0, 1).
  for (const event of events) {
    roll -= rates[event];
    if (roll < 0) return event;
  }
  // Rounding can leave a tiny gap at the top of the final interval.
  return events.findLast((event) => rates[event] > 0)!;
}
