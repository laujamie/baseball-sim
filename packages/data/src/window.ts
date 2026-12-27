import { pitchingProfile } from "./ratings/profiles.ts";
import type { Era, Card, Scorebook } from "./index.ts";
import type { Card as Profile } from "./ratings/profiles.ts";
import type { Rates } from "@eras/engine";

export function createWindow(
  d: number,
  era: Rates,
  cards: Profile[],
  adjusted: (c: Profile, e: Rates) => Rates,
  observed: Record<string, number[]>,
  positions: Record<string, string[]>,
  legends: Era["legends"],
  scorebook: Era["scorebook"],
  lines: Record<string, Scorebook>,
) {
  const pool = cards
    .filter((c) => c.decade === d)
    .map((c): Card => {
      const factors = adjusted(c, era);
      const work = c.role === "bat" ? 0 : c.pa / c.g;
      const a = c.actual;
      const [, singlesPlus, extra] =
        c.role === "bat"
          ? [0, a["1B"]! + a["2B"]! + a["3B"]!, a["2B"]! + 2 * a["3B"]!]
          : observed[[d, c.team, c.id, c.role].join("/")];
      return {
        source: d,
        scorebook: {
          ...lines[[c.team, c.id, c.role].join("/")],
          fipConstant: scorebook.fipConstant,
        },
        years: c.years,
        totals: [
          singlesPlus + a.HR!,
          a.HR!,
          a.K!,
          a.BB!,
          singlesPlus + extra + 4 * a.HR!,
        ],
        id: c.id,
        name: c.name,
        team: c.team,
        role: c.role,
        pa: c.pa,
        positions: positions[[d, c.team, c.id].join("/")] ?? [],
        factors,
        work,
        ...pitchingProfile(factors, work, c.role === "bat" ? undefined : c),
      };
    });
  return { scorebook, d, era, pool, legends };
}
