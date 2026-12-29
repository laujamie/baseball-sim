import type { Card } from "@eras/game";

export function handLabel(c: Card) {
  if (c.hand === "B") return c.role === "bat" ? "S" : "B";
  return c.hand;
}
export function Hand({ card }: { card: Card }) {
  const label = handLabel(card);
  if (!label) return null;
  const action = card.role === "bat" ? "Bats" : "Throws";
  return (
    <span className="playerHand" title={action + " " + label}>
      {label}
    </span>
  );
}
