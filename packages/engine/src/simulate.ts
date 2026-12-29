import type { Situation } from "./manager/tactics.ts";
import {
  benchSize,
  lineupSize,
  regulationInnings,
  outsPerInning,
} from "./rules.ts";
import { seeded } from "./random.ts";
import { matchup, sample } from "./matchup.ts";
import {
  type Team,
  type Rates,
  type Event,
  type Bases,
  type Random,
  type Runner,
} from "./model.ts";
import { resolve } from "./baserunning.ts";

function box(team: Team) {
  return {
    name: team.name,
    starterHand: team.staff[0]?.hand,
    battingOrder: team.battingOrder,
    runs: 0,
    innings: [] as number[],
    substitutions: [] as {
      inning: number;
      slot: number;
      from: number;
      to: number;
    }[],
    hitters: [...team.lineup, ...(team.bench ?? [])].map(({ name }) => ({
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
      outs: 0,
      H: 0,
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
    tactics?: Team["tactics"],
    situation?: Situation,
  ) => Transition | undefined;
};
export type Play = {
  inning: number;
  side: number;
  outsBefore: number;
  outs: number;
  scored: Runner[];
  tag?: string;
} & (
  | { event: "run" }
  | { event: Event; replaced?: string; batter: string; pitcher: string }
);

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
  const boxes = teams.map(box),
    plays: Play[] = [];
  const next = [0, 0],
    arm = [0, 0];
  const order = teams.map((t) => t.lineup.map((_, i) => i));
  const hitters = teams.map((t) => [...t.lineup, ...(t.bench ?? [])]);
  const catcherSlots = teams.map((t) => t.positions?.indexOf("C") ?? -1);
  const tables = teams.map((team) => {
    if (
      team.lineup.length !== lineupSize ||
      (team.bench?.length ?? 0) > benchSize ||
      !team.staff.length ||
      team.staff.some((p) => !Number.isInteger(p.limit) || p.limit < 1)
    )
      throw Error("Invalid team");
    return [...team.lineup, ...(team.bench ?? [])].map(() => [] as Rates[]);
  });
  const neutral = teams.map(() => [] as Rates[]);
  const averagePitcher = { name: "League average", factors: {} };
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
    // The fielding slot stays fixed when a reserve takes over behind the plate.
    const catcherSlot = catcherSlots[field];
    const catcher =
      catcherSlot >= 0
        ? hitters[field][order[field][catcherSlot]].tendencies?.catcher
        : undefined;
    const reachedOnError = new Set<Runner>();
    let missedOuts = 0;
    let outs = 0,
      bases: Bases = [null, null, null];
    if (rules?.automaticRunner && inning > regulationInnings)
      bases[1] = {
        slot: order[side][(next[side] + lineupSize - 1) % lineupSize],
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
          era,
          upcoming: [0, 1, 2].map(
            (i) => hitters[side][order[side][(next[side] + i) % lineupSize]],
          ),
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
      const pitch = defense.pitchers[owner];
      const needed =
        side === 1 && inning >= regulationInnings
          ? defense.runs - offense.runs + 1
          : Infinity;
      const runner = { slot: order[side][slot], owner };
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
      const situation = rules?.situations?.[baseOutState(bases, outs)];
      function ratesFor(index: number) {
        const projected = (tables[side][index][owner] ??= matchup(
          era,
          hitters[side][index],
          staff[owner],
        ));
        return situation ? contextualRates(projected, situation) : projected;
      }
      function situationFor(rates: Rates) {
        return {
          inning,
          lead: offense.runs - defense.runs,
          hitters: hitters[side],
          catcherOdds: catcher?.caughtOdds,
          catcherAttempts: catcher?.attemptRatio,
          pitcherAttempts: staff[owner].holdRunners?.attemptRatio,
          pitcherOdds: staff[owner].holdRunners?.caughtOdds,
          rates,
          era,
          walkoff: Number.isFinite(needed),
        };
      }
      if (rules && (bases[0] || bases[1] || bases[2])) {
        const move = rules.transition(
          "run",
          bases,
          outs,
          runner,
          random,
          needed,
          teams[side].tactics,
          situationFor(ratesFor(runner.slot)),
        );
        if (move) {
          pitch.outs += move.outs - outs;
          scoreRuns(move);
          if (record)
            plays.push({
              event: "run",
              inning,
              side,
              outsBefore: outs,
              outs: move.outs,
              scored: move.scored,
              tag: move.tag,
            });
          bases = move.bases;
          outs = move.outs;
          if (move.scored.length >= needed) break;
          continue;
        }
      }
      // Decide only once a plate appearance will occur, after standalone runner events.
      const { selectBatter, positions } = teams[side];
      const position = positions?.[slot];
      const currentHitter = runner.slot;
      if (selectBatter && position) {
        const candidates: number[] = [];
        let reserves = 0;
        for (let i = lineupSize; i < hitters[side].length; i++) {
          if (offense.hitters[i].PA) continue;
          reserves++;
          if (
            position === "DH" ||
            hitters[side][i].positions?.includes(position)
          )
            candidates.push(i);
        }
        if (candidates.length) {
          const choice = selectBatter({
            inning,
            outs,
            lead: offense.runs - defense.runs,
            bases,
            current: currentHitter,
            candidates,
            reserves,
            neutralRates: (index) =>
              (neutral[side][index] ??= matchup(
                era,
                hitters[side][index],
                averagePitcher,
              )),
            rates: ratesFor,
          });
          if (choice !== currentHitter) {
            if (!candidates.includes(choice))
              throw Error("Invalid batting substitution");
            offense.substitutions.push({
              inning,
              slot,
              from: currentHitter,
              to: choice,
            });
            runner.slot = order[side][slot] = choice;
          }
        }
      }
      const bat = offense.hitters[runner.slot];
      const rates = ratesFor(runner.slot);
      const event = sample(rates, random());
      const result: Transition =
        rules?.transition(
          event,
          bases,
          outs,
          runner,
          random,
          needed,
          teams[side].tactics,
          event === "GO" || event === "K" ? situationFor(rates) : undefined,
        ) ?? resolve(event, bases, outs, runner, random, needed);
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
      }
      if (event === "HR" || ["1B", "2B", "3B"].includes(event)) {
        const basesHit = event === "HR" ? 4 : Number(event[0]);
        bat.TB += basesHit;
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
          ...(currentHitter !== runner.slot
            ? { replaced: offense.hitters[currentHitter].name }
            : {}),
          batter: bat.name,
          pitcher: pitch.name,
          event,
          outsBefore: outs,
          outs: result.outs,
          scored: result.scored,
          tag: result.tag,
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
  return { boxes, plays };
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
