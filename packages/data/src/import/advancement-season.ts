import type { speedEffects } from "@eras/engine";
import { openArchive } from "./archives.ts";
import { getOrAdd } from "./collections.ts";
import { selectColumns } from "./csv.ts";
import { readBaseOutState, readPlays } from "./plays.ts";

const play = selectColumns(
  "gid event gametype inning top_bot batter bathand outs_pre pa",
  "br1_pre br2_pre br3_pre br1_post br2_post br3_post run1 run2 run3",
  "brout1 brout2 brout3 single double triple hr fly line bip bunt gdp firstf",
);
const bases = [play.br1_pre, play.br2_pre, play.br3_pre] as const;
const basesAfter = [play.br1_post, play.br2_post, play.br3_post];
const runs = [play.run1, play.run2, play.run3];
const runnerOuts = [play.brout1, play.brout2, play.brout3];

export type AdvanceKind = keyof typeof speedEffects;
/** How often a player took an extra base in one situation. */
export type AdvanceLine = {
  kind: AdvanceKind;
  chances: number;
  taken: number;
};
/** Keyed by player, then by kind and situation. */
export type AdvancementSeason = Map<string, Map<string, AdvanceLine>>;

/** Count each runner's chances to take an extra base in a regular season. */
export async function readAdvancementSeason(
  year: number,
): Promise<AdvancementSeason> {
  const players: AdvancementSeason = new Map();
  const archive = await openArchive(year);
  for (const row of await readPlays(archive, year, play)) {
    if (!row.equals(play.gametype, "regular") || !row.isSet(play.pa)) continue;
    // Walk-offs stop runners who would have kept going.
    if (row.integer(play.inning) >= 9 && row.isSet(play.top_bot)) continue;
    const state = readBaseOutState(row, play.outs_pre, bases);
    if (state % 8 === 0) continue;

    function record(
      kind: AdvanceKind,
      player: string,
      detail: string,
      taken: boolean,
    ) {
      const lines = getOrAdd(players, player, () => new Map());
      const line = getOrAdd(lines, `${kind}/${state}/${detail}`, () => ({
        kind,
        chances: 0,
        taken: 0,
      }));
      line.chances++;
      line.taken += Number(taken);
    }
    /** Record whether the runner on a base got at least as far as the target. */
    function advance(kind: AdvanceKind, base: number, target: number) {
      const runner = row.text(bases[base]);
      if (!runner) return;
      const scored = !row.isEmpty(runs[base]);
      const reached = basesAfter.findIndex((c) => row.equals(c, runner));
      const fielder = row.text(runnerOuts[base]);
      const out = fielder !== "" && fielder !== "0";
      // The third out elsewhere can hide where this runner finished.
      if (!scored && reached < 0 && !out) return;
      const taken = scored || (!out && reached >= target);
      record(kind, runner, row.text(play.firstf), taken);
    }

    const single = row.isSet(play.single);
    const double = row.isSet(play.double);
    const hit =
      single || double || row.isSet(play.triple) || row.isSet(play.hr);
    const bunt = row.isSet(play.bunt);
    const inAir = row.isSet(play.fly) || row.isSet(play.line);
    const fewerThanTwoOuts = row.integer(play.outs_pre) < 2;
    if (single && !bunt) {
      advance("firstToThird", 0, 2);
      advance("secondToHome", 1, 3);
    } else if (double) advance("firstToHome", 0, 3);
    else if (hit || !fewerThanTwoOuts) continue;
    else if (inAir && ["7", "8", "9"].includes(row.text(play.firstf))) {
      advance("tagFromThird", 2, 3);
      if (row.isEmpty(play.br3_pre)) advance("tagFromSecond", 1, 2);
    } else if (
      row.isSet(play.bip) &&
      !inAir &&
      !bunt &&
      !row.isEmpty(play.br1_pre)
    )
      record(
        "avoidDoublePlay",
        row.text(play.batter),
        row.text(play.bathand),
        !row.isSet(play.gdp),
      );
  }
  return players;
}
