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
  events,
  averagePlayer,
  neutralStealDefense,
  type Team,
  type Player,
  type Batter,
  neutralPlatoon,
  type StealDefense,
  type Rates,
  type Event,
  type Bases,
  type Random,
  type Runner,
} from "./model.ts";
import { basesOnHit, resolve } from "./baserunning.ts";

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

type Box = ReturnType<typeof box>;

function recordPlateAppearance(
  bat: Box["hitters"][number],
  pitch: Box["pitchers"][number],
  event: Event,
  result: Transition,
  outsBefore: number,
) {
  bat.PA++;
  pitch.BF++;
  pitch.outs += result.outs - outsBefore;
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
  const basesHit = basesOnHit(event);
  if (basesHit) {
    bat.TB += basesHit;
    bat.H++;
    pitch.H++;
    if (event === "HR") {
      bat.HR++;
      pitch.HR++;
    }
  }
  bat.RBI += result.rbi ?? result.scored.length;
}

// Rosters can arrive as JSON, bypassing TypeScript. Check ratings once per game
// so missing numbers cannot silently turn transition weights into NaN.
function checkPlatoon(player: Player) {
  if (
    !Number.isFinite(player.share) ||
    player.contrast?.length !== neutralPlatoon.contrast.length ||
    !player.contrast.every(Number.isFinite)
  )
    throw Error("Invalid platoon ratings for " + player.name);
}

function checkStealDefense(name: string, defense: StealDefense) {
  if (
    !Number.isFinite(defense?.caughtOdds) ||
    defense.caughtOdds <= 0 ||
    !Number.isFinite(defense.attemptRatio)
  )
    throw Error("Invalid steal defense for " + name);
}

function checkTeam(team: Team, hitters: Batter[]) {
  if (
    team.lineup.length !== lineupSize ||
    (team.bench?.length ?? 0) > benchSize ||
    !team.staff.length ||
    team.staff.some((p) => !Number.isInteger(p.limit) || p.limit < 1)
  )
    throw Error("Invalid team");
  for (const pitcher of team.staff) {
    checkPlatoon(pitcher);
    checkStealDefense(pitcher.name, pitcher.holdRunners);
  }
  for (const batter of hitters) {
    checkPlatoon(batter);
    const ratings = batter.tendencies;
    if (
      !Number.isFinite(ratings?.steal) ||
      !Number.isFinite(ratings.bunt) ||
      !Number.isFinite(ratings.stealOdds)
    )
      throw Error("Invalid tendencies for " + batter.name);
    if (ratings.catcher) checkStealDefense(batter.name, ratings.catcher);
  }
}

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
  const tables = teams.map((team, side) => {
    checkTeam(team, hitters[side]);
    return hitters[side].map(() => [] as Rates[]);
  });
  const neutral = teams.map(() => [] as Rates[]);
  let gameEvents = 0;
  for (let half = 0; ; half++) {
    const inning = Math.floor(half / 2) + 1,
      side = half % 2,
      field = 1 - side;
    const offense = boxes[side],
      defense = boxes[field];
    const canWalkOff = side === 1 && inning >= regulationInnings;
    if (canWalkOff && offense.runs > defense.runs) break;
    // The fielding slot stays fixed when a reserve takes over behind the plate.
    const catcherSlot = catcherSlots[field];
    let catcher: StealDefense = neutralStealDefense;
    if (catcherSlot >= 0) {
      const activeCatcher = hitters[field][order[field][catcherSlot]];
      catcher = activeCatcher.tendencies.catcher ?? neutralStealDefense;
    }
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
      let needed = Infinity;
      if (canWalkOff) needed = defense.runs - offense.runs + 1;
      const runner = { slot: order[side][slot], owner };
      function scoreRuns({ scored, tag }: Transition) {
        const missedOut = tag === "roe" || tag === "xi";
        if (missedOut) {
          reachedOnError.add(runner);
          missedOuts++;
        }
        // Reconstruct the inning without errors before charging earned runs.
        const inningWouldContinue = outs + missedOuts < outsPerInning;
        const canEarnRun = inningWouldContinue && !missedOut && tag !== "pb";
        for (const scorer of scored) {
          offense.hitters[scorer.slot].R++;
          const automaticRunner = scorer.owner === -1;
          const responsible =
            defense.pitchers[automaticRunner ? owner : scorer.owner];
          responsible.R++;
          if (canEarnRun && !automaticRunner && !reachedOnError.has(scorer))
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
          catcherOdds: catcher.caughtOdds,
          catcherAttempts: catcher.attemptRatio,
          pitcherAttempts: staff[owner].holdRunners.attemptRatio,
          pitcherOdds: staff[owner].holdRunners.caughtOdds,
          rates,
          era,
          walkoff: canWalkOff,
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
                averagePlayer,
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
      recordPlateAppearance(bat, pitch, event, result, outs);
      scoreRuns(result);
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
    if (canWalkOff && offense.runs !== defense.runs) break;
  }
  return { boxes, plays };
}

export function baseOutState(bases: Bases, outs: number) {
  // Each out count has eight occupancy patterns, one bit per base.
  let occupancy = 0;
  if (bases[0]) occupancy += 1;
  if (bases[1]) occupancy += 2;
  if (bases[2]) occupancy += 4;
  return outs * 8 + occupancy;
}

function contextualRates(projected: Rates, situation: Rates): Rates {
  const rates = {} as Rates;
  let total = 0;
  // Sum in event order to preserve floating-point rounding on replay.
  for (const event of events) {
    rates[event] = projected[event] * situation[event];
    total += rates[event];
  }
  for (const event of events) rates[event] /= total;
  return rates;
}
