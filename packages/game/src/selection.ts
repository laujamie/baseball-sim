import { lineupSize, matchup } from "@eras/engine";
import {
  slots,
  validPositions,
  fits,
  roster,
  type Card,
  type Era,
  type Pick,
} from "./roster.ts";

export type Slot = { pos: string; c: Card | null };
export const empty = (): Slot[] => slots.map((pos) => ({ pos, c: null }));
export function period(decade: number) {
  if (decade === 2020) return "2020–26";
  return `${decade}–${String(decade + 9).slice(-2)}`;
}
export const cardKey = (c: Card) => [c.source, c.team, c.id, c.role].join("/");

export function duplicate(slots: Slot[], card: Card, except = -1) {
  return slots.some(
    ({ c }, i) =>
      i !== except &&
      c?.id === card.id &&
      (c.role === "bat") === (card.role === "bat"),
  );
}

export function target(rows: Slot[], c: Card, chosen = -1) {
  if (duplicate(rows, c, chosen)) return -1;
  if (chosen >= 0) return fits(c, rows[chosen].pos) ? chosen : -1;
  const free = (dh: boolean) =>
    rows.findIndex((r) => !r.c && (r.pos === "DH") === dh && fits(c, r.pos));
  const i = free(false);
  return i < 0 ? free(true) : i;
}

export function validate(rows: Slot[]) {
  if (!validPositions(rows)) throw Error("Invalid sandbox roster");
  for (const [i, { pos, c }] of rows.entries()) {
    if (!c) continue;
    if (!fits(c, pos) || duplicate(rows, c, i))
      throw Error("Invalid sandbox roster");
  }
}

export function complete(rows: Slot[]) {
  validate(rows);
  if (rows.some((r) => !r.c)) throw Error("Fill all positions before playing");
  const picks = rows as Pick[];
  roster(picks);
  return picks;
}

export function autofill(rows: Slot[], era: Era, team: string) {
  const pool = [...era.pool].sort(
    (a, b) => Number(b.team === team) - Number(a.team === team) || b.pa - a.pa,
  );
  const next = rows.slice();
  for (const [i, r] of next.entries())
    if (!r.c) {
      const c = pool.find((c) => fits(c, r.pos) && !duplicate(next, c));
      if (!c) throw Error("No eligible player");
      next[i] = { pos: r.pos, c };
    }
  complete(next);
  return next;
}
const homeRunScale = 600 / 100;
export const fields = ["H/100", "HR/600", "K%", "BB%", "TB/100"] as const;

export function rates(c: Card, e: Era, historical = false) {
  const [h, hr, k, bb, tb] = c.totals;
  if (historical)
    return [h, hr * homeRunScale, k, bb, tb].map((v) => (v * 100) / c.pa);
  const r = matchup(e.era, c, { name: "Average", factors: {} });
  const hits = r["1B"] + r["2B"] + r["3B"] + r.HR;
  return [
    hits,
    r.HR * homeRunScale,
    r.K,
    r.BB,
    hits + r["2B"] + 2 * r["3B"] + 3 * r.HR,
  ].map((v) => v * 100);
}

export function order(rows: Slot[], era: Era) {
  const value = ({ c }: Slot) => {
    if (!c) return -1;
    const [h, , , bb, tb] = rates(c, era);
    return h + bb + tb;
  };
  return [
    ...rows.slice(0, lineupSize).sort((a, b) => value(b) - value(a)),
    ...rows.slice(lineupSize),
  ];
}

export function eventRate(
  era: Era,
  card: Card,
  event: "K" | "BB" | "HR" | "1B" | "2B" | "3B",
) {
  return era.era[event] * card.factors[event];
}

export function hitRate(era: Era, card: Card) {
  return (["1B", "2B", "3B", "HR"] as const).reduce(
    (sum, event) => sum + eventRate(era, card, event),
    0,
  );
}
