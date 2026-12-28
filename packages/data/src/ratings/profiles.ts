import {
  lineupSize,
  benchSize,
  inferPositions,
  rotationSize,
  bullpenSize,
  gamesPerSeason,
  type Rates,
} from "@eras/engine";
const rolePriorGames = 8;
const opponentDraws = 500;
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

export const codes = [
  "ARI",
  "ATH",
  "ATL",
  "BAL",
  "BOS",
  "CHC",
  "CHW",
  "CIN",
  "CLE",
  "COL",
  "DET",
  "HOU",
  "KCR",
  "LAA",
  "LAD",
  "MIA",
  "MIL",
  "MIN",
  "NYM",
  "NYY",
  "PHI",
  "PIT",
  "SDP",
  "SEA",
  "SFG",
  "STL",
  "TBR",
  "TEX",
  "TOR",
  "WSN",
] as const;
export type Code = (typeof codes)[number];
export type Card = {
  id: number;
  name: string;
  team: Code;
  decade: number;
  years: number[];
  pa: number;
  totals: [number, number, number, number, number];
} & (
  | { role: "bat" }
  | {
      role: "sp" | "rp";
      g: number;
      sv: number;
      holds: number;
    }
);
export function createFranchise(
  cards: Card[],
  team: Code,
  decade: number,
  era: Rates,
  rate: (card: Card, era: Rates) => Rates,
  positions: Record<string, string[]>,
) {
  const pool = cards
    .filter((c) => c.team === team && c.decade === decade)
    .sort((a, b) => b.pa - a.pa || a.id - b.id);
  const hitters = pool
    .filter((c) => c.role === "bat")
    .slice(0, lineupSize + benchSize)
    .map((c) => ({
      name: c.name,
      factors: rate(c, era),
      positions: positions[[decade, team, c.id].join("/")] ?? [],
    }));
  const lineup = hitters.slice(0, lineupSize),
    bench = hitters.slice(lineupSize);
  function staff(role: "sp" | "rp", count: number, skip: number[]) {
    return pool
      .filter((c) => c.role === role && !skip.includes(c.id))
      .slice(0, count)
      .map((c) => {
        if (c.role === "bat") throw Error("Expected pitcher");
        const factors = rate(c, era),
          work = c.pa / c.g;
        return {
          id: c.id,
          name: c.name,
          factors,
          work,
          ...pitchingProfile(factors, work, c),
        };
      });
  }
  const rotation = staff("sp", rotationSize, []);
  const bullpen = staff(
    "rp",
    bullpenSize,
    rotation.map((c) => c.id),
  );
  if (
    lineup.length !== lineupSize ||
    rotation.length !== rotationSize ||
    bullpen.length !== bullpenSize
  )
    throw Error("Incomplete roster " + team);
  return {
    lineup,
    bench,
    positions: inferPositions(lineup),
    rotation,
    bullpen,
  };
}

export function schedule() {
  const gamesPerDay = codes.length / 2;
  const cycle = codes.length - 1;
  const fullCycles = Math.floor(gamesPerSeason / cycle);
  const finalCycleStart = fullCycles * cycle;
  // Only the tail of the last full cycle lacks a reverse fixture.
  const unpairedStart = finalCycleStart - cycle + (gamesPerSeason % cycle);
  const gamesBetweenRestDays = 6;
  const ring = [...codes];
  const games: { day: number; away: Code; home: Code }[] = [];
  const unpaired = new Map(codes.map((c) => [c, new Set<number>()]));
  for (let r = 0; r < gamesPerSeason; r++) {
    for (let i = 0; i < gamesPerDay; i++) {
      const [away, home] =
        Math.floor(r / cycle) % 2
          ? [ring[cycle - i], ring[i]]
          : [ring[i], ring[cycle - i]];
      if (r >= unpairedStart && r < finalCycleStart)
        for (const c of [away, home]) unpaired.get(c)!.add(games.length);
      games.push({ day: r + Math.floor(r / gamesBetweenRestDays), away, home });
    }
    ring.splice(1, 0, ring.pop()!);
  }
  // Each club has even unpaired degree. Closed walks give it equal home and away games.
  for (let c of codes) {
    while (unpaired.get(c)!.size) {
      const i = unpaired.get(c)!.values().next().value!;
      const g = games[i];
      if (g.home === c) [g.home, g.away] = [g.away, g.home];
      for (const t of [g.home, g.away]) unpaired.get(t)!.delete(i);
      c = g.home;
    }
  }
  return games;
}
export function yearDraws(annual: Record<number, { games: number }>) {
  const pool = Object.entries(annual);
  const total = pool.reduce((n, [, season]) => n + season.games, 0);
  return Array.from({ length: opponentDraws }, (_, seed) => {
    let target = ((seed + 0.5) * total) / opponentDraws;
    return Number(pool.find(([, p]) => (target -= p.games) < 0)![0]);
  });
}
