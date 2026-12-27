import type { RunningProfile, Staff, Player, Rates } from "@eras/engine";
export { teams, cardTeam } from "./teams.ts";
export { playerSearchText, normalizeSearch } from "./search.ts";
export type Card = Staff & {
  // The card's source decade can differ from the season being played.
  source: number;
  years: number[];
  totals: [
    hits: number,
    homeRuns: number,
    strikeouts: number,
    walks: number,
    totalBases: number,
  ];
  team: string;
  role: string;
  pa: number;
  positions: string[];
  factors: Rates;
};

export type Club = { lineup: Player[]; rotation: Staff[]; bullpen: Staff[] };

export type Fixture = { away: string; home: string; day: number };

export type Era = {
  running?: RunningProfile;
  d: number;
  era: Rates;
  pool: Card[];
  years: Record<number, Record<string, Club>>;
  // Repeating years weights the draw by the number of games played.
  draws: number[];
  legends: Record<string, Club>;
};
