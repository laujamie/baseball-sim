import { projection } from "./player-stats.ts";
import { lineupSize } from "@eras/engine";
import {
  slots,
  reserve,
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
    rows.findIndex(
      (r) =>
        !r.c && r.pos !== "BN" && (r.pos === "DH") === dh && fits(c, r.pos),
    );
  const i = free(false);
  if (i >= 0) return i;
  const dh = free(true);
  return dh >= 0
    ? dh
    : rows.findIndex((r) => !r.c && r.pos === "BN" && fits(c, r.pos));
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
      const c =
        r.pos === "BN"
          ? reserve(pool, next, team)
          : pool.find((c) => fits(c, r.pos) && !duplicate(next, c));
      if (!c) throw Error("No eligible player");
      next[i] = { pos: r.pos, c };
    }
  complete(next);
  return next;
}
export function order(rows: Slot[], era: Era) {
  const value = ({ c }: Slot) => {
    if (!c) return -1;
    const { H, BB, TB } = projection(c, era);
    return H + BB + TB;
  };
  return [
    ...rows.slice(0, lineupSize).sort((a, b) => value(b) - value(a)),
    ...rows.slice(lineupSize),
  ];
}
