import type { Event, Bases, Runner, Random } from "./model.ts";

export function runnersOnBase(bases: Bases) {
  const [first, second, third] = bases;
  return (first ? 1 : 0) + (second ? 1 : 0) + (third ? 1 : 0);
}

const fallbackChances = {
  secondToHomeOnSingle: 0.58,
  secondToHomeWithTwoOuts: 0.8,
  firstToThirdOnSingle: 0.3,
  firstToHomeOnDouble: 0.45,
  firstToHomeWithTwoOuts: 0.75,
  groundBallDoublePlay: 0.32,
  sacrificeFly: 0.55,
};

const hitDistances: Partial<Record<Event, number>> = {
  "1B": 1,
  "2B": 2,
  "3B": 3,
  HR: 4,
};

export function basesOnHit(event: Event) {
  return hitDistances[event] ?? 0;
}

// Only draw a random number when an extra base is possible. Replays depend
// on the next play receiving the same random draw.
function takesExtraBase(
  event: Event,
  from: number,
  bases: Bases,
  outs: number,
  random: Random,
) {
  if (event === "1B" && from === 1) {
    if (outs === 2) return random() < fallbackChances.secondToHomeWithTwoOuts;
    return random() < fallbackChances.secondToHomeOnSingle;
  }
  if (event === "1B" && from === 0 && !bases[2])
    return random() < fallbackChances.firstToThirdOnSingle;
  if (event === "2B" && from === 0) {
    if (outs === 2) return random() < fallbackChances.firstToHomeWithTwoOuts;
    return random() < fallbackChances.firstToHomeOnDouble;
  }
  return false;
}

export function resolve(
  event: Event,
  before: Bases,
  outs: number,
  batter: Runner,
  random: Random,
  needed = Infinity,
) {
  const distance = basesOnHit(event);
  const bases: Bases = [...before];
  const scored: Runner[] = [];
  let dp = false,
    sf = false;
  if (event === "BB" || event === "HBP") {
    let forced: Runner | null = batter;
    for (let i = 0; i < 3 && forced; i++) {
      const previous: Runner | null = bases[i];
      bases[i] = forced;
      forced = previous;
    }
    if (forced) scored.push(forced);
  } else if (distance) {
    for (let i = 2; i >= 0; i--) {
      const runner = bases[i];
      if (!runner) continue;
      bases[i] = null;
      let dest = i + distance;
      if (takesExtraBase(event, i, bases, outs, random)) dest++;
      if (dest >= 3) scored.push(runner);
      else bases[dest] = runner;
    }
    if (event === "HR") scored.push(batter);
    else {
      bases[distance - 1] = batter;
      if (scored.length > needed) scored.length = needed;
    }
  } else {
    if (
      outs < 2 &&
      event === "GO" &&
      bases[0] &&
      random() < fallbackChances.groundBallDoublePlay
    ) {
      dp = true;
      bases[0] = null;
      outs++;
    } else if (
      outs < 2 &&
      event === "FO" &&
      bases[2] &&
      random() < fallbackChances.sacrificeFly
    ) {
      sf = true;
      scored.push(bases[2]);
      bases[2] = null;
    }
    outs++;
  }
  return { bases, outs, scored, dp, sf };
}
