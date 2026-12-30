import { pitcherStyles, type PitchProfile } from "@eras/engine";
import { getOrAdd } from "./collections.ts";
import { roundHalfToEven } from "./numbers.ts";
import type { Matchup, PitchLine, ResultLine } from "./pitch-season.ts";

export type PitcherStyle = (typeof pitcherStyles)[number];
export type StyleResponses = Partial<Record<PitcherStyle, number>>;
export type StyleEvent = {
  event: keyof ResultLine;
  opportunity: keyof ResultLine;
  priors: { hitter: number; pitcher: number };
};

const priorNeutralInformation = 500;
const notableDeparture: Record<PitcherStyle, number> = {
  whiff: 0.18,
  called: 0.12,
  ground: 0.12,
  fly: 0.12,
  control: 0.05,
  contact: 0.1,
};

export function mostDistinctiveStyle(profile: PitchProfile): PitcherStyle {
  const departures: Record<PitcherStyle, number> = {
    whiff: profile.S - 1,
    called: profile.C - 1,
    ground: profile.ground - 1,
    fly: profile.fly - 1,
    control: 1 - profile.B,
    contact: profile.X - 1,
  };
  const distinctiveness = (style: PitcherStyle) =>
    departures[style] / notableDeparture[style];
  return pitcherStyles.reduce((best, style) =>
    distinctiveness(style) > distinctiveness(best) ? style : best,
  );
}

export type BaselineOdds = {
  hitters: Map<string, number>;
  pitchersRelativeToLeague: Map<string, number>;
};

export function matchupOdds(
  { hitters, pitchersRelativeToLeague }: BaselineOdds,
  hitter: string,
  pitcher: string,
) {
  return hitters.get(hitter)! * pitchersRelativeToLeague.get(pitcher)!;
}

export function baselineOdds(
  players: Record<"hitters" | "pitchers", Map<string, PitchLine>>,
  { event, opportunity, priors }: StyleEvent,
): BaselineOdds {
  let events = 0;
  let opportunities = 0;
  for (const line of players.hitters.values()) {
    events += line[event];
    opportunities += line[opportunity];
  }
  const league = events / opportunities;
  const odds = (line: PitchLine, prior: number) => {
    const rate = (line[event] + prior * league) / (line[opportunity] + prior);
    return rate / (1 - rate);
  };
  const leagueOdds = league / (1 - league);
  return {
    hitters: mapValues(players.hitters, (line) => odds(line, priors.hitter)),
    pitchersRelativeToLeague: mapValues(
      players.pitchers,
      (line) => odds(line, priors.pitcher) / leagueOdds,
    ),
  };
}

function mapValues<Value, Result>(
  map: Map<string, Value>,
  change: (value: Value) => Result,
) {
  return new Map(Array.from(map, ([key, value]) => [key, change(value)]));
}

type Residual = { eventsAboveExpected: number; information: number };
const noResidual = (): Residual => ({ eventsAboveExpected: 0, information: 0 });

function addResidual(total: Residual, residual: Residual) {
  total.eventsAboveExpected += residual.eventsAboveExpected;
  total.information += residual.information;
}

function withoutSharedResidual(residual: Residual, shared: Residual) {
  return (
    residual.eventsAboveExpected -
    (residual.information * shared.eventsAboveExpected) / shared.information
  );
}

/** One regularized logistic update in log odds, centered by hitter and style. */
export function styleResponses(
  matchups: Iterable<Matchup>,
  styles: Map<string, PitcherStyle>,
  odds: BaselineOdds,
  { event, opportunity }: StyleEvent,
) {
  const hitters = new Map<string, Map<PitcherStyle, Residual>>();
  const byStyle = new Map<PitcherStyle, Residual>();
  for (const { hitter, pitcher, results } of matchups) {
    const style = styles.get(pitcher);
    const opportunities = results[opportunity];
    if (!style || !opportunities) continue;
    const expectedOdds = matchupOdds(odds, hitter, pitcher);
    const rate = expectedOdds / (1 + expectedOdds);
    const residual = {
      eventsAboveExpected: results[event] - opportunities * rate,
      information: opportunities * rate * (1 - rate),
    };
    const cells = getOrAdd(
      hitters,
      hitter,
      () => new Map<PitcherStyle, Residual>(),
    );
    addResidual(getOrAdd(cells, style, noResidual), residual);
    addResidual(getOrAdd(byStyle, style, noResidual), residual);
  }

  const responses = new Map<string, StyleResponses>();
  for (const [hitter, cells] of hitters) {
    const acrossStyles = noResidual();
    for (const [style, cell] of cells) {
      const acrossHitters = byStyle.get(style)!;
      cell.eventsAboveExpected = withoutSharedResidual(cell, acrossHitters);
      addResidual(acrossStyles, cell);
    }
    let center = 0;
    const values = Array.from(cells, ([style, cell]) => {
      const value =
        withoutSharedResidual(cell, acrossStyles) /
        (cell.information + priorNeutralInformation);
      center += (value * cell.information) / acrossStyles.information;
      return [style, value] as const;
    });
    responses.set(
      hitter,
      Object.fromEntries(
        values.map(([style, value]) => [
          style,
          roundHalfToEven(value - center, 6),
        ]),
      ),
    );
  }
  return responses;
}
