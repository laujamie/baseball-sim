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
        factors,
      };
      if (c.role === "bat")
        return {
          ...base,
          role: c.role,
          tendencies: c.tendencies,
          positions: positions[[d, c.team, c.id].join("/")] ?? [],
        };
      const work = c.pa / c.g;
      return {
        ...base,
        role: c.role,
        work,
        holdRunners: c.holdRunners,
        ...pitchingProfile(factors, work, c),
      };
    });
  return { scorebook, d, era, pool, legends };
}
