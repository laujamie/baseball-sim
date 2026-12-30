import type { PitchProfile } from "@eras/engine";
import { addTo } from "./collections.ts";
import { roundHalfToEven, sum } from "./numbers.ts";
import { type PitcherStyle, mostDistinctiveStyle } from "./styles.ts";

const pitchTypes = ["B", "C", "S", "F", "X"] as const;
const outTypes = ["ground", "fly", "line"] as const;
const minimumStyleAppearances = 100;
const priorLeaguePitches = 600;
const priorLeagueOuts = 400;

type ProfileCounts = Record<
  (typeof pitchTypes)[number] | (typeof outTypes)[number] | "pa",
  number
>;

export function playerProfiles(
  role: "hitters" | "pitchers",
  players: Map<string, ProfileCounts>,
) {
  const league = leagueTotals(players);
  const leagueFlyGroundGap =
    (league.fly - league.ground) / sum(outTypes.map((type) => league[type]));
  const profiles = new Map<string, PitchProfile>();
  for (const [player, line] of players) {
    const outs = sum(outTypes.map((type) => line[type]));
    const gapAboveLeague = line.fly - line.ground - outs * leagueFlyGroundGap;
    const profile: PitchProfile = {
      ...mixRelativeToLeague(line, league, pitchTypes, priorLeaguePitches),
      ...mixRelativeToLeague(line, league, outTypes, priorLeagueOuts),
      flyGroundBalance: roundHalfToEven(
        gapAboveLeague / (2 * (outs + priorLeagueOuts)),
        7,
      ),
    };
    if (role === "pitchers" && line.pa >= minimumStyleAppearances)
      profile.style = mostDistinctiveStyle(profile);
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

function mixRelativeToLeague<Field extends keyof ProfileCounts>(
  line: ProfileCounts,
  league: ProfileCounts,
  fields: readonly Field[],
  prior: number,
) {
  const opportunities = sum(fields.map((field) => line[field]));
  const population = sum(fields.map((field) => league[field]));
  return Object.fromEntries(
    fields.map((field) => {
      const leagueShare = league[field] / population;
      const opportunitiesAtLeagueShare = line[field] / leagueShare;
      return [
        field,
        roundHalfToEven(
          (opportunitiesAtLeagueShare + prior) / (opportunities + prior),
          5,
        ),
      ];
    }),
  ) as Record<Field, number>;
}
