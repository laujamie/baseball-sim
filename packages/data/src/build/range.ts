import type { AnnualLine } from "../ratings/inputs.ts";
import { hitsPrevented, outfielders } from "../ratings/range.ts";
import type { DecadeFile } from "./source-files.ts";

/** Playing time and speed, to average over a group of outfielders. */
type Outfield = { speed: number; time: number };

/**
 * Rate outfielders by their speed compared with the decade's average
 * outfielder, then credit pitchers with the outfields behind them.
 */
export function rateOutfields(input: DecadeFile, decade: number) {
  const positionsOf = (row: { team: string; id: number }) =>
    input.positions[[decade, row.team, row.id].join("/")] ?? [];
  const league: Outfield = { speed: 0, time: 0 };
  const clubs = new Map<string, Outfield>();
  const outfielderIds = new Set<number>();
  const clubKey = (row: AnnualLine) => row.year + row.team;
  for (const row of input.history) {
    if (row.role !== "bat") continue;
    const positions = positionsOf(row);
    if (!positions.includes("OF")) continue;
    outfielderIds.add(row.id);
    // Records list positions without innings, so split time evenly.
    const time = row.pa / positions.length;
    const speed = (row.tendencies.speed?.rating ?? 0) * time;
    const club = clubs.get(clubKey(row)) ?? { speed: 0, time: 0 };
    clubs.set(clubKey(row), club);
    for (const group of [league, club]) {
      group.speed += speed;
      group.time += time;
    }
  }
  if (!league.time) return;
  const average = league.speed / league.time;

  for (const row of [...input.cards, ...input.history]) {
    // Like other running ratings, range is the same at every club.
    if (row.role !== "bat" || !outfielderIds.has(row.id)) continue;
    const range = (row.tendencies.speed?.rating ?? 0) - average;
    row.tendencies.range = Math.round(range * 1000) / 1000;
  }
  for (const row of input.history) {
    const club = clubs.get(clubKey(row));
    if (row.role === "bat" || !club?.time) continue;
    const range = outfielders * (club.speed / club.time - average);
    row.hitsPrevented = hitsPrevented(range, input.annual[row.year].era);
  }
}
