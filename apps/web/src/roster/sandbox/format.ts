import { handLabel } from "../Hand";
import { type Card } from "@eras/game";
export const role = (c: Card) =>
  (c.role === "bat" ? c.positions.join("/") || "DH" : c.role.toUpperCase()) +
  " · " +
  handLabel(c);
/** Runs compared with an average player, such as "+12" or "−8". */
export function signed(n: number) {
  const rounded = Math.round(n);
  if (!rounded) return "0";
  return (rounded > 0 ? "+" : "−") + Math.abs(rounded);
}
export const numbers = (n: number) => n.toLocaleString("en-US");
