import {
  createTeam,
  neutralFactors,
  neutralPlatoon,
  neutralStealDefense,
  neutralTendencies,
  type Rates,
  type Team,
} from "@eras/engine";

export const era: Rates = {
  K: 0.18,
  BB: 0.08,
  HBP: 0.01,
  "1B": 0.15,
  "2B": 0.045,
  "3B": 0.005,
  HR: 0.03,
  GO: 0.25,
  FO: 0.2,
  LO: 0.05,
};
export function club(name: string): Team {
  return createTeam({
    name,
    lineup: [1.1, 1.14, 1.2, 1.24, 1.08, 0.98, 0.93, 0.88, 0.85].map(
      (power, i) => ({
        ...neutralPlatoon,
        tendencies: neutralTendencies,
        name: name + " " + (i + 1),
        factors: {
          ...neutralFactors,
          HR: power ** 2,
          "2B": power,
          "1B": i < 3 ? 1.1 : 0.95,
          BB: power,
        },
      }),
    ),
    staff: [
      {
        name: name + " Starter",
        ...neutralPlatoon,
        holdRunners: neutralStealDefense,
        limit: 24,
        factors: { ...neutralFactors, K: 1.1, HR: 0.92 },
      },
      {
        name: name + " Middle",
        ...neutralPlatoon,
        holdRunners: neutralStealDefense,
        limit: 8,
        factors: { ...neutralFactors, BB: 1.1 },
      },
      {
        name: name + " Relief",
        ...neutralPlatoon,
        holdRunners: neutralStealDefense,
        limit: 5,
        factors: { ...neutralFactors, K: 1.2 },
      },
      {
        ...neutralPlatoon,
        holdRunners: neutralStealDefense,
        name: name + " Long",
        limit: 30,
        factors: neutralFactors,
      },
    ],
  });
}
export const teams: [Team, Team] = [club("Hawks"), club("Bears")];
