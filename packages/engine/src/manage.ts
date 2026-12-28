import { regulationInnings, outsPerInning, bullpenSize } from "./rules.ts";
import {
  seeded,
  type BattingDecision,
  type Player,
  type Pitcher,
  type Decision,
  type Team,
} from "./simulate.ts";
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
  highLeverageQuality: 1.3,
  normalQuality: 0.15,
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
  const mustFaceAnotherBatter = outs > 0 && line.BF < relief.minimumBatters;
  if (mustFaceAnotherBatter) return true;
  const capacity = pressure
    ? relief.pressureLimit
    : Math.max(relief.longLimit, pitcher.limit + relief.extraBatters);
  if (line.BF >= capacity || line.R >= relief.runLimit) return false;
  const newInning = outs === 0 && line.outs > 0;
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

// Compare projected outcomes against the pitcher who will face this batter.
function selectBatter({
  inning,
  outs,
  lead,
  bases,
  current,
  candidates,
  rates,
}: BattingDecision) {
  if (
    inning < leverage.lateInning ||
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

export function manage(
  card: {
    name: string;
    lineup: Player[];
    bench?: Player[];
    positions?: string[];
    starter: Staff;
    bullpen: Staff[];
  },
  history: History,
  day: number,
  seed: number,
) {
  const random = seeded(seed);
  const limit = Math.max(
    starter.minimumBatters,
    Math.round(
      card.starter.work +
        starter.workloadAdjustment +
        starter.variation * (random() + random() - 1),
    ),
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
  function selectPitcher({
    inning,
    outs,
    runners,
    current,
    lines,
    lead,
  }: Decision) {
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
    const qualityWeight =
      pressure || save
        ? selection.highLeverageQuality
        : selection.normalQuality;
    let choice = current,
      best = -Infinity;
    for (let i = 1; i < staff.length; i++) {
      if (lines[i].BF || i === current) continue;
      const p = staff[i];
      const score =
        roleScore(p, save, pressure, inning) +
        qualityWeight * p.quality -
        pool[i - 1].fatigue +
        random() * selection.jitter;
      if (score > best) {
        choice = i;
        best = score;
      }
    }
    return choice;
  }
  const team: Team = {
    name: card.name,
    lineup: card.lineup,
    bench: card.bench,
    positions: card.positions,
    selectBatter,
    staff,
    selectPitcher,
  };
  function finish(lines: { BF: number }[]) {
    lines.forEach(({ BF }, i) => {
      if (!BF) return;
      const id = staff[i].id,
        last = history.get(id);
      history.set(id, {
        day,
        bf: BF + (last?.day === day ? last.bf : 0),
        streak: last && day - last.day <= 1 ? last.streak + 1 : 1,
      });
    });
  }
  return { team, staff, finish };
}
