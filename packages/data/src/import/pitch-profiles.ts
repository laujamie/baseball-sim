import type { PitchProfile } from "@eras/engine";
import { addTo } from "./collections.ts";
import { round, sum } from "./numbers.ts";
import { type PitcherStyle, pitcherStyle } from "./styles.ts";

const pitchTypes = ["B", "C", "S", "F", "X"] as const;
const outTypes = ["ground", "fly", "line"] as const;
const minimumStyleAppearances = 100;
// League-average opportunities added to steady small samples.
const priorPitches = 600;
const priorOuts = 400;

/** What a profile needs from a player's record. */
type ProfileCounts = Record<
  (typeof pitchTypes)[number] | (typeof outTypes)[number] | "pa",
  number
>;

/** Compare each player's pitches and batted outs with the group's. */
export function playerProfiles(
  role: "hitters" | "pitchers",
  players: Map<string, ProfileCounts>,
) {
  const league = leagueTotals(players);
  // Center in the source decade before comparing players across periods.
  const leagueGap =
    (league.fly - league.ground) / sum(outTypes.map((type) => league[type]));
  const profiles = new Map<string, PitchProfile>();
  for (const [player, line] of players) {
    const outs = sum(outTypes.map((type) => line[type]));
    const gap = line.fly - line.ground - outs * leagueGap;
    const profile: PitchProfile = {
      ...relativeMix(line, league, pitchTypes, priorPitches),
      ...relativeMix(line, league, outTypes, priorOuts),
      flyGroundBalance: round(gap / (2 * (outs + priorOuts)), 7),
    };
    if (role === "pitchers" && line.pa >= minimumStyleAppearances)
      profile.style = pitcherStyle(profile);
    profiles.set(player, profile);
  }
  return profiles;
}

export function profileStyles(profiles: Map<string, PitchProfile>) {
  const styles = new Map<string, PitcherStyle>();
  for (const [player, { style }] of profiles)
    if (style) styles.set(player, style);
  return styles;
}

function leagueTotals(players: Map<string, ProfileCounts>): ProfileCounts {
  const total = {
    pa: 0,
    B: 0,
    C: 0,
    S: 0,
    F: 0,
    X: 0,
    ground: 0,
    fly: 0,
    line: 0,
  };
  for (const { pa, B, C, S, F, X, ground, fly, line } of players.values())
    addTo(total, { pa, B, C, S, F, X, ground, fly, line });
  return total;
}

/** Shrink observed / expected toward 1 using league-average opportunities. */
function relativeMix<Field extends keyof ProfileCounts>(
  line: ProfileCounts,
  league: ProfileCounts,
  fields: readonly Field[],
  prior: number,
) {
  const opportunities = sum(fields.map((field) => line[field]));
  const population = sum(fields.map((field) => league[field]));
  return Object.fromEntries(
    fields.map((field) => {
      const baseline = league[field] / population;
      const equivalent = line[field] / baseline;
      return [field, round((equivalent + prior) / (opportunities + prior), 5)];
    }),
  ) as Record<Field, number>;
}
