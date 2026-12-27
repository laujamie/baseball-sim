import { lineupSize, regulationInnings, outsPerInning } from "./rules.ts";
import {
  seeded,
  matchup,
  sample,
  type Team,
  type Rates,
  type Event,
  type Bases,
  type Random,
  type Runner,
} from "./matchup.ts";
import { resolve } from "./baserunning.ts";

export * from "./matchup.ts";
export { resolve } from "./baserunning.ts";

function box(team: Team) {
  return {
    name: team.name,
    runs: 0,
    innings: [] as number[],
    hitters: team.lineup.map(({ name }) => ({
      name,
      PA: 0,
      AB: 0,
      R: 0,
      H: 0,
      TB: 0,
      HR: 0,
      RBI: 0,
      BB: 0,
      HBP: 0,
      K: 0,
      SF: 0,
    })),
    pitcherOrder: [] as number[],
    pitchers: team.staff.map(({ name }) => ({
      name,
      BF: 0,
      ER: 0,
      AB: 0,
      outs: 0,
      H: 0,
      TB: 0,
      R: 0,
      BB: 0,
      HBP: 0,
      K: 0,
      HR: 0,
    })),
  };
}
export type Transition = ReturnType<typeof resolve> & {
  tag?: string;
  rbi?: number;
};
export type Rules = {
  automaticRunner: boolean;
  situations?: Rates[];
  transition: (
    event: Event | "run",
    bases: Bases,
    outs: number,
    batter: Runner,
    random: Random,
    needed: number,
    bonus: number,
  ) => Transition | undefined;
};
export type Play = {
  inning: number;
  side: number;
  batter: string;
  pitcher: string;
  event: Event;
  rates: Rates;
  roll: number;
  before: Bases;
  outsBefore: number;
  score: number[];
  advances: number[];
} & Transition;

const maxGameEvents = 100_000;
const maxInnings = 500;
const maxHalfInningRuns = 10_000;

export function simulate(
  teams: [Team, Team],
  era: Rates,
  seed: number,
  record = true,
  rules?: Rules,
) {
  const random = seeded(seed);
  const runningPlays: (Transition & {
    inning: number;
    side: number;
    before: Bases;
    outsBefore: number;
    afterPA: number;
  })[] = [];
  const boxes = teams.map(box),
    plays: Play[] = [];
  const next = [0, 0],
    arm = [0, 0];
  const tables = teams.map((team) => {
    if (
      team.lineup.length !== lineupSize ||
      !team.staff.length ||
      team.staff.some((p) => !Number.isInteger(p.limit) || p.limit < 1)
    )
      throw Error("Invalid team");
    return team.lineup.map(() => [] as Rates[]);
  });
  let gameEvents = 0;
  for (let half = 0; ; half++) {
    const inning = Math.floor(half / 2) + 1,
      side = half % 2,
      field = 1 - side;
    const offense = boxes[side],
      defense = boxes[field];
    if (
      side === 1 &&
      inning >= regulationInnings &&
      offense.runs > defense.runs
    )
      break;
    const reachedOnError = new Set<Runner>();
    let missedOuts = 0;
    let outs = 0,
      bases: Bases = [null, null, null];
    if (rules?.automaticRunner && inning > regulationInnings)
      bases[1] = {
        slot: (next[side] + lineupSize - 1) % lineupSize,
        owner: -1,
      };
    offense.innings.push(0);
    while (outs < outsPerInning) {
      if (
        ++gameEvents > maxGameEvents ||
        inning > maxInnings ||
        offense.innings[inning - 1] > maxHalfInningRuns
      )
        throw Error("Non-terminating game. Check event factors.");
      const staff = teams[field].staff;
      const current = arm[field],
        select = teams[field].selectPitcher;
      if (select && defense.pitchers[current].BF) {
        const choice = select({
          inning,
          outs,
          lead: defense.runs - offense.runs,
          runners: Number(!!bases[0]) + Number(!!bases[1]) + Number(!!bases[2]),
          current,
          lines: defense.pitchers,
        });
        if (
          !staff[choice] ||
          (choice !== current && defense.pitchers[choice].BF)
        )
          throw Error("Invalid pitching substitution");
        arm[field] = choice;
      } else if (
        !select &&
        current < staff.length - 1 &&
        defense.pitchers[current].BF >= staff[current].limit
      )
        arm[field]++;
      const owner = arm[field],
        slot = next[side];
      if (defense.pitcherOrder.at(-1) !== owner)
        defense.pitcherOrder.push(owner);
      const bat = offense.hitters[slot],
        pitch = defense.pitchers[owner];
      const needed =
        side === 1 && inning >= regulationInnings
          ? defense.runs - offense.runs + 1
          : Infinity;
      const runner = { slot, owner };
      const bonus = teams[side].advancement ?? 0;
      function scoreRuns({ scored, tag }: Transition) {
        if (tag === "roe" || tag === "xi") {
          reachedOnError.add(runner);
          missedOuts++;
        }
        for (const r of scored) {
          offense.hitters[r.slot].R++;
          const responsible =
            defense.pitchers[r.owner === -1 ? owner : r.owner];
          responsible.R++;
          if (
            r.owner !== -1 &&
            !reachedOnError.has(r) &&
            outs + missedOuts < outsPerInning &&
            tag !== "pb" &&
            tag !== "roe" &&
            tag !== "xi"
          )
            responsible.ER++;
          offense.runs++;
          offense.innings[inning - 1]++;
        }
      }
      if (rules && (bases[0] || bases[1] || bases[2])) {
        const move = rules.transition(
          "run",
          bases,
          outs,
          runner,
          random,
          needed,
          bonus,
        );
        if (move) {
          pitch.outs += move.outs - outs;
          scoreRuns(move);
          if (record)
            runningPlays.push({
              ...move,
              inning,
              side,
              before: bases,
              outsBefore: outs,
              afterPA: plays.length,
            });
          bases = move.bases;
          outs = move.outs;
          if (move.scored.length >= needed) break;
          continue;
        }
      }
      const neutral = (tables[side][slot][owner] ??= matchup(
        era,
        teams[side].lineup[slot],
        staff[owner],
      ));
      const situation = rules?.situations?.[baseOutState(bases, outs)];
      const rates = situation ? contextualRates(neutral, situation) : neutral;
      const roll = random(),
        event = sample(rates, roll);
      const advances: number[] = [];
      const draw = () => {
        const x = random();
        if (record) advances.push(x);
        return x;
      };
      const result: Transition =
        rules?.transition(event, bases, outs, runner, draw, needed, bonus) ??
        resolve(event, bases, outs, runner, draw, needed, bonus);
      bat.PA++;
      pitch.BF++;
      pitch.outs += result.outs - outs;
      if (event === "BB" || event === "HBP" || event === "K") {
        bat[event]++;
        pitch[event]++;
      }
      if (result.sf) bat.SF++;
      else if (
        event !== "BB" &&
        event !== "HBP" &&
        result.tag !== "sh" &&
        result.tag !== "xi"
      ) {
        bat.AB++;
        pitch.AB++;
      }
      if (event === "HR" || ["1B", "2B", "3B"].includes(event)) {
        const basesHit = event === "HR" ? 4 : Number(event[0]);
        bat.TB += basesHit;
        pitch.TB += basesHit;
        bat.H++;
        pitch.H++;
        if (event === "HR") {
          bat.HR++;
          pitch.HR++;
        }
      }
      scoreRuns(result);
      bat.RBI += result.rbi ?? result.scored.length;
      if (record)
        plays.push({
          inning,
          side,
          batter: bat.name,
          pitcher: pitch.name,
          event,
          rates,
          roll,
          before: bases,
          outsBefore: outs,
          score: boxes.map((b) => b.runs),
          advances,
          ...result,
        });
      next[side] = (slot + 1) % lineupSize;
      bases = result.bases;
      outs = result.outs;
      if (result.scored.length >= needed) break;
    }
    if (
      side === 1 &&
      inning >= regulationInnings &&
      offense.runs !== defense.runs
    )
      break;
  }
  return { seed, boxes, plays, runningPlays };
}

export function baseOutState(bases: Bases, outs: number) {
  return (
    outs * 8 +
    Number(!!bases[0]) +
    2 * Number(!!bases[1]) +
    4 * Number(!!bases[2])
  );
}

// Preserve summation order so floating-point rounding stays stable on replay.
function contextualRates(m: Rates, w: Rates): Rates {
  const K = m.K * w.K,
    BB = m.BB * w.BB,
    HBP = m.HBP * w.HBP,
    single = m["1B"] * w["1B"],
    double = m["2B"] * w["2B"],
    triple = m["3B"] * w["3B"],
    HR = m.HR * w.HR,
    GO = m.GO * w.GO,
    FO = m.FO * w.FO,
    LO = m.LO * w.LO;
  const sum = K + BB + HBP + single + double + triple + HR + GO + FO + LO;
  return {
    K: K / sum,
    BB: BB / sum,
    HBP: HBP / sum,
    "1B": single / sum,
    "2B": double / sum,
    "3B": triple / sum,
    HR: HR / sum,
    GO: GO / sum,
    FO: FO / sum,
    LO: LO / sum,
  };
}
