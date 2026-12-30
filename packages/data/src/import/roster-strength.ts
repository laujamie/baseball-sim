import { getOrAdd, increment } from "./collections.ts";
import { sum } from "./numbers.ts";

/** Runs relative to an out, in hundredths of a run. */
const runValues = {
  onBase: 59,
  hit: 74,
  double: 31,
  triple: 59,
  homer: 94,
};
/** Exponent in the Pythagorean win formula. */
const pythagorean = 1.83;

export type OffenseLine = {
  pa: number;
  hits: number;
  doubles: number;
  triples: number;
  homers: number;
  walks: number;
  hitByPitch: number;
};
/** A manager's time with a club in one season. */
export type ManagerStint = { year: number; club: string; manager: string };
type PlayerSeason = { value: number; pa: number };
type StintUsage = { year: number; players: Map<PlayerSeason, number> };

export function stintKey({ year, club, manager }: ManagerStint) {
  return [year, club, manager].join("/");
}

/**
 * Estimate runs per game from the players a manager used, independent of how
 * their hits were sequenced.
 */
export class RosterStrength {
  private readonly seasons = new Map<number, Map<string, PlayerSeason>>();
  private readonly usage = new Map<string, StintUsage>();

  add(stint: ManagerStint, player: string, line: OffenseLine) {
    const season = getOrAdd(
      this.seasons,
      stint.year,
      () => new Map<string, PlayerSeason>(),
    );
    const total = getOrAdd(season, player, () => ({ value: 0, pa: 0 }));
    total.pa += line.pa;
    total.value +=
      runValues.onBase * (line.walks + line.hitByPitch) +
      runValues.hit * line.hits +
      runValues.double * line.doubles +
      runValues.triple * line.triples +
      runValues.homer * line.homers;
    const { players } = getOrAdd(this.usage, stintKey(stint), () => ({
      year: stint.year,
      players: new Map<PlayerSeason, number>(),
    }));
    increment(players, total, line.pa);
  }

  /** Runs per game for each stint, given the league's scoring that season. */
  runsPerGame(league: Map<number, { games: number; runs: number }>) {
    const rates = new Map<string, number>();
    for (const [stint, { year, players }] of this.usage) {
      const used = sum([...players.values()]);
      if (!used) continue;
      // Rate each player on their whole season, weighted by use in this stint.
      let value = 0;
      for (const [player, pa] of players)
        if (pa) value += (pa * player.value) / player.pa;
      // Center on that year's scoring and opportunities.
      const everyone = [...this.seasons.get(year)!.values()];
      const leagueValue = sum(everyone.map((player) => player.value));
      const leaguePa = sum(everyone.map((player) => player.pa));
      const aboveAverage = (value / used) * leaguePa - leagueValue;
      const { runs, games } = league.get(year)!;
      rates.set(stint, (runs + aboveAverage / 100) / games);
    }
    return rates;
  }
}

/** Share of games a club should win, or even odds without both estimates. */
export function expectedShare(scored?: number, allowed?: number) {
  if (scored === undefined || allowed === undefined) return 0.5;
  const ratio = Math.max(0.1, allowed) / Math.max(0.1, scored);
  return 1 / (1 + ratio ** pythagorean);
}
