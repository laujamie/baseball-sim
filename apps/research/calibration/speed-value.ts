import { loadDecade } from "@eras/data/node";
import {
  averagePlayer,
  eraRules,
  gamesPerSeason,
  lineupSize,
  neutralStealDefense,
  neutralTendencies,
  regulationInnings,
  simulate,
  type Rates,
  type Rules,
  type Team,
} from "@eras/engine";

const games = 40_000;
/** About one standard deviation among regulars. */
const rating = 0.35;

function team(speed: number): Team {
  const hitter = {
    ...averagePlayer,
    tendencies: {
      ...neutralTendencies,
      speed: { rating: speed, taken: 0, chances: 0 },
    },
  };
  return {
    name: "Average",
    lineup: Array(lineupSize).fill(hitter),
    staff: [
      { ...averagePlayer, limit: Infinity, holdRunners: neutralStealDefense },
    ],
  };
}

/** The visitors' first nine innings, which no walk-off cuts short. */
function averageRuns(speed: number, era: Rates, rules: Rules) {
  let total = 0;
  let squares = 0;
  for (let seed = 1; seed <= games; seed++) {
    const { boxes } = simulate([team(speed), team(0)], era, seed, false, rules);
    let runs = 0;
    for (const inning of boxes[0].innings.slice(0, regulationInnings))
      runs += inning;
    total += runs;
    squares += runs ** 2;
  }
  const mean = total / games;
  return { mean, variance: (squares / games - mean ** 2) / games };
}

/** Runs a full-time player adds for each point of speed rating. */
export function speedValue(decade: number) {
  const { era, running } = loadDecade(decade);
  const rules: Rules = { ...eraRules(running, decade), automaticRunner: false };
  const fast = averageRuns(rating, era, rules);
  const slow = averageRuns(-rating, era, rules);
  const scale = gamesPerSeason / lineupSize / (2 * rating);
  return {
    runs: (fast.mean - slow.mean) * scale,
    error: Math.sqrt(fast.variance + slow.variance) * scale,
  };
}
