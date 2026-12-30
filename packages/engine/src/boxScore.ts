import { basesOnHit } from "./baserunning.ts";
import { outsPerInning } from "./rules.ts";
import type { Team, Event, Runner } from "./model.ts";
import type { Transition } from "./simulate.ts";

export function box(team: Team) {
  return {
    name: team.name,
    starterHand: team.staff[0]?.hand,
    battingOrder: team.battingOrder,
    pitcherRows: team.pitcherRows,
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
      pitches: 0,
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
type Box = ReturnType<typeof box>;

export function recordPlateAppearance(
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

const maxHalfInningRuns = 10_000;

export function halfInningScorer(offense: Box, defense: Box, inning: number) {
  let reachedOnError: Set<Runner> | undefined;
  let missedOuts = 0;
  return function scoreRuns(
    { scored, tag }: Transition,
    runner: Runner,
    outsBefore: number,
  ) {
    const missedOut = tag === "roe" || tag === "xi";
    if (missedOut) {
      (reachedOnError ??= new Set()).add(runner);
      missedOuts++;
    }
    // Reconstruct the inning without errors before charging earned runs.
    const inningWouldContinue = outsBefore + missedOuts < outsPerInning;
    const canEarnRun = inningWouldContinue && !missedOut && tag !== "pb";
    for (const scorer of scored) {
      offense.hitters[scorer.slot].R++;
      const automaticRunner = scorer.owner === -1;
      const responsible =
        defense.pitchers[automaticRunner ? runner.owner : scorer.owner];
      responsible.R++;
      if (canEarnRun && !automaticRunner && !reachedOnError?.has(scorer))
        responsible.ER++;
      offense.runs++;
      offense.innings[inning - 1]++;
      if (offense.innings[inning - 1] > maxHalfInningRuns)
        throw Error("Non-terminating game. Half-inning run limit exceeded.");
    }
  };
}
