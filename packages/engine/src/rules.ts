import type { Team } from "./model.ts";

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
export const benchStart = bullpenStart + bullpenSize;
export const benchSize = 4;
export const rosterSize = benchStart + benchSize;

export const regulationInnings = 9;
export const outsPerInning = 3;
export const automaticRunnerFrom = 2020;
export const gamesPerSeason = 162;
export const playoffTeams = 12;
export const playoffRounds = 4;

// Standalone simulations can build a team here. Season rosters are checked
// when their lineups and rotations are assembled.
export function createTeam(team: Team): Team {
  if (team.lineup.length !== lineupSize)
    throw Error("Invalid lineup for " + team.name);
  if (team.bench && team.bench.length > benchSize)
    throw Error("Oversized bench for " + team.name);
  if (!team.staff.length) throw Error("Missing pitcher for " + team.name);
  return team;
}

// Historical orders lack fielding assignments. Match as many fielders as possible
// before assigning the DH. Leave unmatched all-decade slots ineligible for swaps.
export function inferPositions(lineup: { positions?: string[] }[], dh = -1) {
  const assignments = Array<number>(lineup.length).fill(-1);
  function assign(field: number, seen: Set<number>): boolean {
    for (const [i, h] of lineup.entries()) {
      if (
        i === dh ||
        seen.has(i) ||
        !h.positions?.includes(battingPositions[field])
      )
        continue;
      seen.add(i);
      if (assignments[i] === -1 || assign(assignments[i], seen)) {
        assignments[i] = field;
        return true;
      }
    }
    return false;
  }
  for (let field = 0; field < lineupSize - 1; field++) assign(field, new Set());
  const designated = dh >= 0 ? dh : assignments.indexOf(-1);
  return assignments.map((field, i) =>
    i === designated ? "DH" : (battingPositions[field] ?? ""),
  );
}
