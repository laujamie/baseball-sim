import { pitchingProfile } from "../ratings/pitching.ts";
import type { Era, Card, Scorebook } from "../index.ts";
import type { Profile } from "../ratings/inputs.ts";
import type { Rates } from "@eras/engine";

export function createWindow(
  d: number,
  era: Rates,
  cards: Profile[],
  adjusted: (c: Profile, e: Rates) => Rates,
  positions: Record<string, string[]>,
  legends: Era["legends"],
  scorebook: Era["scorebook"],
  lines: Record<string, Scorebook>,
) {
  const pool = cards
    .filter((c) => c.decade === d)
    .map((c): Card => {
      const factors = adjusted(c, era);
      const base = {
        source: d,
        hand: c.hand,
        pitchProfile: c.pitchProfile,
        contrast: c.contrast,
        share: c.share,
        splits: c.splits,
        scorebook: {
          ...lines[[c.team, c.id, c.role].join("/")],
          fipConstant: scorebook.fipConstant,
        },
        years: c.years,
        totals: c.totals,
        id: c.id,
        name: c.name,
        team: c.team,
        pa: c.pa,
        costs: {},
        factors,
      };
      if (c.role === "bat")
        return {
          ...base,
          role: c.role,
          tendencies: c.tendencies,
          positions: positions[[d, c.team, c.id].join("/")] ?? [],
        };
      return {
        ...base,
        role: c.role,
        holdRunners: c.holdRunners,
        ...pitchingProfile(factors, c.pa / c.g, c),
      };
    });
  return { scorebook, d, era, pool, legends };
}
