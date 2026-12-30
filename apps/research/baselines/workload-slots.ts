import { sum } from "@eras/data/import";
import type { AnnualLine } from "@eras/data/node";
import type { Rates } from "@eras/engine";

export type Slot = {
  name: string;
  pa: number;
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

type Share = { overlap: number; slot: number; name: string };

function nameSlotsByLargestShare(shares: Share[], usedNames: Set<string>) {
  const names = new Map<number, string>();
  const largestFirst = shares.toSorted((a, b) => b.overlap - a.overlap);
  for (const { slot, name } of largestFirst) {
    if (names.has(slot) || usedNames.has(name)) continue;
    names.set(slot, name);
    usedNames.add(name);
  }
  return names;
}

function clearNegativeRoundingError(value: number) {
  return Math.max(0, value);
}

export function blendSlots(
  players: AnnualLine[],
  size: number,
  usedNames: Set<string>,
): Slot[] {
  const unit = players[0].role === "bat" ? "pa" : "games";
  const workPerSlot = sum(players.map((player) => player[unit])) / size;
  const busiestFirst = players.toSorted((a, b) => b[unit] - a[unit]);
  const slots = Array.from({ length: size }, () =>
    Object.fromEntries(totals.map((field) => [field, 0])),
  ) as Record<(typeof totals)[number], number>[];
  const shares: Share[] = [];
  let start = 0;
  for (const player of busiestFirst) {
    const end = start + player[unit];
    slots.forEach((total, slot) => {
      const overlap =
        Math.min(end, (slot + 1) * workPerSlot) -
        Math.max(start, slot * workPerSlot);
      if (overlap <= 0) return;
      shares.push({ overlap, slot, name: player.name });
      for (const field of totals)
        total[field] += (player[field] * overlap) / player[unit];
    });
    start = end;
  }

  const names = nameSlotsByLargestShare(shares, usedNames);
  return slots.map((total, slot) => {
    const busiestUnused = busiestFirst.find(
      (player) => !usedNames.has(player.name),
    );
    const name = names.get(slot) ?? busiestUnused?.name;
    if (!name) throw Error("Too few players to fill every spot");
    usedNames.add(name);
    const { K, BB, HBP, HR, doubles, triples, hits } = total;
    const events = {
      K,
      BB,
      HBP,
      HR,
      "2B": clearNegativeRoundingError(doubles),
      "3B": clearNegativeRoundingError(triples),
      "1B": clearNegativeRoundingError(hits - HR - doubles - triples),
    };
    return {
      name,
      pa: total.pa,
      events,
      g: total.games,
      sv: total.saves,
      holds: total.holds,
    };
  });
}
