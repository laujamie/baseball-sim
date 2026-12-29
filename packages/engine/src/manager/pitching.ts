import { offense } from "./offense.ts";
import { regulationInnings, outsPerInning, bullpenSize } from "../rules.ts";
import { seeded } from "../random.ts";
import { matchup } from "../matchup.ts";
import type { Pitcher, Decision } from "../model.ts";
export type Staff = Pitcher & {
  id: number;
  quality: number;
  closer: number;
  setup: number;
  work: number;
};
export type History = Map<number, { day: number; bf: number; streak: number }>;

const starter = {
  minimumBatters: 3,
  workloadAdjustment: 1.05,
  variation: 6,
  earlyHookAfterBatters: 12,
  runLimit: 5,
  runnersInTrouble: 2,
};
const relief = {
  minimumBatters: 3,
  pressureLimit: 7,
  longLimit: 10,
  extraBatters: 4,
  singleInningBatters: 4.9,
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
  length: 0.18,
  lowLeverageCloser: -2,
};
const rest = {
  consecutiveDays: 2,
  heavyWork: 7,
  extendedWork: 9,
  sameDayPenalty: 20,
  heavyPenalty: 10,
  nextDayPenalty: 0.3,
  perBatter: 0.06,
  recoveryPenalty: 0.5,
};

function fatiguePenalty(last: ReturnType<History["get"]>, day: number) {
  if (!last) return 0;
  const gap = day - last.day;
  if (gap === 0) return rest.sameDayPenalty;
  if (gap === 1) {
    if (last.streak >= rest.consecutiveDays || last.bf >= rest.heavyWork)
      return rest.heavyPenalty;
    return rest.nextDayPenalty + last.bf * rest.perBatter;
  }
  if (gap === 2 && last.bf >= rest.extendedWork) return rest.recoveryPenalty;
  return 0;
}

function keepStarter(
  line: Decision["lines"][number],
  limit: number,
  pressure: boolean,
  runners: number,
) {
  if (line.BF >= limit) return false;
  if (line.BF < starter.earlyHookAfterBatters) return true;
  return (
    line.R < starter.runLimit &&
    !(pressure && runners >= starter.runnersInTrouble)
  );
}

function keepReliever(
  line: Decision["lines"][number],
  pitcher: Staff,
  pressure: boolean,
  outs: number,
) {
  const newInning = outs === 0 && line.outs > 0;
  const mustFaceAnotherBatter = !newInning && line.BF < relief.minimumBatters;
  if (mustFaceAnotherBatter) return true;
  const capacity = pressure
    ? relief.pressureLimit
    : Math.max(relief.longLimit, pitcher.limit + relief.extraBatters);
  if (line.BF >= capacity || line.R >= relief.runLimit) return false;
  if (!newInning) return true;
  const finishedShortOuting =
    line.outs >= outsPerInning && pitcher.work < relief.singleInningBatters;
  return !pressure && line.BF < relief.pressureLimit && !finishedShortOuting;
}

function roleScore(p: Staff, save: boolean, pressure: boolean, inning: number) {
  if (save) return roleWeights.save * p.closer;
  if (!pressure)
    return (
      roleWeights.length * p.work +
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
function platoonAdvantage(pitcher: Staff, { era, upcoming }: Decision) {
  if (!era || !upcoming || !pitcher.hand) return 0;
  const withoutSplits = { ...pitcher, hand: undefined };
  let advantage = 0;
  for (const hitter of upcoming) {
    const neutral = offense(matchup(era, hitter, withoutSplits));
    const projected = offense(matchup(era, hitter, pitcher));
    advantage += neutral - projected;
  }
  return advantage;
}

export function preparePitching(
  card: { starter: Staff; bullpen: Staff[] },
  history: History,
  day: number,
  seed: number,
  starterAdjustment: number,
) {
  const random = seeded(seed);
  const expectedBatters =
    card.starter.work + starter.workloadAdjustment + starterAdjustment;
  // Two draws make small deviations more likely than extreme ones.
  const variation = starter.variation * (random() + random() - 1);
  const limit = Math.max(
    starter.minimumBatters,
    Math.round(expectedBatters + variation),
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
  const staff = [card.starter, ...pool.map((x) => x.p)];
  function selectPitcher(decision: Decision) {
    const { inning, outs, runners, current, lines, lead } = decision;
    const line = lines[current];
    const pressure =
      inning >= leverage.lateInning &&
      Math.abs(lead) <= leverage.closeMargin + runners;
    const keep =
      current === 0
        ? keepStarter(line, limit, pressure, runners)
        : keepReliever(line, staff[current], pressure, outs);
    if (keep) return current;
    const save =
      inning >= regulationInnings && lead > 0 && lead <= leverage.saveMargin;
    const weights =
      pressure || save ? selection.highLeverage : selection.normal;
    let choice = current,
      best = -Infinity;
    for (let i = 1; i < staff.length; i++) {
      if (lines[i].BF || i === current) continue;
      const p = staff[i];
      const platoon = weights.platoon * platoonAdvantage(p, decision);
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
  function finish(lines: { BF: number }[]) {
    lines.forEach(({ BF }, i) => {
      if (!BF) return;
      const id = staff[i].id;
      const last = history.get(id);
      let bf = BF;
      let streak = 1;
      if (last?.day === day) bf += last.bf;
      if (last && day - last.day <= 1) streak = last.streak + 1;
      history.set(id, { day, bf, streak });
    });
  }
  return { selectPitcher, staff, finish };
}
