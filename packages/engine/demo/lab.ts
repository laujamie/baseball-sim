import { simulate } from "@eras/engine";
import { teams, era } from "./fixtures.ts";

const n = Number(process.argv[2] ?? 10000);
if (!Number.isSafeInteger(n) || n <= 0)
  throw Error("Expected positive game count");
let wins = 0,
  runs = 0,
  extras = 0,
  shutouts = 0,
  pa = 0;
for (let seed = 0; seed < n; seed++) {
  const {
    boxes: [road, home],
  } = simulate(teams, era, seed, false);
  if (home.runs > road.runs) wins++;
  if (road.innings.length > 9) extras++;
  for (const b of [road, home]) {
    runs += b.runs;
    if (!b.runs) shutouts++;
    for (const h of b.hitters) pa += h.PA;
  }
}
console.table({
  games: n,
  homeWinRate: wins / n,
  runsPerTeam: runs / (2 * n),
  extraInningRate: extras / n,
  scorelessTeamRate: shutouts / (2 * n),
  PAperTeam: pa / (2 * n),
});
