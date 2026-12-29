import { readFileSync } from "node:fs";
import {
  annualRates,
  codes,
  pitchingProfile,
  type Code,
} from "@eras/data/node";
import {
  lineupSize,
  rotationSize,
  neutralPlatoon,
  neutralStealDefense,
  neutralTendencies,
  type Event,
  type Rates,
} from "@eras/engine";
import { baseFactors, opportunities } from "./factors.ts";
type Slot = {
  name: string;
  pa: number;
  events: Partial<Rates>;
  g: number;
  sv: number;
  holds: number;
};
type OpponentLines = Record<
  number,
  Record<Code, Record<"bat" | "sp" | "rp", Slot[]>>
>;
export function blendedOpponents(decade: number, era: Rates) {
  const data: OpponentLines = JSON.parse(
    readFileSync(
      new URL(`../../../data/research/${decade}s.json`, import.meta.url),
      "utf8",
    ),
  );
  const pool = Object.keys(data)
    .map(Number)
    .filter((y) => Math.floor(y / 10) * 10 === decade)
    .map((year) => {
      const source = annualRates[year].era;
      const teams = new Map(
        codes.map((code) => {
          const team = data[year][code];
          if (team.bat.length !== lineupSize || team.sp.length !== rotationSize)
            throw Error("Invalid opponent roster for " + year + " " + code);
          function players(role: "sp" | "rp" | "bat") {
            return team[role].map((line, i) => {
              const ratios: Partial<Rates> = {};
              for (const e of Object.keys(line.events) as Event[])
                ratios[e] =
                  (line.events[e]! / source[e] + opportunities) /
                  (line.pa + opportunities);
              const name = line.name;
              if (!name)
                throw Error("Missing opponent names. Run pnpm data:retro.");
              const factors = baseFactors({ name, ratios }, era);
              const work = line.pa / line.g;
              return {
                id: role === "rp" ? i + 10 : i,
                name,
                factors,
                ...neutralPlatoon,
                tendencies: neutralTendencies,
                holdRunners: neutralStealDefense,
                work,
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
