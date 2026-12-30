import { codes as modern } from "../teams.ts";
import { gamesPerSeason } from "@eras/engine";
const opponentDraws = 500;
export function schedule<T extends string = (typeof modern)[number]>(
  codes: readonly T[] = modern as readonly T[],
) {
  const gamesPerDay = codes.length / 2;
  const cycle = codes.length - 1;
  const fullCycles = Math.floor(gamesPerSeason / cycle);
  const finalCycleStart = fullCycles * cycle;
  // After paired cycles, either the partial cycle or the unmatched tail
  // of the preceding full cycle needs balancing.
  const unpairedStart =
    fullCycles % 2
      ? finalCycleStart - cycle + (gamesPerSeason % cycle)
      : finalCycleStart;
  const unpairedEnd = fullCycles % 2 ? finalCycleStart : gamesPerSeason;
  const gamesBetweenRestDays = 6;
  const ring = [...codes];
  const games: { day: number; away: T; home: T }[] = [];
  const unpaired = new Map(codes.map((c) => [c, new Set<number>()]));
  for (let r = 0; r < gamesPerSeason; r++) {
    for (let i = 0; i < gamesPerDay; i++) {
      const [away, home] =
        Math.floor(r / cycle) % 2
          ? [ring[cycle - i], ring[i]]
          : [ring[i], ring[cycle - i]];
      if (r >= unpairedStart && r < unpairedEnd)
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
