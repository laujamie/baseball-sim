import type {
  PitchCounts,
  PitchProfile,
  Rates,
  RunningProfile,
  TransitionData,
} from "@eras/engine";
import type { Scorebook } from "../index.ts";
import type { CatcherTable } from "../ratings/catching.ts";
import type { AnnualLine, RawProfile } from "../ratings/inputs.ts";
import type { SpeedTables } from "../ratings/speed.ts";
import type { TeamRecords } from "./season-clubs.ts";

/** League totals for one season. */
export type AnnualTotals = {
  games: number;
  pa: number;
  ab: number;
  sf: number;
  flyPA?: number;
  outs: number;
  er: number;
  runs: number;
  era: Rates;
};
export type RetroCard = RawProfile & { retro: string };
export type DecadeFile = {
  history: AnnualLine[];
  rosters: Record<number, TeamRecords>;
  /** Keyed by team, player and role. */
  scorebook: Record<string, Scorebook>;
  annual: Record<number, AnnualTotals>;
  cards: RetroCard[];
  /** Keyed by decade, team and player. */
  positions: Record<string, string[]>;
};
export type RunningFile = {
  /** Totals from the recorded games, for calibration. */
  actual: Record<string, number>;
  tables: TransitionData;
  runnerPeriods?: RunningProfile["runnerPeriods"];
  /** Plate appearance outcomes in each of the 24 base-out states. */
  situations: Rates[];
};
export type PitchFile = {
  /** Indexed by balls × 3 + strikes. */
  counts: PitchCounts[];
  /** Keyed by "bat" or "arm" and the player. */
  profiles: Record<string, PitchProfile>;
};
export type CalendarFile = Record<
  number,
  {
    games: [day: number, away: string, home: string][];
    /** Home and away teams in each postseason game, by round. */
    hosts: Record<string, [home: string, away: string][]>;
  }
>;

/** Catcher ratings, keyed by decade. */
export type CatchingFile = Record<number, CatcherTable>;

/** Every file the Retrosheet import writes, by name. */
export type SourceName =
  | "calendar"
  | "catching"
  | "speed"
  | `${number}s`
  | `${number}-running`
  | `${number}-pitches`;
export type SourceFile<Name extends SourceName> = Name extends "calendar"
  ? CalendarFile
  : Name extends "catching"
    ? CatchingFile
    : Name extends "speed"
      ? SpeedTables
      : Name extends `${number}-running`
        ? RunningFile
        : Name extends `${number}-pitches`
          ? PitchFile
          : DecadeFile;
