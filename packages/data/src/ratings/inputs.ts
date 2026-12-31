import type {
  Hand,
  Batter,
  Pitcher,
  Platoon,
  PitchProfile,
} from "@eras/engine";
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
  team: string;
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
  team: string;
  role: Profile["role"];
  pa: number;
  K: number;
  trackedStrikeoutPA?: number;
  coverage?: {
    walkPA: number;
    hbpPA: number;
    homerPA: number;
    balls: number;
    missingK: number;
    inPlayHits: number;
    doubleChances: number;
    knownDoubles: number;
    tripleChances: number;
    knownTriples: number;
  };
  BB: number;
  HBP: number;
  HR: number;
  /** For pitchers, hits the outfield saved on each ball in play. */
  hitsPrevented?: number;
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
