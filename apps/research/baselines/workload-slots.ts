import { sum } from "@eras/data/import";
import type { AnnualLine } from "@eras/data/node";
import type { Rates } from "@eras/engine";

/** A lineup or staff spot, blended from the players who filled it. */
export type Slot = {
  name: string;
  pa: number;
  pitches: number;
  events: Pick<Rates, "K" | "BB" | "HBP" | "HR" | "1B" | "2B" | "3B">;
  g: number;
  sv: number;
  holds: number;
};
const totals = [
  "pa",
  "games",
  "saves",
  "holds",
  "K",
  "BB",
  "HBP",
  "HR",
  "hits",
  "doubles",
  "triples",
] as const;

/**
 * Divide a club's work evenly among its spots, filling them from the busiest
 * player down. A player who did more than one spot's work carries over.
 *
 * Names already in `used` are skipped, and chosen names are added to it.
 */
export function blendSlots(
  players: AnnualLine[],
  size: number,
  used: Set<string>,
): Slot[] {
  const unit = players[0].role === "bat" ? "pa" : "games";
  const width = sum(players.map((player) => player[unit])) / size;
  const ordered = players.toSorted((a, b) => b[unit] - a[unit]);
  const slots = Array.from({ length: size }, () => ({
    ...Object.fromEntries(totals.map((field) => [field, 0])),
    pitches: 0,
  })) as Record<(typeof totals)[number] | "pitches", number>[];
  const shares: { overlap: number; slot: number; name: string }[] = [];
  let start = 0;
  for (const player of ordered) {
    const end = start + player[unit];
    slots.forEach((total, slot) => {
      const overlap =
        Math.min(end, (slot + 1) * width) - Math.max(start, slot * width);
      if (overlap <= 0) return;
      shares.push({ overlap, slot, name: player.name });
      if (player.role !== "bat")
        total.pitches += (player.pitches * overlap) / player[unit];
      for (const field of totals)
        total[field] += (player[field] * overlap) / player[unit];
    });
    start = end;
  }

  // Name each spot after the unused player who did most of its work.
  const names = new Map<number, string>();
  for (const { slot, name } of shares.toSorted(
    (a, b) => b.overlap - a.overlap,
  )) {
    if (names.has(slot) || used.has(name)) continue;
    names.set(slot, name);
    used.add(name);
  }
  return slots.map((total, slot) => {
    // One busy reliever can cover several spots. Use the next regular once.
    const name =
      names.get(slot) ?? ordered.find((player) => !used.has(player.name))?.name;
    if (!name) throw Error("Too few players to fill every spot");
    used.add(name);
    const { K, BB, HBP, HR, doubles, triples, hits } = total;
    // Splitting players leaves rounding errors just below zero.
    const events = {
      K,
      BB,
      HBP,
      HR,
      "2B": Math.max(0, doubles),
      "3B": Math.max(0, triples),
      "1B": Math.max(0, hits - HR - doubles - triples),
    };
    return {
      name,
      pa: total.pa,
      pitches: total.pitches,
      events,
      g: total.games,
      sv: total.saves,
      holds: total.holds,
    };
  });
}
