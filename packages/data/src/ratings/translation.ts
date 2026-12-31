import type { Card } from "../index.ts";
import { events } from "@eras/engine";

// A balance setting for moving early cards forward, not a historical estimate.
// Blend event multipliers toward 1 so average players stay average.
export function translateCard(card: Card, target: number): Card {
  const gap = Math.min(target, 1980) - card.source;
  if (gap <= 0) return card;
  const retain = 1 - Math.min(1, gap / 80) * (card.role === "bat" ? 0.6 : 0.25);
  const factors = { ...card.factors };
  for (const event of events)
    factors[event] = 1 + retain * (factors[event] - 1);
  if (card.role === "bat") return { ...card, factors };
  // Relief selection uses the same linear combination of event factors.
  return { ...card, factors, quality: card.quality * retain };
}
