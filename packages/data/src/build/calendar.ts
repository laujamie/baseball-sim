import { alignment, members, seasonCode } from "../membership.ts";
import type { Calendar } from "../index.ts";
import { readSource } from "./source.ts";

const logs = readSource("calendar");
export function calendar(year: number): Calendar {
  const { games, hosts } = logs[year];
  const active = new Set(members(year));
  const fields = alignment(year);
  const division = (name: string) =>
    Object.keys(fields).find((d) =>
      fields[d].includes(seasonCode(name, year)),
    )!;
  const fixtures = games
    .filter(([, a, h]) => active.has(a) && active.has(h))
    .map(([day, away, home]) => ({
      day,
      away: seasonCode(away, year),
      home: seasonCode(home, year),
    }));
  const played = new Set(fixtures.flatMap((g) => [g.away, g.home]));
  if (played.size !== active.size) throw Error("Incomplete calendar " + year);
  const lcsHome: Record<string, string> = {};
  for (const [home, away] of hosts.lcs ?? []) {
    if (year < 1969) continue;
    const group = division(year < 1985 ? away : home);
    lcsHome[group.slice(0, 2)] ??= group;
  }
  const world = hosts.worldseries;
  const worldSeries =
    world && year <= 2016
      ? {
          league: division(world[0][0]).slice(0, 2),
          hosts: world
            .map(([home]) => (home === world[0][0] ? "H" : "A"))
            .join(""),
        }
      : undefined;
  return { games: fixtures, lcsHome, worldSeries };
}
