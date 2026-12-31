import { schedule, codes, loadDecade } from "@eras/data/node";
import {
  drawSeed,
  seeded,
  simulate,
  manage,
  eraRules,
  type History,
} from "@eras/engine";
import { blendedOpponents } from "../baselines/opponents.ts";

const games = schedule();
export function hookSeasons(decade: number) {
  const { era, running } = loadDecade(decade);
  const rules = eraRules(running, decade);
  const rivals = blendedOpponents(decade, era);
  return function replay(
    year: number,
    seed: number,
    ceiling: number,
    allowance: number,
  ) {
    const teams = rivals[year];
    const random = seeded(seed);
    const pitches: number[] = [];
    const clubs = new Map(
      codes.map((code) => [
        code,
        { rotation: 0, history: new Map() as History },
      ]),
    );
    for (const { day, away, home } of games) {
      const sides = [away, home].map((code) => {
        const team = teams.get(code)!,
          club = clubs.get(code)!;
        const starter = team.rotation[club.rotation++ % team.rotation.length];
        return manage(
          { ...team, starter },
          club.history,
          day,
          drawSeed(random),
          undefined,
          {
            year,
            postseason: false,
            hook: { ceiling, allowance, reduction: 0 },
          },
        );
      });
      const { boxes } = simulate(
        [sides[0].team, sides[1].team],
        era,
        drawSeed(random),
        false,
        rules,
      );
      for (const [i, box] of boxes.entries()) {
        sides[i].finish(box.pitchers);
        pitches.push(box.pitchers[0].pitches);
      }
    }
    return pitches;
  };
}
