import type { Pitcher } from "./model.ts";

// Approximate the historical pitches per batter for manager adjustments and
// standalone games that have no pitch table. Never estimate over a real total.
export const pitchesPerBatter = 3.85;
export const heavyReliefPitches = 27;
export const longOutingPitches = 39;

export function pitchesThrown(line: { pitches: number; BF: number }) {
  return line.pitches || Math.round(line.BF * pitchesPerBatter);
}

export function effectivePitches(
  pitcher: Pitcher,
  line: { pitches: number; BF: number },
) {
  return pitchesThrown(line) + (pitcher.carryoverPitches ?? 0);
}
