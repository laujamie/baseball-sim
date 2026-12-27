import { type TransitionData, events, type Rates } from "@eras/engine";
import {
  seasonClubs,
  type AnnualLine,
  type TeamRecords,
} from "./season-clubs.ts";
import { ratingModel } from "./regression.ts";
import { situationWeights } from "./situations.ts";
import { readFileSync } from "node:fs";
import {
  codes,
  createOpponents,
  yearDraws,
  createFranchise,
  adjustedFactors,
  type Card,
  type OpponentLines,
} from "./profiles.ts";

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
type RetroCard = Card & { retro: string; stats: Record<string, number> };
export const decades = [2020, 2010, 2000] as const;
function readDecade(decade: number) {
  const input: {
    history: AnnualLine[];
    rosters: Record<number, TeamRecords>;
    scorebook: Record<string, Scorebook>;
    annual: Record<number, Season>;
    cards: RetroCard[];
    opponents: OpponentLines;
    positions: Record<string, string[]>;
  } = JSON.parse(
    readFileSync(
      new URL(`../../../../data/retrosheet/${decade}s.json`, import.meta.url),
      "utf8",
    ),
  );
  if (!input.rosters || !input.history || !input.scorebook)
    throw Error("Missing player stats. Run pnpm data:retro.");
  return input;
}
const inputs = new Map(decades.map((d) => [Number(d), readDecade(d)]));
export const history = Array.from(inputs.values()).flatMap((input) =>
  input.history.filter((row) => row.pa),
);
export const annualRates = Object.assign(
  {},
  ...Array.from(inputs.values(), (input) => input.annual),
) as Record<number, Season>;
const project = ratingModel(history, annualRates);
const annualProject = ratingModel(
  Array.from(inputs.values()).flatMap((input) => input.history),
  annualRates,
);
export function seasonRecords(year: number) {
  return inputs.get(Math.floor(year / 10) * 10)!.rosters[year];
}
export function individualOpponents(decade: number, era: Rates) {
  const { history, rosters } = inputs.get(decade)!;
  return seasonClubs(history, rosters, era, annualProject);
}

export type RatingModel = "original" | "nearby" | "career";
export function loadDecade(decade: number, model: RatingModel = "career") {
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
  const observed: Record<string, number[]> = {};
  for (const c of cards) {
    if (c.role === "bat") continue;
    const s = c.stats;
    observed[[decade, c.team, c.id, c.role].join("/")] = [
      c.pa - s.strikeOuts - s.baseOnBalls - s.hitByPitch - s.homeRuns,
      s.hits - s.homeRuns,
      s.totalBases - s.hits - 3 * s.homeRuns,
    ];
  }
  function rate(card: Card, era: Rates) {
    return model === "original"
      ? adjustedFactors(card, era, observed)
      : project(card, era, model);
  }
  const teams = new Map(
    codes.map((code) => [
      code,
      createFranchise(cards, code, decade, era, rate),
    ]),
  );
  const running: {
    actual: Record<string, number>;
    tables: TransitionData;
    situations: Rates[];
  } = JSON.parse(
    readFileSync(
      new URL(
        `../../../../data/retrosheet/${decade}-running.json`,
        import.meta.url,
      ),
      "utf8",
    ),
  );
  return {
    actual: running.actual,
    scorebook,
    lines: input.scorebook,
    running: {
      tables: running.tables,
      situations: situationWeights(running.situations, era, decade),
    },
    decade,
    annual,
    cards,
    era,
    rate,
    draws: yearDraws(annual),
    observed,
    positions,
    teams,
  };
}

export function blendedOpponents(decade: number, era: Rates) {
  const { opponents, annual } = inputs.get(decade)!;
  return createOpponents(opponents, (year) => annual[year].era, decade, era);
}
