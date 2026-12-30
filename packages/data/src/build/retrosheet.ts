import { checkRates, checkSourceRatings } from "../ratings/validate.ts";
import {
  type PitchCounts,
  type PitchProfile,
  type TransitionData,
  type RunningProfile,
  events,
  type Rates,
} from "@eras/engine";
import { seasonClubs, type TeamRecords } from "./season-clubs.ts";
import { platoonModel } from "../ratings/platoon.ts";
import { ratingModel } from "../ratings/regression.ts";
import { situationWeights } from "../ratings/situations.ts";
import { readFileSync } from "node:fs";
import { members } from "../membership.ts";
import { yearDraws } from "./schedule.ts";
import { createFranchise } from "./legends.ts";
import type { AnnualLine, RawProfile } from "../ratings/inputs.ts";

import type { Scorebook } from "../index.ts";
type Season = {
  ab: number;
  sf: number;
  outs: number;
  er: number;
  era: Rates;
  pa: number;
  games: number;
  runs: number;
};
type RetroCard = RawProfile & { retro: string };
export const decades = Array.from({ length: 14 }, (_, i) => 2020 - i * 10);
const pitchData = new Map<
  number,
  { counts: PitchCounts[]; profiles: Record<string, PitchProfile> }
>();
function readPitches(decade: number) {
  const cached = pitchData.get(decade);
  if (cached) return cached;
  const pitches: {
    counts: PitchCounts[];
    profiles: Record<string, PitchProfile>;
  } = JSON.parse(
    readFileSync(
      new URL(
        `../../../../data/retrosheet/${decade}-pitches.json`,
        import.meta.url,
      ),
      "utf8",
    ),
  );
  if (!Object.values(pitches.profiles).some((p) => p.KByStyle && p.BBByStyle))
    throw Error("Missing pitching styles. Run pnpm data:pitches.");
  if (
    Object.values(pitches.profiles).some(
      (p) => p.flyGroundBalance === undefined,
    )
  )
    throw Error("Missing fly-ground ratings. Run pnpm data:pitches.");
  pitchData.set(decade, pitches);
  return pitches;
}
function readDecade(decade: number) {
  const input: {
    history: AnnualLine[];
    rosters: Record<number, TeamRecords>;
    scorebook: Record<string, Scorebook>;
    annual: Record<number, Season>;
    cards: RetroCard[];
    positions: Record<string, string[]>;
  } = JSON.parse(
    readFileSync(
      new URL(`../../../../data/retrosheet/${decade}s.json`, import.meta.url),
      "utf8",
    ),
  );
  if (!input.cards[0]?.totals)
    throw Error("Missing card totals. Run pnpm data:retro.");
  for (const [year, season] of Object.entries(input.annual))
    checkRates(season.era, "rate for " + year);
  input.history = input.history.filter(
    (row) => row.role !== "rp" || row.pa > 0,
  );
  const pitches = readPitches(Math.max(2000, decade));
  if (decade >= 2000)
    for (const player of [...input.cards, ...input.history]) {
      const side = player.role === "bat" ? "bat" : "arm";
      player.pitchProfile = pitches.profiles[side + "/" + player.id];
    }
  return { ...input, pitchCounts: pitches.counts };
}
const rawInputs = new Map(decades.map((d) => [Number(d), readDecade(d)]));
export const annualRates = Object.assign(
  {},
  ...Array.from(rawInputs.values(), (input) => input.annual),
) as Record<number, Season>;
const platoons = platoonModel(
  Array.from(rawInputs.values()).flatMap((x) => x.history),
);
// Add estimated platoon ratings before any card or roster enters the simulation.
const inputs = new Map(
  Array.from(rawInputs, ([decade, input]) => {
    const cards = input.cards.map((card) =>
      Object.assign(card, platoons.profile(card)),
    );
    const history = input.history.map((row) => {
      const { contrast, share } = platoons.profile({
        ...row,
        years: [row.year],
      });
      return Object.assign(row, { contrast, share });
    });
    cards.forEach(checkSourceRatings);
    history.forEach(checkSourceRatings);
    return [decade, { ...input, cards, history }] as const;
  }),
);
export const history = Array.from(inputs.values()).flatMap((input) =>
  input.history.filter((row) => row.pa),
);
const project = ratingModel(history, annualRates);
const annualProject = ratingModel(
  Array.from(inputs.values()).flatMap((input) => input.history),
  annualRates,
);
export function seasonRecords(year: number) {
  return inputs.get(Math.floor(year / 10) * 10)!.rosters[year];
}
export function individualOpponents(decade: number, era: Rates) {
  const { history, rosters, positions } = inputs.get(decade)!;
  return seasonClubs(history, rosters, era, annualProject, positions, decade);
}

// Compare base-out states with their own sample when play coverage is partial.
function observedRates(rows: Rates[]) {
  const counts = events.map((e) =>
    rows.reduce((sum, row) => sum + (row[e] ?? 0), 0),
  );
  const total = counts.reduce((a, b) => a + b, 0);
  return Object.fromEntries(
    events.map((e, i) => [e, counts[i] / total]),
  ) as Rates;
}
export function loadDecade(decade: number) {
  const input = inputs.get(decade)!;
  const { annual, cards, positions } = input;
  const seasons = Object.values(annual);
  const volume = seasons.reduce((n, s) => n + s.pa, 0);
  const era = Object.fromEntries(
    events.map((e) => [
      e,
      seasons.reduce((n, s) => n + s.pa * s.era[e], 0) / volume,
    ]),
  ) as Rates;
  checkRates(era, "rate for " + decade + "s");
  const total = (field: "ab" | "sf" | "outs" | "er") =>
    seasons.reduce((sum, s) => sum + s[field], 0);
  const outs = total("outs");
  const innings = outs / 3;
  const fipConstant =
    (9 * total("er") -
      volume * (13 * era.HR + 3 * (era.BB + era.HBP) - 2 * era.K)) /
    innings;
  const nonReach =
    1 - era.BB - era.HBP - era.HR - era["1B"] - era["2B"] - era["3B"];
  const scorebook = {
    fipConstant,
    outScale: outs / (volume * nonReach),
    abShare: total("ab") / (volume * (1 - era.BB - era.HBP)),
    sfShare: total("sf") / volume,
  };
  const rate = project;
  const active = [...new Set(Object.keys(annual).flatMap((y) => members(+y)))];
  const teams = new Map(
    active.map((code) => [
      code,
      createFranchise(cards, code, decade, era, rate, positions, active),
    ]),
  );
  // Box scores supply the outcome rates. For advances between bases,
  // use the nearest available sample of play-by-play.
  const runningDecade =
    decade === 1970 || decade === 1990 ? 1980 : Math.max(decade, 1910);
  const running: {
    actual: Record<string, number>;
    tables: TransitionData;
    runnerPeriods?: RunningProfile["runnerPeriods"];
    situations: Rates[];
  } = JSON.parse(
    readFileSync(
      new URL(
        `../../../../data/retrosheet/${runningDecade}-running.json`,
        import.meta.url,
      ),
      "utf8",
    ),
  );
  if (decade === 2020 && !running.runnerPeriods)
    throw Error("Missing 2020s running tables. Run pnpm data:running.");
  return {
    average: platoons.average,
    actual: running.actual,
    scorebook,
    lines: input.scorebook,
    running: {
      pitchCounts: input.pitchCounts,
      tables: running.tables,
      runnerPeriods: running.runnerPeriods,
      situations: situationWeights(
        running.situations,
        decade >= 2000 ? era : observedRates(running.situations),
        decade,
      ),
    },
    decade,
    annual,
    cards,
    era,
    rate,
    draws: yearDraws(annual),
    positions,
    teams,
  };
}
