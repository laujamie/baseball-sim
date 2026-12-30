/**
 * Build count tables and player pitch tendencies from regular-season plays.
 *
 * The information used here was obtained free of charge from and is copyrighted
 * by Retrosheet. Interested parties may contact Retrosheet at
 * "www.retrosheet.org".
 */
import type { PitchProfile } from "@eras/engine";
import type { PitchFile } from "../build/source-files.ts";
import { sum } from "./numbers.ts";
import { writeSource } from "./output.ts";
import { runParallel } from "./parallel.ts";
import { playerProfiles, profileStyles } from "./pitch-profiles.ts";
import {
  type PitchSeason,
  poolPitchSeasons,
  readPitchSeason,
} from "./pitch-season.ts";
import { playerId } from "./players.ts";
import { allYears, decadeOf, firstCompleteYear } from "./seasons.ts";
import { baselineOdds, styleResponses } from "./styles.ts";

const priors = { hitter: 100, pitcher: 150 };

function buildPitchFile(seasons: PitchSeason[]): PitchFile {
  const pooled = poolPitchSeasons(seasons);
  const hitters = playerProfiles("hitters", pooled.hitters);
  const pitchers = playerProfiles("pitchers", pooled.pitchers);
  const styles = profileStyles(pitchers);
  for (const event of ["K", "BB"] as const) {
    const measure = { event, opportunity: "pa", priors } as const;
    const odds = baselineOdds(pooled, measure);
    const responses = styleResponses(
      pooled.matchups.values(),
      styles,
      odds,
      measure,
    );
    for (const [hitter, response] of responses)
      hitters.get(hitter)![`${event}ByStyle`] = response;
  }
  return {
    counts: pooled.counts,
    profiles: { ...keyById("bat", hitters), ...keyById("arm", pitchers) },
  };
}

function keyById(role: "bat" | "arm", profiles: Map<string, PitchProfile>) {
  return Object.fromEntries(
    Array.from(profiles, ([player, profile]) => [
      role + "/" + playerId(player),
      profile,
    ]),
  );
}

const years = allYears.filter((year) => year >= firstCompleteYear);
const seasons = runParallel(
  new URL("pitch-season.ts", import.meta.url),
  readPitchSeason,
  years,
);
for (const decade of new Set(years.map(decadeOf))) {
  const file = buildPitchFile(
    await Promise.all(seasons.filter((_, i) => decadeOf(years[i]) === decade)),
  );
  writeSource(`${decade}-pitches`, file);
  console.log(
    decade,
    sum(Object.values(file.counts[0])),
    "plate appearances",
    Object.keys(file.profiles).length,
    "profiles",
  );
}
