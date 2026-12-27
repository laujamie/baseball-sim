export const battingPositions = [
  "C",
  "1B",
  "2B",
  "3B",
  "SS",
  "OF",
  "OF",
  "OF",
  "DH",
] as const;
export const lineupSize = battingPositions.length;
export const rotationSize = 5;
export const bullpenSize = 8;
export const bullpenStart = lineupSize + rotationSize;
export const rosterSize = bullpenStart + bullpenSize;

export const regulationInnings = 9;
export const outsPerInning = 3;
export const automaticRunnerFrom = 2020;
export const gamesPerSeason = 162;
export const playoffTeams = 4;
export const playoffRounds = Math.log2(playoffTeams);
export const seriesWins = 4;
