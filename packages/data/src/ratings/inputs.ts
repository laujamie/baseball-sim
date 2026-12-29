import type { Hand, Player, Pitcher } from "@eras/engine";
import type { Code } from "../teams.ts";
// PA/BF, K, BB, HBP, singles, doubles, triples, HR, AB, SF
export type SplitCounts = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];
export type Profile = {
  tendencies?: Player["tendencies"];
  holdRunners?: Pitcher["holdRunners"];
  hand?: Hand;
  contrast?: number[];
  share?: number;
  splits?: [SplitCounts, SplitCounts];
  id: number;
  name: string;
  team: Code;
  decade: number;
  years: number[];
  pa: number;
  totals: [number, number, number, number, number];
} & (
  | { role: "bat" }
  | {
      role: "sp" | "rp";
      g: number;
      sv: number;
      holds: number;
    }
);
export type SeasonLine = {
  year: number;
  id: number;
  team: Code;
  role: Profile["role"];
  pa: number;
  K: number;
  BB: number;
  HBP: number;
  HR: number;
  hits: number;
  doubles: number;
  triples: number;
};

export type AnnualLine = SeasonLine & {
  tendencies?: Player["tendencies"];
  holdRunners?: Pitcher["holdRunners"];
  hand: Hand;
  splits: [SplitCounts, SplitCounts];
  contrast?: number[];
  share?: number;
  name: string;
  games: number;
  saves: number;
  holds: number;
};
