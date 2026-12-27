import { type Card } from "@eras/game";
export const role = (c: Card) =>
  c.role === "bat" ? c.positions.join("/") || "DH" : c.role.toUpperCase();
export const numbers = (n: number) => n.toLocaleString("en-US");
export const fmt = (v: number) => v.toFixed(1);
