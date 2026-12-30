import type {
  PitchCounts,
  PitchProfile,
  Rates,
  RunningProfile,
  TransitionData,
} from "@eras/engine";
import type { Scorebook } from "../index.ts";
import type { ByCount } from "../import/pitch-sequences.ts";
import type { AnnualLine, RawProfile } from "../ratings/inputs.ts";
import type { TeamRecords } from "./season-clubs.ts";

export type AnnualTotals = {
  games: number;
  pa: number;
  ab: number;
  sf: number;
  outs: number;
  er: number;
  runs: number;
  era: Rates;
};
type TeamPlayerRole = string;
type DecadeTeamPlayer = string;
type SidePlayer = `${"bat" | "arm"}/${number}`;
type PostseasonRound = string;
type ByBaseOutState<Value> = Value[];

export type RetroCard = RawProfile & { retro: string };
export type DecadeFile = {
  history: AnnualLine[];
  rosters: Record<number, TeamRecords>;
  scorebook: Record<TeamPlayerRole, Scorebook>;
  annual: Record<number, AnnualTotals>;
  cards: RetroCard[];
  positions: Record<DecadeTeamPlayer, string[]>;
};
export type RunningFile = {
  actual: Record<string, number>;
  tables: TransitionData;
  runnerPeriods?: RunningProfile["runnerPeriods"];
  situations: ByBaseOutState<Rates>;
};
export type PitchFile = {
  counts: ByCount<PitchCounts>;
  profiles: Record<SidePlayer, PitchProfile>;
};
export type CalendarFile = Record<
  number,
  {
    games: [day: number, away: string, home: string][];
    hosts: Record<PostseasonRound, [home: string, away: string][]>;
  }
>;

export type SourceName =
  | "calendar"
  | `${number}s`
  | `${number}-running`
  | `${number}-pitches`;
export type SourceFile<Name extends SourceName> = Name extends "calendar"
  ? CalendarFile
  : Name extends `${number}-running`
    ? RunningFile
    : Name extends `${number}-pitches`
      ? PitchFile
      : DecadeFile;
