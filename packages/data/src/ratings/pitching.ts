import { pitchesPerBatter, type Rates } from "@eras/engine";
const rolePriorGames = 8;
const walkPenalty = 0.45;
const homerPenalty = 0.55;

export function pitchingProfile(
  factors: Rates,
  battersPerGame: number,
  stats: { pitches?: number; g: number; sv: number; holds: number },
) {
  const games = stats.g + rolePriorGames;
  return {
    limit: Math.max(3, Math.round(battersPerGame)),
    pitchesPerGame: stats.pitches
      ? stats.pitches / stats.g
      : battersPerGame * pitchesPerBatter,
    quality: factors.K - walkPenalty * factors.BB - homerPenalty * factors.HR,
    closer: stats.sv / games,
    setup: stats.holds / games,
  };
}
