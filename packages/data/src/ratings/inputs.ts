import type {
  Hand,
  Batter,
  Pitcher,
  Platoon,
  PitchProfile,
} from "@eras/engine";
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
type Batting = { role: "bat"; tendencies: Batter["tendencies"] };
type Pitching = {
  pitches: number;
  role: "sp" | "rp";
  holdRunners: Pitcher["holdRunners"];
};

export type RawProfile = {
  pitchProfile?: PitchProfile;
  id: number;
  name: string;
  team: Code;
  decade: number;
  years: number[];
  pa: number;
  totals: [number, number, number, number, number];
} & (
  | Batting
  | (Pitching & {
      g: number;
      sv: number;
      holds: number;
    })
);
export type Profile = RawProfile &
  Platoon & { hand: Hand; splits: [SplitCounts, SplitCounts] };
export type SeasonLine = {
  pitchProfile?: PitchProfile;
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

export type AnnualLine = SeasonLine &
  (Batting | Pitching) & {
    hand: Hand;
    splits: [SplitCounts, SplitCounts];
    name: string;
    games: number;
    saves: number;
    holds: number;
  };
