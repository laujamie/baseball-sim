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
    <span
      className="inline-block align-middle text-muted text-[12px] font-bold leading-[16px] min-w-[17px] text-center [border:1px_solid_var(--color-rule)] rounded-[4px]"
      title={action + " " + label}
    >
      {label}
    </span>
  );
}
