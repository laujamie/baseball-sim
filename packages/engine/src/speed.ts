import type { Bases, Event, Runner } from "./model.ts";

/**
 * How strongly a speed rating moves the log odds of each advance. Fitted on
 * seasons the ratings had not seen. See docs/calibration.md#individual-speed.
 */
export const speedEffects = {
  firstToThird: 1.07,
  secondToHome: 1.1,
  firstToHome: 1.19,
  tagFromThird: 0.55,
  tagFromSecond: 0.69,
  avoidDoublePlay: 0.64,
};

/** Effects on the batter, then on the runners from first to third. */
export type Advances = readonly [number, number, number, number];
export type RecordedPlay = {
  destinations: number[];
  scorers: number[];
  tag: string;
};

const nobody: Advances = [0, 0, 0, 0];
const home = 4;

/** Which players took an extra base on a recorded play. */
export function extraBases(
  event: Event | "run",
  state: number,
  { destinations, scorers, tag }: RecordedPlay,
): Advances {
  const outs = Math.floor(state / 8);
  const occupied = (base: number) => !!(state & (1 << (base - 1)));
  function reached(base: number, target: number) {
    if (!occupied(base)) return false;
    if (scorers.includes(base)) return true;
    return destinations.indexOf(base) + 1 >= target;
  }
  const effects: [number, number, number, number] = [0, 0, 0, 0];
  if (event === "1B") {
    if (reached(1, 3)) effects[1] = speedEffects.firstToThird;
    if (reached(2, home)) effects[2] = speedEffects.secondToHome;
  } else if (event === "2B") {
    if (reached(1, home)) effects[1] = speedEffects.firstToHome;
  } else if (outs >= 2) return nobody;
  else if (event === "FO" || event === "LO") {
    if (reached(3, home)) effects[3] = speedEffects.tagFromThird;
    // The runner ahead decides whether this one can go.
    if (!occupied(3) && reached(2, 3)) effects[2] = speedEffects.tagFromSecond;
  } else if (event === "GO" && occupied(1) && !otherPlay(tag))
    effects[0] = speedEffects.avoidDoublePlay;
  return effects.some(Boolean) ? effects : nobody;
}

/** Double plays, and plays that do not depend on beating a throw to first. */
function otherPlay(tag: string) {
  return tag === "gdp" || tag === "sh" || /^(sb|cs)/.test(tag);
}

/** Change in how likely a play is, given the speed of everyone involved. */
export function speedFactor(
  advances: Advances,
  bases: Bases,
  batter: Runner,
  speeds: readonly number[],
) {
  let effect = advances[0] && advances[0] * speeds[batter.slot];
  for (let base = 0; base < bases.length; base++) {
    const runner = bases[base];
    const advance = advances[base + 1];
    if (runner && advance) effect += advance * speeds[runner.slot];
  }
  return Math.exp(effect);
}
