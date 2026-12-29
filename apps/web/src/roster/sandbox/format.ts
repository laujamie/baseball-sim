import { handLabel } from "../Hand";
import { type Card } from "@eras/game";
export const role = (c: Card) =>
  (c.role === "bat" ? c.positions.join("/") || "DH" : c.role.toUpperCase()) +
  " · " +
  handLabel(c);
export const numbers = (n: number) => n.toLocaleString("en-US");
