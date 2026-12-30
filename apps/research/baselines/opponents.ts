import { getOrAdd, readSource, yearsInDecade } from "@eras/data/import";
import {
  type AnnualLine,
  annualRates,
  codes,
  pitchingProfile,
} from "@eras/data/node";
import {
  bullpenSize,
  lineupSize,
  rotationSize,
  neutralPlatoon,
  neutralStealDefense,
  neutralTendencies,
  type Rates,
} from "@eras/engine";
import { baseFactors, opportunities } from "./factors.ts";
import { blendSlots, type Slot } from "./workload-slots.ts";

const roles = { bat: lineupSize, sp: rotationSize, rp: bullpenSize };

/** Blend every club's players into a full lineup, rotation and bullpen. */
function blendClubs(decade: number) {
  const clubs = new Map<string, AnnualLine[]>();
  for (const line of readSource(`${decade}s`).history)
    getOrAdd(clubs, line.year + line.team, () => []).push(line);
  return (year: number, team: string) => {
    const players = clubs.get(year + team);
    if (!players) throw Error("Missing club " + year + " " + team);
    // Starters and relievers cannot share a name. Hitters can match either.
    const staff = new Set<string>();
    const blend = (role: keyof typeof roles) =>
      blendSlots(
        players.filter((player) => player.role === role),
        roles[role],
        role === "bat" ? new Set() : staff,
      );
    return { bat: blend("bat"), sp: blend("sp"), rp: blend("rp") };
  };
}

export function blendedOpponents(decade: number, era: Rates) {
  const club = blendClubs(decade);
  const pool = yearsInDecade(decade).map((year) => {
    const source = annualRates[year].era;
    const teams = new Map(
      codes.map((code) => {
        const team = club(year, code);
        function players(role: "sp" | "rp" | "bat") {
          return team[role].map((line, i) => {
            const ratios: Partial<Rates> = {};
            for (const e of Object.keys(
              line.events,
            ) as (keyof Slot["events"])[])
              ratios[e] =
                (line.events[e] / source[e] + opportunities) /
                (line.pa + opportunities);
            const { name } = line;
            const factors = baseFactors({ name, ratios }, era);
            const work = line.pa / line.g;
            return {
              id: role === "rp" ? i + 10 : i,
              name,
              factors,
              ...neutralPlatoon,
              tendencies: neutralTendencies,
              holdRunners: neutralStealDefense,
              ...pitchingProfile(factors, work, line),
            };
          });
        }
        return [
          code,
          {
            name: code + " " + year,
            lineup: players("bat"),
            bench: [],
            positions: [],
            rotation: players("sp"),
            bullpen: players("rp"),
          },
        ];
      }),
    );
    return { year, teams };
  });
  return Object.fromEntries(pool.map(({ year, teams }) => [year, teams]));
}
