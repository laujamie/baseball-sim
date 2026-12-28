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
export type Player = {
  positions?: string[];
  name: string;
  factors: Partial<Rates>;
};
// Pitcher factors measure outcomes allowed, so a lower HR factor is better.
export type Pitcher = Player & { limit: number };
export type Decision = {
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
  rates: (index: number) => Rates;
};
export type Team = {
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

const seedRange = 2 ** 32;
export function drawSeed(random: Random) {
  return Math.floor(random() * seedRange);
}

// Mulberry32
export function seeded(seed: number): Random {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw Error("Use a uint32 seed");
  let state = seed;
  return () => {
    let t = (state = (state + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / seedRange;
  };
}

export function matchup(era: Rates, batter: Player, pitcher: Player): Rates {
  const rates = {} as Rates;
  let sum = 0;
  for (const e of events) {
    const b = batter.factors[e] ?? 1,
      p = pitcher.factors[e] ?? 1;
    if (!(era[e] >= 0 && b >= 0 && p >= 0)) throw Error("Invalid event factor");
    sum += rates[e] = era[e] * b * p;
  }
  if (!Number.isFinite(sum) || !(rates.K + rates.GO + rates.FO + rates.LO > 0))
    throw Error("Matchup needs finite weights and possible outs");
  for (const e of events) rates[e] /= sum;
  return rates;
}

export function sample(rates: Rates, roll: number): Event {
  for (const e of events) if ((roll -= rates[e]) < 0) return e;
  return events.findLast((e) => rates[e] > 0)!;
}
