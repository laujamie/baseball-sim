/**
 * Forward test of pitching styles against a binary batter/pitcher odds baseline.
 * Each season is predicted from the four before it.
 *
 * --contact    Test home runs per contact and hits per non-homer in play
 * --hr-per-pa  Check home runs per completed plate appearance
 *
 * The information used here was obtained free of charge from and is copyrighted
 * by Retrosheet. Interested parties may contact Retrosheet at
 * "www.retrosheet.org".
 */
import { parseArgs } from "node:util";
import {
  addTo,
  baselineOdds,
  firstCompleteYear,
  getOrAdd,
  lastYear,
  type PitchSeason,
  playerProfiles,
  poolPitchSeasons,
  profileStyles,
  readPitchSeason,
  runParallel,
  type StyleEvent,
  styleResponses,
  yearsBetween,
} from "@eras/data/import";

const lookback = 4;
const homerPriors = { hitter: 200, pitcher: 350 };
const platePriors = { hitter: 100, pitcher: 150 };
type Tests = Record<string, StyleEvent>;
const plateTests: Tests = {
  K: { event: "K", opportunity: "pa", priors: platePriors },
  BB: { event: "BB", opportunity: "pa", priors: platePriors },
};
// Separate homers from hits in play so a change to the strikeout or walk rate
// cannot masquerade as an improvement in contact outcomes.
const contactTests: Tests = {
  HR: { event: "HR", opportunity: "contact", priors: homerPriors },
  hit: {
    event: "hitsInPlay",
    opportunity: "inPlay",
    priors: { hitter: 450, pitcher: 900 },
  },
};
const homerTests: Tests = {
  HR: { event: "HR", opportunity: "pa", priors: homerPriors },
};

function emptyScore() {
  return {
    opportunities: 0,
    events: 0,
    logGain: 0,
    brierGain: 0,
    absoluteChange: 0,
    improved: 0,
  };
}

/** Compare predictions with and without style adjustments on a new season. */
function score(history: PitchSeason, season: PitchSeason, test: StyleEvent) {
  const { event, opportunity } = test;
  const styles = profileStyles(playerProfiles("pitchers", history.pitchers));
  const odds = baselineOdds(history, test);
  const responses = styleResponses(
    history.matchups.values(),
    styles,
    odds,
    test,
  );
  const total = emptyScore();
  for (const { hitter, pitcher, results } of season.matchups.values()) {
    const opportunities = results[opportunity];
    const response = responses.get(hitter);
    const style = styles.get(pitcher);
    if (!opportunities || !response || !style) continue;
    const adjustment = response[style] ?? 0;
    const baseline = odds.hitters.get(hitter)! * odds.pitchers.get(pitcher)!;
    const adjusted = baseline * Math.exp(adjustment);
    const before = baseline / (1 + baseline);
    const after = adjusted / (1 + adjusted);
    const events = results[event];
    total.opportunities += opportunities;
    total.events += events;
    total.logGain +=
      adjustment * events -
      opportunities * Math.log((1 + adjusted) / (1 + baseline));
    total.brierGain +=
      (after - before) * (2 * events - opportunities * (after + before));
    total.absoluteChange += opportunities * Math.abs(after - before);
  }
  total.improved = Number(total.logGain > 0);
  return total;
}

function chooseTests() {
  const { values } = parseArgs({
    options: {
      contact: { type: "boolean", default: false },
      "hr-per-pa": { type: "boolean", default: false },
    },
  });
  if (values.contact && values["hr-per-pa"])
    throw Error("Choose either --contact or --hr-per-pa");
  if (values.contact) return contactTests;
  return values["hr-per-pa"] ? homerTests : plateTests;
}

const tests = chooseTests();
const years = yearsBetween(firstCompleteYear, lastYear);
const seasons = runParallel(
  new URL(import.meta.resolve("@eras/data/import")),
  readPitchSeason,
  years,
);
const totals = new Map<string, ReturnType<typeof emptyScore>>();
const recent: PitchSeason[] = [];
for (const [i, year] of years.entries()) {
  const season = await seasons[i];
  if (recent.length === lookback) {
    const history = poolPitchSeasons(recent);
    for (const [name, test] of Object.entries(tests)) {
      const result = score(history, season, test);
      addTo(getOrAdd(totals, name, emptyScore), result);
      console.log(year, name, result);
    }
    recent.shift();
  }
  recent.push(season);
}
for (const [name, total] of totals) console.log("Total", name, total);
