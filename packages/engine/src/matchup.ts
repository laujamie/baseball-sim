import { offense } from "./manager/offense.ts";
import {
  familiarityEffect,
  workloadEffect,
  liveRates,
} from "./effectiveness.ts";
import { pitchAppearance, pitchMatchup, type PitchCounts } from "./pitches.ts";
import {
  type Random,
  averagePlayer,
  neutralFactors,
  events,
  type Rates,
  type Player,
  type Receiving,
  type Event,
} from "./model.ts";

const baseOutStates = 24;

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

// Use direct field access throughout these frequent calculations. Keep the
// sum in event order to preserve floating-point rounding in seeded replays.
function weightTotal(w: Rates) {
  return (
    w.K + w.BB + w.HBP + w["1B"] + w["2B"] + w["3B"] + w.HR + w.GO + w.FO + w.LO
  );
}

// Callers supply fresh weights. Never normalize a cached projection in place.
function normalize(weights: Rates, total: number): Rates {
  weights.K /= total;
  weights.BB /= total;
  weights.HBP /= total;
  weights["1B"] /= total;
  weights["2B"] /= total;
  weights["3B"] /= total;
  weights.HR /= total;
  weights.GO /= total;
  weights.FO /= total;
  weights.LO /= total;
  return weights;
}

// Apply the same event-wise product to player factors and situation modifiers.
// Direct field access avoids dynamic lookups in the simulation loop.
function multiplyRates(
  base: Rates,
  factors: Rates,
  opponent: Rates = neutralFactors,
): Rates {
  return {
    K: base.K * factors.K * opponent.K,
    BB: base.BB * factors.BB * opponent.BB,
    HBP: base.HBP * factors.HBP * opponent.HBP,
    "1B": base["1B"] * factors["1B"] * opponent["1B"],
    "2B": base["2B"] * factors["2B"] * opponent["2B"],
    "3B": base["3B"] * factors["3B"] * opponent["3B"],
    HR: base.HR * factors.HR * opponent.HR,
    GO: base.GO * factors.GO * opponent.GO,
    FO: base.FO * factors.FO * opponent.FO,
    LO: base.LO * factors.LO * opponent.LO,
  };
}

// Contrast tuples follow the event order. Batted outs have no split.
const splitIndex = {
  K: events.indexOf("K"),
  BB: events.indexOf("BB"),
  HBP: events.indexOf("HBP"),
  single: events.indexOf("1B"),
  double: events.indexOf("2B"),
  triple: events.indexOf("3B"),
  HR: events.indexOf("HR"),
};

function applySplits(weights: Rates, batter: Player, pitcher: Player) {
  const exposure = platoonExposure(batter, pitcher);
  if (!exposure) return;
  const split = (index: number) => {
    const battingSplit = batter.contrast[index] * exposure.batterExposure;
    const pitchingSplit = pitcher.contrast[index] * exposure.pitcherExposure;
    return Math.exp(battingSplit + pitchingSplit);
  };
  weights.K *= split(splitIndex.K);
  weights.BB *= split(splitIndex.BB);
  weights.HBP *= split(splitIndex.HBP);
  weights["1B"] *= split(splitIndex.single);
  weights["2B"] *= split(splitIndex.double);
  weights["3B"] *= split(splitIndex.triple);
  weights.HR *= split(splitIndex.HR);
}

function checkedTotal(weights: Rates) {
  const total = weightTotal(weights);
  if (!Number.isFinite(total)) throw Error("Invalid matchup weights");
  const outWeight = weights.K + weights.GO + weights.FO + weights.LO;
  if (outWeight <= 0) throw Error("Matchup cannot produce an out");
  return total;
}

// Use the same style adjustment on both sides of a platoon comparison.
// A league-average opponent has no style, so neutral projections stay intact.
function matchupWeights(era: Rates, batter: Player, pitcher: Player) {
  const weights = multiplyRates(era, batter.factors, pitcher.factors);
  const style = pitcher.pitchProfile?.style;
  const profile = batter.pitchProfile;
  if (style && profile) {
    weights.K *= Math.exp(profile.KByStyle?.[style] ?? 0);
    weights.BB *= Math.exp(profile.BBByStyle?.[style] ?? 0);
  }
  return weights;
}

// Half the log-odds estimates from the batted-ball study, described in
// docs/calibration.md. The two models condition on fair contact and non-homer
// balls in play respectively.
const contactEffects = { homer: -8.58, hit: -4.02 };

function contactMatchup(weights: Rates, batter: Player, pitcher: Player) {
  const total = checkedTotal(weights);
  const interaction =
    (batter.pitchProfile?.flyGroundBalance ?? 0) *
    (pitcher.pitchProfile?.flyGroundBalance ?? 0);
  if (!interaction) return total;

  const hits = weights["1B"] + weights["2B"] + weights["3B"];
  const outs = weights.GO + weights.FO + weights.LO;
  const inPlay = hits + outs;
  if (!inPlay) return total;

  // Reserve the same total contact weight. First split off homers, then
  // share the remainder between hits and outs without changing either mix.
  const homer = weights.HR * Math.exp(contactEffects.homer * interaction);
  const contactScale = (weights.HR + inPlay) / (homer + inPlay);
  weights.HR = homer * contactScale;
  const hitOdds = Math.exp(contactEffects.hit * interaction);
  const outScale = (inPlay * contactScale) / (hits * hitOdds + outs);
  const hitScale = outScale * hitOdds;
  weights["1B"] *= hitScale;
  weights["2B"] *= hitScale;
  weights["3B"] *= hitScale;
  weights.GO *= outScale;
  weights.FO *= outScale;
  weights.LO *= outScale;
  return total;
}

// Evaluate contact after the split on each side of the comparison.
export function platoonAdvantage(era: Rates, batter: Player, pitcher: Player) {
  const weights = matchupWeights(era, batter, pitcher);
  const neutral = { ...weights };
  applySplits(weights, batter, pitcher);
  const neutralTotal = contactMatchup(neutral, batter, pitcher);
  const total = contactMatchup(weights, batter, pitcher);
  return offense(neutral, neutralTotal) - offense(weights, total);
}

export function matchup(era: Rates, batter: Player, pitcher: Player): Rates {
  const weights = matchupWeights(era, batter, pitcher);
  applySplits(weights, batter, pitcher);
  const total = contactMatchup(weights, batter, pitcher);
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

const receivingRates = new WeakMap<
  Receiving,
  { situations?: Rates[]; combined: Rates[] }
>();

/**
 * Fold the catcher's effect on strikeouts and walks into the adjustment for
 * each base-out state. A lineup keeps the same catcher for most of a season,
 * so keep the last table built for each one.
 */
export function withReceiving(situations?: Rates[], receiving?: Receiving) {
  if (!receiving || (receiving.K === 1 && receiving.BB === 1))
    return situations;
  const cached = receivingRates.get(receiving);
  if (cached && cached.situations === situations) return cached.combined;
  const { K, BB } = receiving;
  const combined = (
    situations ?? Array<Rates>(baseOutStates).fill(neutralFactors)
  ).map((rates) => ({ ...rates, K: rates.K * K, BB: rates.BB * BB }));
  receivingRates.set(receiving, { situations, combined });
  return combined;
}

export function contextualRates(projected: Rates, adjustments?: Rates): Rates {
  if (!adjustments) return projected;
  const weights = multiplyRates(projected, adjustments);
  return normalize(weights, weightTotal(weights));
}

// Cache only the part that stays fixed when runners move or outs change.
export function gameMatchups(
  era: Rates,
  hitters: Player[],
  staff: Player[],
  pitchCounts?: PitchCounts[],
) {
  // Each pitcher owns one row of hitter slots in all three caches.
  const stride = hitters.length;
  const size = stride * staff.length;
  function matchupIndex(pitcher: number, hitter: number) {
    return pitcher * stride + hitter;
  }
  const counts = pitchCounts
    ? Array<ReturnType<typeof pitchMatchup>>(size)
    : undefined;
  const meetings = new Uint32Array(size);
  const projections = Array<Rates>(size);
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
      const index = matchupIndex(pitcher, hitter);
      meetings[index]++;
      if (!pitchCounts || !counts)
        return {
          event: sample(rates, random()),
          pitches: 0,
          sequence: undefined,
        };
      const matchupCounts = (counts[index] ??= pitchMatchup(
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
        const index = matchupIndex(pitcher, hitter);
        const projected = (projections[index] ??= matchup(
          era,
          hitters[hitter],
          staff[pitcher],
        ));
        const rates = contextualRates(projected, adjustments);
        const familiarity = familiarityEffect(starter, meetings[index]);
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
