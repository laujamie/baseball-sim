import type { Speed } from "@eras/engine";
import type { DecadeFile } from "../build/source-files.ts";
import { opportunities } from "../ratings/regression.ts";
import {
  type AdvanceRecord,
  expectedSpeed,
  speedRating,
} from "../ratings/speed.ts";
import type { AdvanceKind, AdvancementSeason } from "./advancement-season.ts";
import { addTo, getOrAdd } from "./collections.ts";
import { round } from "./numbers.ts";
import { playerId } from "./players.ts";

/** Skip situations too rare to give a league rate. */
const minimumChances = 30;

export type AdvanceComparison = {
  player: number;
  kind: AdvanceKind;
  chances: number;
  taken: number;
  leagueRate: number;
};

/** Pair each player's record in a situation with that season's league rate. */
export function compareAdvances(season: AdvancementSeason) {
  const league = new Map<string, { chances: number; taken: number }>();
  for (const lines of season.values())
    for (const [situation, { chances, taken }] of lines)
      addTo(
        getOrAdd(league, situation, () => ({ chances: 0, taken: 0 })),
        { chances, taken },
      );
  const comparisons: AdvanceComparison[] = [];
  for (const [player, lines] of season)
    for (const [situation, { kind, chances, taken }] of lines) {
      const total = league.get(situation)!;
      if (total.chances < minimumChances) continue;
      if (!total.taken || total.taken === total.chances) continue;
      comparisons.push({
        player: playerId(player),
        kind,
        chances,
        taken,
        leagueRate: total.taken / total.chances,
      });
    }
  return comparisons;
}

/**
 * Pool advances by player. Ratings leave out double plays, which also depend
 * on how hard the batter hits the ball.
 */
export function poolAdvances(comparisons: AdvanceComparison[]) {
  const players = new Map<number, AdvanceRecord>();
  for (const { player, kind, chances, taken, leagueRate } of comparisons) {
    if (kind === "avoidDoublePlay") continue;
    addTo(getOrAdd(players, player, noAdvances), {
      chances,
      taken,
      surplus: taken - chances * leagueRate,
      variance: chances * leagueRate * (1 - leagueRate),
    });
  }
  return players;
}

function noAdvances(): AdvanceRecord {
  return { chances: 0, taken: 0, surplus: 0, variance: 0 };
}

/**
 * Speed implied by each hitter's steals and triples in a decade. An average
 * runner rates zero, weighting players by how often they reached base.
 */
export function speedSigns({
  history,
  annual,
}: Pick<DecadeFile, "history" | "annual">) {
  const hitters = new Map<
    number,
    {
      steal: number;
      triples: number;
      expectedTriples: number;
      timesOnBase: number;
    }
  >();
  for (const row of history) {
    if (row.role !== "bat") continue;
    const { steal } = row.tendencies;
    const { era } = annual[row.year];
    const { knownDoubles, knownTriples } = opportunities(row);
    const tripleShare = era["3B"] / (era["2B"] + era["3B"]);
    const hitter = getOrAdd(hitters, row.id, () => ({
      steal,
      triples: 0,
      expectedTriples: 0,
      timesOnBase: 0,
    }));
    hitter.triples += knownTriples;
    hitter.expectedTriples += (knownDoubles + knownTriples) * tripleShare;
    hitter.timesOnBase += row.hits - row.HR + row.BB + row.HBP;
  }
  const signs = new Map<number, number>();
  let total = 0;
  let weight = 0;
  for (const [player, hitter] of hitters) {
    const expected = expectedSpeed(hitter);
    signs.set(player, expected);
    total += expected * hitter.timesOnBase;
    weight += hitter.timesOnBase;
  }
  for (const [player, expected] of signs)
    signs.set(player, expected - total / weight);
  return signs;
}

/** Rate everyone who batted in a decade. Seasons without plays add nothing. */
export function rateSpeed(
  input: Pick<DecadeFile, "history" | "annual">,
  seasons: AdvancementSeason[],
): Record<number, Speed> {
  const records = poolAdvances(seasons.flatMap(compareAdvances));
  const ratings: Record<number, Speed> = {};
  for (const [player, expected] of speedSigns(input)) {
    const record = records.get(player) ?? noAdvances();
    ratings[player] = {
      rating: round(speedRating(expected, record), 3),
      taken: record.taken,
      chances: record.chances,
    };
  }
  return ratings;
}
