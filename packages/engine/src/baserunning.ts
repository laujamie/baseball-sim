import type { Event, Bases, Runner, Random } from "./matchup.ts";
const fallbackChances = {
  secondToHomeOnSingle: 0.58,
  secondToHomeWithTwoOuts: 0.8,
  firstToThirdOnSingle: 0.3,
  firstToHomeOnDouble: 0.45,
  firstToHomeWithTwoOuts: 0.75,
  groundBallDoublePlay: 0.32,
  sacrificeFly: 0.55,
};
export function resolve(
  event: Event,
  before: Bases,
  outs: number,
  batter: Runner,
  random: Random,
  needed = Infinity,
  advancement = 0,
) {
  const bases: Bases = [...before];
  const scored: Runner[] = [];
  let dp = false,
    sf = false;
  if (event === "BB" || event === "HBP") {
    let forced: Runner | null = batter;
    for (let i = 0; i < 3 && forced; i++) {
      const previous: Runner | null = bases[i];
      bases[i] = forced;
      forced = previous;
    }
    if (forced) scored.push(forced);
  } else if (["1B", "2B", "3B", "HR"].includes(event)) {
    const distance = event === "HR" ? 4 : Number(event[0]);
    for (let i = 2; i >= 0; i--) {
      const runner = bases[i];
      if (!runner) continue;
      bases[i] = null;
      let dest = i + distance;
      if (
        event === "1B" &&
        i === 1 &&
        random() <
          (outs === 2
            ? fallbackChances.secondToHomeWithTwoOuts
            : fallbackChances.secondToHomeOnSingle) +
            advancement
      )
        dest++;
      if (
        event === "1B" &&
        i === 0 &&
        !bases[2] &&
        random() < fallbackChances.firstToThirdOnSingle + advancement
      )
        dest++;
      if (
        event === "2B" &&
        i === 0 &&
        random() <
          (outs === 2
            ? fallbackChances.firstToHomeWithTwoOuts
            : fallbackChances.firstToHomeOnDouble) +
            advancement
      )
        dest++;
      if (dest >= 3) scored.push(runner);
      else bases[dest] = runner;
    }
    if (event === "HR") scored.push(batter);
    else {
      bases[distance - 1] = batter;
      if (scored.length > needed) scored.length = needed;
    }
  } else {
    if (
      outs < 2 &&
      event === "GO" &&
      bases[0] &&
      random() < fallbackChances.groundBallDoublePlay
    ) {
      dp = true;
      bases[0] = null;
      outs++;
    } else if (
      outs < 2 &&
      event === "FO" &&
      bases[2] &&
      random() < fallbackChances.sacrificeFly
    ) {
      sf = true;
      scored.push(bases[2]);
      bases[2] = null;
    }
    outs++;
  }
  return { bases, outs, scored, dp, sf };
}
