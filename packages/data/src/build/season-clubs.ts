import { checkStarts } from "../ratings/validate.ts";
import type { Rates, Platoon } from "@eras/engine";
import type { SeasonClub } from "../index.ts";
import { members, seasonCode } from "../membership.ts";
import { pitchingProfile } from "../ratings/pitching.ts";
import type { ratingModel } from "../ratings/regression.ts";
import type { AnnualLine } from "../ratings/inputs.ts";
type RatedLine = AnnualLine & Platoon;
export type TeamRecords = {
  schedules: Record<string, number[][]>;
  wins: Record<string, number>;
};

export function seasonClubs(
  lines: RatedLine[],
  records: Record<number, TeamRecords>,
  era: Rates,
  project: ReturnType<typeof ratingModel>,
  positions: Record<string, string[]>,
  decade: number,
) {
  const groups = new Map<string, RatedLine[]>();
  for (const line of lines) {
    const key = line.year + line.team;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(line);
  }
  const seasons: Record<number, Record<string, SeasonClub>> = {};
  for (const [year, record] of Object.entries(records)) {
    const clubs: Record<string, SeasonClub> = {};
    for (const team of members(+year)) {
      const schedule = record.schedules[team];
      const rows = groups.get(year + team);
      if (!rows || !schedule) throw Error("Missing club " + year + team);
      const batting = new Set(schedule.flatMap((game) => game.slice(1)));
      function player(line: RatedLine) {
        const factors = project({ ...line, years: [line.year] }, era);
        return {
          id: line.id,
          name: line.name,
          hand: line.hand,
          pitchProfile: line.pitchProfile,
          contrast: line.contrast,
          share: line.share,
          factors,
        };
      }
      function staff(role: "sp" | "rp") {
        return rows!
          .filter((r) => r.role !== "bat")
          .filter((r) => r.role === role)
          .sort((a, b) => b.games - a.games)
          .map((line) => {
            const p = player(line);
            const usage = {
              pitches: line.pitches,
              g: line.games,
              sv: line.saves,
              holds: line.holds,
            };
            return {
              ...p,
              games: line.games,
              holdRunners: line.holdRunners,
              ...pitchingProfile(p.factors, line.pa / line.games, usage),
            };
          });
      }
      const starters = staff("sp");
      const relievers = staff("rp");
      const hitters = rows
        .filter((r) => r.role === "bat")
        .filter((r) => batting.has(r.id))
        .map((line) => ({
          ...player(line),
          pa: line.pa,
          tendencies: line.tendencies,
          positions: positions[[decade, team, line.id].join("/")] ?? [],
        }));
      const indexed = schedule.map(([pitcher, ...order]) => [
        starters.findIndex((p) => p.id === pitcher),
        ...order.map((id) => hitters.findIndex((h) => h.id === id)),
      ]);
      const starts =
        decade >= 2000
          ? indexed
          : indexed.filter(
              ([starter, ...order]) =>
                starter >= 0 &&
                !order.includes(-1) &&
                new Set(order).size === 9,
            );

      const club = { hitters, starters, relievers, starts };
      checkStarts(club, year + " " + team);
      clubs[seasonCode(team, +year)] = club;
    }
    seasons[+year] = clubs;
  }
  return seasons;
}
