export function measures(x: Record<string, number>) {
  return {
    runs: x.runs / (2 * x.games),
    pa: x.pa / (2 * x.games),
    stealPlays: x.stealPlays / (2 * x.games),
    caughtPlays: x.caughtPlays / (2 * x.games),
    runnerOuts: x.runnerOuts / (2 * x.games),
    gdp: x.gdp / (2 * x.games),
    firstThird: (100 * x.firstThird) / x.firstSingles,
    secondHome: (100 * x.secondHome) / x.secondSingles,
    firstHome: (100 * x.firstHome) / x.firstDoubles,
  };
}
