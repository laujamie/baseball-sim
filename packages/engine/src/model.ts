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
export type Hand = "L" | "R" | "B";
export type StealDefense = {
  caught: number;
  attempts: number;
  caughtOdds: number;
  attemptRatio?: number;
};
export type Player = {
  tendencies?: {
    steal: number;
    bunt: number;
    stolen?: number;
    attempts?: number;
    stealOdds?: number;
    catcher?: StealDefense;
  };
  hand?: Hand;
  contrast?: number[];
  share?: number;
  positions?: string[];
  name: string;
  factors: Partial<Rates>;
};
// Pitcher factors measure outcomes allowed, so a lower HR factor is better.
export type Pitcher = Player & { limit: number; holdRunners?: StealDefense };
export type Decision = {
  upcoming?: Player[];
  era?: Rates;
  inning: number;
  outs: number;
  lead: number;
  runners: number;
  current: number;
  lines: readonly {
    BF: number;
    outs: number;
    R: number;
    H: number;
    BB: number;
  }[];
};
export type BattingDecision = {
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
  battingOrder?: number[];
  bench?: Player[];
  positions?: string[];
  selectBatter?: (context: BattingDecision) => number;
  selectPitcher?: (context: Decision) => number;

  name: string;
  lineup: Player[];
  staff: Pitcher[];
};
// slot indexes the actual hitter in the box, including substitutes.
export type Runner = { slot: number; owner: number }; // pitcher responsible for the run
export type Bases = [Runner | null, Runner | null, Runner | null];
export type Random = () => number;
