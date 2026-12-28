import type { Rates, Team } from "@eras/engine";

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
  return {
    name,
    lineup: [1.1, 1.14, 1.2, 1.24, 1.08, 0.98, 0.93, 0.88, 0.85].map(
      (power, i) => ({
        name: name + " " + (i + 1),
        factors: {
          HR: power ** 2,
          "2B": power,
          "1B": i < 3 ? 1.1 : 0.95,
          BB: power,
        },
      }),
    ),
    staff: [
      { name: name + " Starter", limit: 24, factors: { K: 1.1, HR: 0.92 } },
      { name: name + " Middle", limit: 8, factors: { BB: 1.1 } },
      { name: name + " Relief", limit: 5, factors: { K: 1.2 } },
      { name: name + " Long", limit: 30, factors: {} },
    ],
  };
}
export const teams: [Team, Team] = [club("Hawks"), club("Bears")];
