import { pitchingProfile, opponentDraws } from "./ratings/profiles.ts";
import type { Era, Card, Scorebook } from "./index.ts";
import type { Card as Profile, createOpponents } from "./ratings/profiles.ts";
import type { Rates } from "@eras/engine";

export function createWindow(
  d: number,
  era: Rates,
  cards: Profile[],
  adjusted: (c: Profile, e: Rates) => Rates,
  field: ReturnType<typeof createOpponents>,
  observed: Record<string, number[]>,
  positions: Record<string, string[]>,
  legends: Era["legends"],
  scorebook: Era["scorebook"],
  lines: Record<string, Scorebook>,
): Era {
  const years: Era["years"] = {};
  const draws = Array.from({ length: opponentDraws }, (_, i) => {
    const { year, teams } = field(i);
    years[year] ??= Object.fromEntries(teams);
    return year;
  });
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
  return { scorebook, d, era, years, draws, pool, legends };
}
