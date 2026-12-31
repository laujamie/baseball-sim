import {
  pitchesThrown,
  heavyReliefPitches,
  longOutingPitches,
  pitchesPerBatter,
} from "../workload.ts";
import { regulationInnings, outsPerInning, bullpenSize } from "../rules.ts";
import { seeded } from "../random.ts";
import { offense } from "./offense.ts";
import { matchup, platoonAdvantage } from "../matchup.ts";
import type { Pitcher, Decision } from "../model.ts";
export type Staff = Pitcher & {
  id: number;
  quality: number;
  closer: number;
  setup: number;
  pitchesPerGame: number;
};
export type History = Map<
  number,
  { day: number; pitches: number; streak: number }
>;

const starter = {
  variation: 16,
  earlyHookAfterPitches: 46,
  runLimit: 5,
  playoffRunLimit: 4,
  protectedInnings: 5,
  pitchesForAnotherInning: 15,
  runnersInTrouble: 2,
};
const relief = {
  extraPitches: 15,
  singleInningPitches: 19,
  runLimit: 4,
};
const leverage = { lateInning: 7, closeMargin: 2, saveMargin: 3 };
const selection = {
  orderPenalty: 0.15,
  jitter: 0.65,
  highLeverage: { quality: 1.3, platoon: 5 },
  normal: { quality: 0.15, platoon: 2 },
};
const roleWeights = {
  save: 4,
  setup: 1.6,
  lateCloser: 2,
  reserveCloser: -1,
  length: 0.18 / pitchesPerBatter,
  lowLeverageCloser: -2,
};
const rest = {
  consecutiveDays: 2,
  extendedPitches: 35,
  sameDayPenalty: 20,
  heavyPenalty: 10,
  nextDayPenalty: 0.3,
  perPitch: 0.06 / pitchesPerBatter,
  recoveryPenalty: 0.5,
};

// Selection penalties rank available arms. Only unrecovered pitches affect
// performance, so the manager's preferences cannot alter a pitcher's stuff.
function carryoverPitches(last: ReturnType<History["get"]>, day: number) {
  if (!last) return 0;
  const gap = day - last.day;
  if (gap === 0) return last.pitches;
  if (gap === 1) return last.pitches / 2;
  if (gap === 2 && last.pitches >= rest.extendedPitches)
    return last.pitches / 4;
  return 0;
}

function fatiguePenalty(last: ReturnType<History["get"]>, day: number) {
  if (!last) return 0;
  const gap = day - last.day;
  if (gap === 0) return rest.sameDayPenalty;
  if (gap === 1) {
    if (
      last.streak >= rest.consecutiveDays ||
      last.pitches >= heavyReliefPitches
    )
      return rest.heavyPenalty;
    return rest.nextDayPenalty + last.pitches * rest.perPitch;
  }
  if (gap === 2 && last.pitches >= rest.extendedPitches)
    return rest.recoveryPenalty;
  return 0;
}

function keepStarter(
  line: Decision["lines"][number],
  limit: number,
  pressure: boolean,
  runners: number,
  postseason: boolean,
) {
  const pitches = pitchesThrown(line);
  if (pitches >= limit) return false;
  if (line.R >= (postseason ? starter.playoffRunLimit : starter.runLimit))
    return false;
  if (postseason && line.R >= 3 && runners >= starter.runnersInTrouble)
    return false;
  if (pitches < starter.earlyHookAfterPitches) return true;
  return !(pressure && runners >= starter.runnersInTrouble);
}

function keepReliever(
  line: Decision["lines"][number],
  pitcher: Staff,
  pressure: boolean,
  finishedInning: boolean,
) {
  const pitches = pitchesThrown(line);
  const capacity = pressure
    ? heavyReliefPitches
    : Math.max(longOutingPitches, pitcher.pitchesPerGame + relief.extraPitches);
  if (pitches >= capacity || line.R >= relief.runLimit) return false;
  if (!finishedInning) return true;
  const finishedShortOuting =
    line.outs >= outsPerInning &&
    pitcher.pitchesPerGame < relief.singleInningPitches;
  return !pressure && pitches < heavyReliefPitches && !finishedShortOuting;
}

function roleScore(p: Staff, save: boolean, pressure: boolean, inning: number) {
  if (save) return roleWeights.save * p.closer;
  if (!pressure)
    return (
      roleWeights.length * p.pitchesPerGame +
      roleWeights.lowLeverageCloser * p.closer -
      p.setup
    );
  const closerWeight =
    inning >= regulationInnings
      ? roleWeights.lateCloser
      : roleWeights.reserveCloser;
  return roleWeights.setup * p.setup + closerWeight * p.closer;
}

// Estimate how much the pitcher's handedness reduces the next hitters' offense.
function lineupAdvantage(pitcher: Staff, { era, upcoming }: Decision) {
  if (!era || !upcoming || !pitcher.hand) return 0;
  let advantage = 0;
  for (const hitter of upcoming)
    advantage += platoonAdvantage(era, hitter, pitcher);
  return advantage;
}

export function preparePitching(
  card: { starter: Staff; bullpen: Staff[] },
  history: History,
  day: number,
  seed: number,
  starterAdjustment: number,
  { year, postseason } = { year: 2020, postseason: false },
) {
  const random = seeded(seed);
  // Manager career adjustments are recorded in batters per start.
  const managerPitches = starterAdjustment * pitchesPerBatter;
  // The season sets the ceiling even for a workhorse drafted from another era.
  let ceiling = 130;
  if (year >= 1980) ceiling = 120;
  if (year >= 2010) ceiling = 112;
  const expectedPitches =
    Math.min(card.starter.pitchesPerGame, ceiling - 10) +
    managerPitches -
    (postseason ? 6 : 0);
  // Two draws make small deviations more likely than extreme ones.
  const variation = starter.variation * (random() + random() - 1);
  const limit = Math.max(
    1,
    Math.min(ceiling, Math.round(expectedPitches + variation)),
  );
  const pool = card.bullpen
    .map((p, i) => {
      const fatigue = fatiguePenalty(history.get(p.id), day);
      return {
        p,
        fatigue,
        priority:
          fatigue + i * selection.orderPenalty + random() * selection.jitter,
      };
    })
    .sort((a, b) => a.priority - b.priority)
    .slice(0, bullpenSize);
  const staff = [card.starter, ...pool.map((x) => x.p)].map((pitcher) => ({
    ...pitcher,
    carryoverPitches: carryoverPitches(history.get(pitcher.id), day),
  }));
  // Pinch hitting also ends the start. Save the bullpen early if the
  // starter would stay in with another inning's worth of pitches.
  function protectStarter(line: Decision["lines"][number]) {
    return (
      line.outs < starter.protectedInnings * outsPerInning &&
      keepStarter(
        line,
        limit - starter.pitchesForAnotherInning,
        false,
        0,
        postseason,
      )
    );
  }
  function selectPitcher(decision: Decision) {
    const { inning, outs, runners, current, lines, lead } = decision;
    const line = lines[current];
    const finishedInning = outs === 0 && line.outs > 0;
    const minimumBatters = decision.minimumBatters ?? 3;
    if (!decision.mustChange && !finishedInning && line.BF < minimumBatters)
      return current;
    const pressure =
      inning >= leverage.lateInning &&
      Math.abs(lead) <= leverage.closeMargin + runners;
    const keep =
      current === 0
        ? keepStarter(
            line,
            limit - (finishedInning ? 8 : 0),
            pressure,
            runners,
            postseason,
          )
        : keepReliever(line, staff[current], pressure, finishedInning);
    // Before 2020 a short reliever can hand off a bad platoon matchup
    // in a close game. Only spend a fresh arm if it reverses the split.
    let improvesMatchup: ((candidate: Staff) => boolean) | undefined;
    if (keep && !decision.mustChange) {
      const next = decision.upcoming?.[0];
      const era = decision.era;
      if (
        minimumBatters !== 1 ||
        !pressure ||
        !current ||
        !next ||
        !era ||
        staff[current].pitchesPerGame >= relief.singleInningPitches ||
        platoonAdvantage(era, next, staff[current]) >= 0
      )
        return current;
      const expected = offense(matchup(era, next, staff[current]), 1);
      improvesMatchup = (candidate) =>
        platoonAdvantage(era, next, candidate) > 0 &&
        offense(matchup(era, next, candidate), 1) < expected;
    }
    const save =
      inning >= regulationInnings && lead > 0 && lead <= leverage.saveMargin;
    const weights =
      pressure || save ? selection.highLeverage : selection.normal;
    let choice = current,
      best = -Infinity;
    for (let i = 1; i < staff.length; i++) {
      if (lines[i].BF || i === current) continue;
      const p = staff[i];
      if (improvesMatchup && (pool[i - 1].fatigue || !improvesMatchup(p)))
        continue;
      const platoon = weights.platoon * lineupAdvantage(p, decision);
      const role = roleScore(p, save, pressure, inning);
      const quality = weights.quality * p.quality;
      const fatigue = pool[i - 1].fatigue;
      const jitter = random() * selection.jitter;
      const score = platoon + role + quality - fatigue + jitter;
      if (score > best) {
        choice = i;
        best = score;
      }
    }
    return choice;
  }
  function finish(lines: readonly { BF: number; pitches: number }[]) {
    lines.forEach((line, i) => {
      const thrown = pitchesThrown(line);
      if (!thrown) return;
      const id = staff[i].id;
      const last = history.get(id);
      const sameDay = last?.day === day;
      const pitches = sameDay ? last.pitches + thrown : thrown;
      let streak = 1;
      if (sameDay) streak = last.streak;
      else if (last?.day === day - 1) streak = last.streak + 1;
      history.set(id, { day, pitches, streak });
    });
  }
  return { selectPitcher, protectStarter, staff, finish };
}
