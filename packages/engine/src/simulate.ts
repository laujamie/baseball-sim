import type { Situation } from "./manager/tactics.ts";
import { lineupSize, regulationInnings, outsPerInning } from "./rules.ts";
import { effectivePitches, pitchesPerBatter } from "./workload.ts";
import { seeded } from "./random.ts";
import { gameMatchups, withReceiving } from "./matchup.ts";
import { outfieldRange, withOutfield } from "./outfield.ts";
import {
  neutralStealDefense,
  type Team,
  type CatcherDefense,
  type Rates,
  type Event,
  type Bases,
  type Random,
  type Runner,
} from "./model.ts";
import { box, recordPlateAppearance, halfInningScorer } from "./boxScore.ts";
import { resolve, runnersOnBase } from "./baserunning.ts";

export type Transition = ReturnType<typeof resolve> & {
  tag?: string;
  rbi?: number;
};
export type Rules = {
  minimumBatters?: 1 | 3;
  automaticRunner: boolean;
  pitchCounts?: import("./pitches.ts").PitchCounts[];
  // Event multipliers indexed by baseOutState, before normalization.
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
    /** Speed ratings by hitter slot. */
    speeds?: readonly number[],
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
  | {
      event: Event;
      pitches?: string;
      replaced?: string;
      batter: string;
      pitcher: string;
    }
);

const maxGameEvents = 100_000;
const maxInnings = 500;

/** Fielders rarely change during a game, so reuse the last adjustments. */
function outfieldAdjustments(era: Rates) {
  let before: Rates[] | undefined;
  let after: Rates[] | undefined;
  let lastRange = 0;
  return {
    situations(situations: Rates[] | undefined, range: number) {
      if (situations !== before || range !== lastRange || !after) {
        before = situations;
        lastRange = range;
        after = withOutfield(era, situations, range);
      }
      return after;
    },
  };
}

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
  const speeds = hitters.map((lineup) =>
    lineup.map((h) => h.tendencies.speed?.rating ?? 0),
  );
  const needsRelief = [false, false];
  const catcherSlots = teams.map((t) => t.positions?.indexOf("C") ?? -1);
  const matchups = hitters.map((lineup, side) =>
    gameMatchups(era, lineup, teams[1 - side].staff, rules?.pitchCounts),
  );
  const defenses = teams.map(() => outfieldAdjustments(era));
  let gameEvents = 0;
  for (let half = 0; ; half++) {
    const inning = Math.floor(half / 2) + 1,
      side = half % 2,
      field = 1 - side;
    if (inning > maxInnings)
      throw Error("Non-terminating game. Inning limit exceeded.");
    const offense = boxes[side],
      defense = boxes[field];
    const canWalkOff = side === 1 && inning >= regulationInnings;
    if (canWalkOff && offense.runs > defense.runs) break;
    // The fielding slot stays fixed when a reserve takes over behind the plate.
    const catcherSlot = catcherSlots[field];
    let catcher: CatcherDefense = neutralStealDefense;
    if (catcherSlot >= 0) {
      const activeCatcher = hitters[field][order[field][catcherSlot]];
      catcher = activeCatcher.tendencies.catcher ?? neutralStealDefense;
    }
    const situations = defenses[field].situations(
      withReceiving(rules?.situations, catcher.receiving),
      outfieldRange(hitters[field], order[field], teams[field].positions),
    );
    const catcherPasses = catcher.receiving?.passes ?? 1;
    const scoreRuns = halfInningScorer(offense, defense, inning);
    let outs = 0,
      bases: Bases = [null, null, null];
    if (rules?.automaticRunner && inning > regulationInnings) {
      let previous = (next[side] + lineupSize - 1) % lineupSize;
      if (teams[side].pitcherRows?.includes(order[side][previous]))
        previous = (previous + lineupSize - 1) % lineupSize;
      bases[1] = { slot: order[side][previous], owner: -1 };
    }
    offense.innings.push(0);
    while (outs < outsPerInning) {
      if (++gameEvents > maxGameEvents)
        throw Error("Non-terminating game. Event limit exceeded.");
      const staff = teams[field].staff;
      const current = arm[field],
        select = teams[field].selectPitcher;
      if (select && defense.pitchers[current].BF) {
        function upcomingHitter(offset: number) {
          const slot = (next[side] + offset) % lineupSize;
          return hitters[side][order[side][slot]];
        }
        const choice = select({
          mustChange: needsRelief[field],
          minimumBatters: rules?.minimumBatters,
          inning,
          outs,
          lead: defense.runs - offense.runs,
          runners: runnersOnBase(bases),
          current,
          lines: defense.pitchers,
          era,
          upcoming: [upcomingHitter(0), upcomingHitter(1), upcomingHitter(2)],
        });
        if (
          !staff[choice] ||
          (choice !== current && defense.pitchers[choice].BF)
        )
          throw Error("Invalid pitching substitution");
        arm[field] = choice;
      } else if (!select && current < staff.length - 1) {
        const line = defense.pitchers[current];
        const pitcher = staff[current];
        const limit =
          pitcher.pitchesPerGame ?? pitcher.limit * pitchesPerBatter;
        const tired = rules?.pitchCounts
          ? line.pitches >= limit
          : line.BF >= pitcher.limit;
        if (tired) arm[field]++;
      }
      const owner = arm[field],
        slot = next[side];
      if (owner !== current && defense.pitcherRows) {
        const slot = defense.pitcherRows[0];
        const to = defense.pitcherRows[owner];
        defense.substitutions.push({
          inning,
          slot,
          from: order[field][slot],
          to,
        });
        order[field][slot] = to;
        needsRelief[field] = false;
      }
      if (needsRelief[field])
        throw Error("Pitcher returned after being pinch-hit for");
      if (defense.pitcherOrder.at(-1) !== owner)
        defense.pitcherOrder.push(owner);
      const pitch = defense.pitchers[owner];
      let needed = Infinity;
      if (canWalkOff) needed = defense.runs - offense.runs + 1;
      const runner = { slot: order[side][slot], owner };
      const adjustments = situations?.[baseOutState(bases, outs)];
      // Use one fatigue level for tactics, pinch hitting and the entire PA.
      const workload = effectivePitches(staff[owner], pitch);
      const ratesFor = matchups[side].against(owner, adjustments, workload);
      function situationFor(rates: Rates) {
        return {
          inning,
          lead: offense.runs - defense.runs,
          hitters: hitters[side],
          catcherOdds: catcher.caughtOdds,
          catcherAttempts: catcher.attemptRatio,
          catcherPasses,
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
          scoreRuns(move, runner, outs);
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
      const canHitForPitcher =
        position === "P" &&
        !needsRelief[side] &&
        teams[side].selectPitcher &&
        offense.pitchers[arm[side]].BF > 0 &&
        offense.pitchers.some((p, i) => i > 0 && !p.BF);
      if (selectBatter && position && (position !== "P" || canHitForPitcher)) {
        const candidates: number[] = [];
        let reserves = 0;
        const end = offense.pitcherRows?.[1] ?? hitters[side].length;
        for (let i = lineupSize; i < end; i++) {
          if (offense.hitters[i].PA) continue;
          reserves++;
          if (
            position === "DH" ||
            position === "P" ||
            hitters[side][i].positions?.includes(position)
          )
            candidates.push(i);
        }
        if (candidates.length) {
          const choice = selectBatter({
            battingStarter:
              position === "P" && arm[side] === 0
                ? offense.pitchers[0]
                : undefined,
            inning,
            outs,
            lead: offense.runs - defense.runs,
            bases,
            current: currentHitter,
            candidates,
            reserves,
            neutralRates: matchups[side].neutralRates,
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
            if (position === "P") needsRelief[side] = true;
            runner.slot = order[side][slot] = choice;
          }
        }
      }
      const bat = offense.hitters[runner.slot];
      const rates = ratesFor(runner.slot);
      const appearance = matchups[side].play(
        runner.slot,
        owner,
        rates,
        random,
        record,
      );
      const { event } = appearance;
      pitch.pitches += appearance.pitches;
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
          speeds[side],
        ) ?? resolve(event, bases, outs, runner, random, needed);
      recordPlateAppearance(bat, pitch, event, result, outs);
      scoreRuns(result, runner, outs);
      if (record)
        plays.push({
          inning,
          side,
          ...(currentHitter !== runner.slot
            ? { replaced: offense.hitters[currentHitter].name }
            : {}),
          pitches: appearance.sequence,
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
