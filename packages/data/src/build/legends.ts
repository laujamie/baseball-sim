import {
  lineupSize,
  benchSize,
  inferPositions,
  rotationSize,
  bullpenSize,
  type Rates,
} from "@eras/engine";
import type { Profile } from "../ratings/inputs.ts";
import { pitchingProfile } from "../ratings/pitching.ts";
export function createFranchise(
  cards: Profile[],
  team: string,
  decade: number,
  era: Rates,
  rate: (card: Profile, era: Rates) => Rates,
  positions: Record<string, string[]>,
  codes: string[],
) {
  let pool = cards
    .filter((c) => c.team === team && c.decade === decade)
    .sort((a, b) => b.pa - a.pa || a.id - b.id);
  if (decade < 2000) {
    // Clubs with short histories or small bullpens need additional players from the era.
    const byUsage = cards
      .filter((c) => c.decade === decade && c.team !== team)
      .sort((a, b) => b.pa - a.pa || a.id - b.id);
    const offset = codes.indexOf(team);
    const seen = new Set<string>();
    pool = [
      ...pool,
      ...byUsage.filter((_, i) => i % codes.length === offset),
      ...byUsage,
    ].filter((c) => {
      const key = c.role + "/" + c.id;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  const catches = (c: Profile) =>
    !!positions[[decade, c.team, c.id].join("/")]?.includes("C");
  const batters = pool.filter((c) => c.role === "bat");
  const chosen = batters.slice(0, lineupSize + benchSize);
  // Catchers need days off, so give the last bench spot to a second one.
  if (chosen.filter(catches).length === 1) {
    const backup = batters.slice(chosen.length).find(catches);
    const spot = chosen.findLastIndex((c) => !catches(c));
    if (backup) chosen[spot] = backup;
  }
  const hitters = chosen.map((c) => ({
    name: c.name,
    hand: c.hand,
    pitchProfile: c.pitchProfile,
    contrast: c.contrast,
    share: c.share,
    factors: rate(c, era),
    tendencies: c.tendencies,
    positions: positions[[decade, c.team, c.id].join("/")] ?? [],
  }));
  const lineup = hitters.slice(0, lineupSize),
    bench = hitters.slice(lineupSize);
  function staff(role: "sp" | "rp", count: number, skip: number[]) {
    return pool
      .filter((c) => c.role === role && !skip.includes(c.id))
      .slice(0, count)
      .map((c) => {
        if (c.role === "bat") throw Error("Expected pitcher");
        const factors = rate(c, era);
        return {
          id: c.id,
          name: c.name,
          hand: c.hand,
          pitchProfile: c.pitchProfile,
          contrast: c.contrast,
          share: c.share,
          factors,
          holdRunners: c.holdRunners,
          ...pitchingProfile(factors, c.pa / c.g, c),
        };
      });
  }
  const rotation = staff("sp", rotationSize, []);
  const bullpen = staff(
    "rp",
    bullpenSize,
    rotation.map((c) => c.id),
  );
  if (
    lineup.length !== lineupSize ||
    rotation.length !== rotationSize ||
    bullpen.length !== bullpenSize
  )
    throw Error("Incomplete roster " + team);
  return {
    lineup,
    bench,
    positions: inferPositions(lineup),
    rotation,
    bullpen,
  };
}
