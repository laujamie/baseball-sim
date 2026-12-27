import type { Card, Club, Era, Pick } from "./roster.ts";
import { cardKey } from "./selection.ts";

export type PreviousRatings = {
  datasetVersion: string;
  compatibleWith: string;
  ratings: Record<string, { factors: Card["factors"]; quality: number }>;
};

// Old saves replay from their original ratings until the user starts another season.
export function originalInputs(
  era: Era,
  picks: Pick[],
  previous: PreviousRatings,
  hard: boolean,
) {
  function rated(c: Card) {
    const values = previous.ratings[cardKey(c)];
    if (!values) throw Error("Missing original player ratings");
    return { ...c, ...values };
  }
  const original = picks.map(({ pos, c }) => ({ pos, c: rated(c) }));
  if (!hard) return { era, picks: original };
  const legends: Record<string, Club> = {};
  for (const [team, club] of Object.entries(era.legends)) {
    function restore<T extends { name: string }>(player: T, role: string) {
      if (!("id" in player)) throw Error("Missing opponent ID");
      const values = previous.ratings[[era.d, team, player.id, role].join("/")];
      if (!values) throw Error("Missing original opponent ratings");
      return { ...player, ...values };
    }
    legends[team] = {
      ...club,
      lineup: club.lineup.map((c) => restore(c, "bat")),
      rotation: club.rotation.map((c) => restore(c, "sp")),
      bullpen: club.bullpen.map((c) => restore(c, "rp")),
    };
  }
  return { era: { ...era, legends }, picks: original };
}
