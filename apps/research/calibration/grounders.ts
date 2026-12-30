import {
  getOrAdd,
  openArchive,
  readPlays,
  selectColumns,
} from "@eras/data/import";

const play = selectColumns(
  "gid",
  "event",
  "gametype",
  "ground",
  "bunt",
  "bathand",
  "batter",
  "loc",
  "single",
);
/** First location digits on each side of the field. */
const rightSide = "349";
const leftSide = "567";

export type Grounders = {
  hand: "L" | "R";
  /** Grounders hit to an identifiable side, and those that were pulled. */
  located: number;
  pulled: number;
  total: number;
  singles: number;
};

/** Total each hitter's non-bunt grounders, separately by batting side. */
export async function readGrounders(year: number) {
  const archive = await openArchive(year);
  const hitters = new Map<string, Grounders>();
  for (const row of await readPlays(archive, year, play)) {
    const isGrounder =
      row.equals(play.gametype, "regular") &&
      row.isSet(play.ground) &&
      row.equals(play.bunt, "0");
    const hand = row.text(play.bathand);
    if (!isGrounder || (hand !== "L" && hand !== "R")) continue;
    const key = row.text(play.batter) + "/" + hand;
    const hitter = getOrAdd(hitters, key, () => ({
      hand,
      located: 0,
      pulled: 0,
      total: 0,
      singles: 0,
    }));
    hitter.total++;
    if (row.isSet(play.single)) hitter.singles++;
    const side = row.text(play.loc).slice(0, 1);
    if (!side || !(rightSide + leftSide).includes(side)) continue;
    hitter.located++;
    if ((hand === "L" ? rightSide : leftSide).includes(side)) hitter.pulled++;
  }
  return hitters;
}
