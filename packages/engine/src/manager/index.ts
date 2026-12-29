import type { Player, Team } from "../model.ts";
import { selectBatter } from "./batting.ts";
import { preparePitching, type History, type Staff } from "./pitching.ts";
export type { Staff, History } from "./pitching.ts";

export function manage(
  card: {
    name: string;
    lineup: Player[];
    bench?: Player[];
    positions?: string[];
    starter: Staff;
    bullpen: Staff[];
  },
  history: History,
  day: number,
  seed: number,
) {
  const { staff, selectPitcher, finish } = preparePitching(
    card,
    history,
    day,
    seed,
  );
  const team: Team = {
    name: card.name,
    lineup: card.lineup,
    bench: card.bench,
    positions: card.positions,
    selectBatter,
    staff,
    selectPitcher,
  };
  return { team, staff, finish };
}
