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
  type Rules,
  type Team,
} from "@eras/engine";

const games = 40_000;
/** About one standard deviation among regulars. */
const rating = 0.35;

/** Range for each outfielder, large enough to stand out from random scoring. */
const range = 2;
const outfield = ["OF", "OF", "OF"];

function team({ speed = 0, range = 0 }): Team {
  const hitter = {
    ...averagePlayer,
    tendencies: {
      ...neutralTendencies,
      speed: { rating: speed, taken: 0, chances: 0 },
      range,
    },
  };
  return {
    name: "Average",
    lineup: Array(lineupSize).fill(hitter),
    positions: outfield,
    staff: [
      { ...averagePlayer, limit: Infinity, holdRunners: neutralStealDefense },
    ],
  };
}

/** The visitors' first nine innings, which no walk-off cuts short. */
function averageRuns(decade: number, visitors: Team, home: Team) {
  const { era, running } = loadDecade(decade);
  const rules: Rules = { ...eraRules(running, decade), automaticRunner: false };
  let total = 0;
  let squares = 0;
  for (let seed = 1; seed <= games; seed++) {
    const { boxes } = simulate([visitors, home], era, seed, false, rules);
    let runs = 0;
    for (const inning of boxes[0].innings.slice(0, regulationInnings))
      runs += inning;
    total += runs;
    squares += runs ** 2;
  }
  const mean = total / games;
  return { mean, variance: (squares / games - mean ** 2) / games };
}

type Result = ReturnType<typeof averageRuns>;
/** Runs per player per season for each point between two results. */
function perPoint(high: Result, low: Result, points: number) {
  const scale = gamesPerSeason / points;
  return {
    runs: (high.mean - low.mean) * scale,
    error: Math.sqrt(high.variance + low.variance) * scale,
  };
}

/** Runs a full-time player adds for each point of speed rating. */
export function speedValue(decade: number) {
  const fast = averageRuns(decade, team({ speed: rating }), team({}));
  const slow = averageRuns(decade, team({ speed: -rating }), team({}));
  return perPoint(fast, slow, 2 * rating * lineupSize);
}

/** Runs a full-time outfielder saves for each point of range. */
export function rangeValue(decade: number) {
  const poor = averageRuns(decade, team({}), team({ range: -range }));
  const strong = averageRuns(decade, team({}), team({ range }));
  return perPoint(poor, strong, 2 * range * outfield.length);
}
