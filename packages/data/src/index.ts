export {
  members,
  eraMembers,
  clubLabel,
  seasonCode,
  alignment,
} from "./membership.ts";
export { schedule } from "./build/schedule.ts";
import type { SplitCounts } from "./ratings/inputs.ts";
import type {
  RunningProfile,
  Staff,
  Batter,
  Player,
  Rates,
} from "@eras/engine";
export { parseGameData } from "./ratings/validate.ts";
export { translateCard } from "./ratings/translation.ts";
export { teams, cardTeam } from "./teams.ts";
export { playerSearchText, normalizeSearch } from "./search.ts";
export type Scorebook = {
  incomplete?: string[];
  ab: number;
  sf: number;
  hbp: number;
  outs: number;
  er: number | null;
};
type BaseCard = Player & {
  splits?: [SplitCounts, SplitCounts];
  id: number;
  name: string;
  scorebook: Scorebook & { fipConstant: number };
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
  pa: number;
  // Budget draft cost from 1 to 5, keyed by league era.
  costs: Record<number, number>;
  factors: Rates;
};

export type HitterCard = BaseCard &
  Batter & { role: "bat"; positions: string[] };
export type PitcherCard = BaseCard & Staff & { role: "sp" | "rp" };
export type Card = HitterCard | PitcherCard;

export type Club = {
  bench: Batter[];
  positions: string[];
  lineup: Batter[];
  rotation: Staff[];
  bullpen: Staff[];
};

export type Fixture = { away: string; home: string; day: number };

export type Calendar = {
  games: Fixture[];
  // League hosting Game 1 and the recorded home/away sequence.
  worldSeries?: { league: string; hosts: string };
  lcsHome: Record<string, string>;
};
export type Era = {
  pitcherBats: {
    average: Rates;
    players: Record<number, Pick<Batter, "factors" | "hand" | "tendencies">>;
  };
  calendars: Record<number, Calendar>;
  average: Record<"L" | "R", Player>;
  scorebook: {
    fipConstant: number;
    outScale: number;
    abShare: number;
    sfShare: number;
  };
  running: RunningProfile;
  d: number;
  era: Rates;
  pool: Card[];
  seasons: Record<number, Record<string, SeasonClub>>;
  // Repeating years weights the draw by the number of games played.
  draws: number[];
  legends: Record<string, Club>;
};

export type SeasonClub = {
  hitters: (Batter & { id: number; pa: number })[];
  starters: (Staff & { games: number })[];
  relievers: (Staff & { games: number })[];
  // Each game indexes the starting pitcher followed by the nine hitters in order.
  starts: number[][];
};
