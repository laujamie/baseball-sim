import type { Player, Team } from "../model.ts";
import { managers, type Manager } from "./profiles.ts";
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
  manager: Manager = "balanced",
  legacyPinchHitting = false,
) {
  const profile = managers[manager];
  const { staff, selectPitcher, finish } = preparePitching(
    card,
    history,
    day,
    seed,
    profile.starterAdjustment,
  );
  const team: Team = {
    name: card.name,
    tactics: "stealRatio" in profile ? profile : undefined,
    lineup: card.lineup,
    bench: card.bench,
    positions: card.positions,
    selectBatter: (decision) =>
      selectBatter(decision, profile.benchRatio, legacyPinchHitting),
    staff,
    selectPitcher,
  };
  return { team, staff, finish };
}
