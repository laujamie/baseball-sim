import { type TransitionData, events, type Rates } from "@eras/engine";
import { situationWeights } from "./situations.ts";
import { readFileSync } from "node:fs";
import {
  codes,
  createOpponents,
  createFranchise,
  adjustedFactors,
  type Card,
  type OpponentLines,
} from "./profiles.ts";

type Season = { era: Rates; pa: number; games: number; runs: number };
type RetroCard = Card & { retro: string; stats: Record<string, number> };
export const decades = [2020, 2010, 2000] as const;
export function loadDecade(decade: number) {
  const input: {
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
  const { annual, cards, positions } = input;
  const seasons = Object.values(annual);
  const volume = seasons.reduce((n, s) => n + s.pa, 0);
  const era = Object.fromEntries(
    events.map((e) => [
      e,
      seasons.reduce((n, s) => n + s.pa * s.era[e], 0) / volume,
    ]),
  ) as Rates;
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
    return adjustedFactors(card, era, observed);
  }
  const rivals = createOpponents(
    input.opponents,
    (year) => annual[year].era,
    decade,
    era,
  );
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
    running: {
      tables: running.tables,
      situations: situationWeights(running.situations, era, decade),
    },
    decade,
    annual,
    cards,
    era,
    rate,
    rivals,
    observed,
    positions,
    teams,
  };
}
