import type { Batter, Team } from "../model.ts";
import { managers, type Manager } from "./profiles.ts";
import { selectBatter } from "./batting.ts";
import { preparePitching, type History, type Staff } from "./pitching.ts";
export type { Staff, History } from "./pitching.ts";

export function manage(
  card: {
    name: string;
    lineup: Batter[];
    bench?: Batter[];
    positions?: string[];
    starter: Staff;
    bullpen: Staff[];
  },
  history: History,
  day: number,
  seed: number,
  manager: Manager = "balanced",
  context?: { year: number; postseason: boolean },
) {
  const profile = managers[manager];
  const { staff, selectPitcher, protectStarter, finish } = preparePitching(
    card,
    history,
    day,
    seed,
    profile.starterAdjustment,
    context,
  );
  const team: Team = {
    name: card.name,
    tactics: "stealRatio" in profile ? profile : undefined,
    lineup: card.lineup,
    bench: card.bench,
    positions: card.positions,
    selectBatter(decision) {
      if (decision.battingStarter && protectStarter(decision.battingStarter))
        return decision.current;
      return selectBatter(decision, profile.benchRatio);
    },
    staff,
    selectPitcher,
  };
  return { team, staff, finish };
}
