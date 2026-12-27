export const normalizeSearch = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

import { cardTeam, teams } from "./teams.ts";
import type { Card } from "./index.ts";

export function playerSearchText(card: Card) {
  return normalizeSearch(
    [card.name, card.team, teams[card.team], cardTeam(card)].join(" "),
  );
}
