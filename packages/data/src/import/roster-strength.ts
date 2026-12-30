import { getOrAdd, increment } from "./collections.ts";
import { sum } from "./numbers.ts";

const hundredthsOfRunsAboveOut = {
  onBase: 59,
  hit: 74,
  double: 31,
  triple: 59,
  homer: 94,
};
const pythagoreanExponent = 1.83;
export const evenOdds = 0.5;

export type OffenseLine = {
  pa: number;
  hits: number;
  doubles: number;
  triples: number;
  homers: number;
  walks: number;
  hitByPitch: number;
};
export type ManagerStint = { year: number; club: string; manager: string };
type PlayerSeason = { value: number; pa: number };
type StintUsage = { year: number; players: Map<PlayerSeason, number> };

export function stintKey({ year, club, manager }: ManagerStint) {
  return [year, club, manager].join("/");
}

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
      hundredthsOfRunsAboveOut.onBase * (line.walks + line.hitByPitch) +
      hundredthsOfRunsAboveOut.hit * line.hits +
      hundredthsOfRunsAboveOut.double * line.doubles +
      hundredthsOfRunsAboveOut.triple * line.triples +
      hundredthsOfRunsAboveOut.homer * line.homers;
    const { players } = getOrAdd(this.usage, stintKey(stint), () => ({
      year: stint.year,
      players: new Map<PlayerSeason, number>(),
    }));
    increment(players, total, line.pa);
  }

  estimateRunsPerGame(
    leagueScoring: Map<number, { games: number; runs: number }>,
  ) {
    const rates = new Map<string, number>();
    for (const [stint, { year, players }] of this.usage) {
      const used = sum([...players.values()]);
      if (!used) continue;
      let valueAtFullSeasonRates = 0;
      for (const [player, paInStint] of players)
        if (paInStint)
          valueAtFullSeasonRates += (paInStint * player.value) / player.pa;
      const everyone = [...this.seasons.get(year)!.values()];
      const leagueValue = sum(everyone.map((player) => player.value));
      const leaguePa = sum(everyone.map((player) => player.pa));
      const aboveLeague =
        (valueAtFullSeasonRates / used) * leaguePa - leagueValue;
      const { runs, games } = leagueScoring.get(year)!;
      rates.set(stint, (runs + aboveLeague / 100) / games);
    }
    return rates;
  }
}

export function expectedWinShare(scored?: number, allowed?: number) {
  if (scored === undefined || allowed === undefined) return evenOdds;
  const ratio = Math.max(0.1, allowed) / Math.max(0.1, scored);
  return 1 / (1 + ratio ** pythagoreanExponent);
}
