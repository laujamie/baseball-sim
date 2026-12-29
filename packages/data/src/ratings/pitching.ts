import type { Rates } from "@eras/engine";
const rolePriorGames = 8;
const walkPenalty = 0.45;
const homerPenalty = 0.55;

export function pitchingProfile(
  factors: Rates,
  work: number,
  stats: { g: number; sv: number; holds: number },
) {
  const games = stats.g + rolePriorGames;
  return {
    limit: Math.max(3, Math.round(work)),
    quality: factors.K - walkPenalty * factors.BB - homerPenalty * factors.HR,
    closer: stats.sv / games,
    setup: stats.holds / games,
  };
}
