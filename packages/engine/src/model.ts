export const events = [
  "K",
  "BB",
  "HBP",
  "1B",
  "2B",
  "3B",
  "HR",
  "GO",
  "FO",
  "LO",
] as const;
export type Event = (typeof events)[number];
export type Rates = Record<Event, number>;

// A multiplier of one leaves the era's event weight unchanged.
export const neutralFactors = Object.freeze({
  K: 1,
  BB: 1,
  HBP: 1,
  "1B": 1,
  "2B": 1,
  "3B": 1,
  HR: 1,
  GO: 1,
  FO: 1,
  LO: 1,
} satisfies Rates);

export type Hand = "L" | "R" | "B";
// Same order as the first seven events. Batted outs have no split adjustment.
export type Platoon = {
  contrast: readonly [
    K: number,
    BB: number,
    HBP: number,
    single: number,
    double: number,
    triple: number,
    HR: number,
  ];
  share: number;
};
export const neutralPlatoon = Object.freeze({
  contrast: Object.freeze([0, 0, 0, 0, 0, 0, 0] as const),
  share: 0,
} satisfies Platoon);

export type Player = Platoon & {
  pitchProfile?: import("./pitches.ts").PitchProfile;
  name: string;
  factors: Rates;
  // Omit the hand for projections that deliberately ignore platoon effects.
  hand?: Hand;
};
export const averagePlayer = Object.freeze({
  name: "Average",
  factors: neutralFactors,
  ...neutralPlatoon,
} satisfies Player);

export type StealDefense = {
  caught: number;
  attempts: number;
  caughtOdds: number;
  attemptRatio: number;
};
// Multipliers relative to an average catcher with the same pitchers. Passes are
// wild pitches and passed balls. Starts count games begun at catcher.
export type Receiving = {
  K: number;
  BB: number;
  passes: number;
  starts: number;
};
export type CatcherDefense = StealDefense & { receiving?: Receiving };
export const neutralStealDefense = Object.freeze({
  caught: 0,
  attempts: 0,
  caughtOdds: 1,
  attemptRatio: 1,
} satisfies StealDefense);
export const neutralReceiving = Object.freeze({
  K: 1,
  BB: 1,
  passes: 1,
  starts: 0,
} satisfies Receiving);

// Log odds of taking an extra base, compared with the league. The counts are
// historical and only describe the rating.
export type Speed = { rating: number; taken: number; chances: number };

export type Batter = Player & {
  positions?: string[];
  tendencies: {
    steal: number;
    bunt: number;
    stolen: number;
    attempts: number;
    stealOdds: number;
    catcher?: CatcherDefense;
    speed?: Speed;
    // Speed compared with the average outfielder, for anyone who plays there.
    range?: number;
  };
};
export const neutralTendencies = Object.freeze({
  steal: 1,
  bunt: 1,
  stolen: 0,
  attempts: 0,
  stealOdds: 1,
} satisfies Batter["tendencies"]);

// Pitcher factors measure outcomes allowed, so a lower HR factor is better.
export type Pitcher = Player & {
  // Standalone teams can still specify a batters-faced limit without pitch data.
  limit: number;
  pitchesPerGame?: number;
  // Unrecovered workload entering this game, excluded from box scores.
  carryoverPitches?: number;
  holdRunners: StealDefense;
};
export type Decision = {
  mustChange?: boolean;
  minimumBatters?: 1 | 3;
  upcoming?: Player[];
  era?: Rates;
  inning: number;
  outs: number;
  lead: number;
  runners: number;
  current: number;
  lines: readonly {
    BF: number;
    pitches: number;
    outs: number;
    R: number;
    H: number;
    BB: number;
  }[];
};
export type BattingDecision = {
  // Present only when the starting pitcher is due to bat.
  battingStarter?: Decision["lines"][number];
  inning: number;
  outs: number;
  lead: number;
  bases: Bases;
  current: number;
  candidates: readonly number[];
  reserves: number;
  neutralRates: (index: number) => Rates;
  rates: (index: number) => Rates;
};
export type Team = {
  tactics?: { stealRatio: number; buntRatio: number };
  // Staff-indexed batter rows, including the starting pitcher's lineup slot.
  pitcherRows?: number[];
  battingOrder?: number[];
  bench?: Batter[];
  positions?: string[];
  selectBatter?: (context: BattingDecision) => number;
  selectPitcher?: (context: Decision) => number;

  name: string;
  lineup: Batter[];
  staff: Pitcher[];
};
// slot indexes the actual hitter in the box, including substitutes.
export type Runner = { slot: number; owner: number }; // pitcher responsible for the run
export type Bases = [Runner | null, Runner | null, Runner | null];
export type Random = () => number;
