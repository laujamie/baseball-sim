import { pitcherStyles, type PitchProfile } from "@eras/engine";
import { getOrAdd } from "./collections.ts";
import { round } from "./numbers.ts";
import type { Matchup, PitchLine, ResultLine } from "./pitch-season.ts";

export type PitcherStyle = (typeof pitcherStyles)[number];
export type StyleResponses = Partial<Record<PitcherStyle, number>>;
/** An outcome, the opportunities it is measured against, and their priors. */
export type StyleEvent = {
  event: keyof ResultLine;
  opportunity: keyof ResultLine;
  priors: { hitter: number; pitcher: number };
};

/** Information added to keep noisy splits close to neutral. */
const priorInformation = 500;

/**
 * Pick a pitcher's most distinctive trait. Departures from the decade's mix are
 * scaled so rare outcomes can compete with common ones. These are descriptive
 * labels, not pitch types.
 */
export function pitcherStyle(profile: PitchProfile): PitcherStyle {
  const scores: Record<PitcherStyle, number> = {
    whiff: (profile.S - 1) / 0.18,
    called: (profile.C - 1) / 0.12,
    ground: (profile.ground - 1) / 0.12,
    fly: (profile.fly - 1) / 0.12,
    control: (1 - profile.B) / 0.05,
    contact: (profile.X - 1) / 0.1,
  };
  return pitcherStyles.reduce((best, style) =>
    scores[style] > scores[best] ? style : best,
  );
}

export type BaselineOdds = {
  hitters: Map<string, number>;
  pitchers: Map<string, number>;
};

/** Multiply a hitter's odds by a pitcher's to predict their matchup. */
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
    // A pitcher's odds are relative to the league.
    pitchers: mapValues(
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

/** Results above expectation, and how much evidence they rest on. */
type Residual = { difference: number; information: number };
const noResidual = (): Residual => ({ difference: 0, information: 0 });

function addResidual(total: Residual, { difference, information }: Residual) {
  total.difference += difference;
  total.information += information;
}

/**
 * Estimate how each hitter fares against each style, in log odds. This is one
 * regularized logistic update, centered within hitter and style.
 */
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
    const matchupOdds = odds.hitters.get(hitter)! * odds.pitchers.get(pitcher)!;
    const rate = matchupOdds / (1 + matchupOdds);
    const residual = {
      difference: results[event] - opportunities * rate,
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
    // Remove baseline misses shared by everyone facing that style.
    const total = noResidual();
    for (const [style, cell] of cells) {
      const shared = byStyle.get(style)!;
      cell.difference -=
        (cell.information * shared.difference) / shared.information;
      addResidual(total, cell);
    }
    // Then remove the hitter's own average miss.
    let center = 0;
    const values = Array.from(cells, ([style, cell]) => {
      const difference =
        cell.difference -
        (cell.information * total.difference) / total.information;
      const value = difference / (cell.information + priorInformation);
      center += (value * cell.information) / total.information;
      return [style, value] as const;
    });
    responses.set(
      hitter,
      Object.fromEntries(
        values.map(([style, value]) => [style, round(value - center, 6)]),
      ),
    );
  }
  return responses;
}
