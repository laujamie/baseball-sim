import { getOrAdd } from "./collections.ts";
import { sum } from "./numbers.ts";

/** A manager's year with one club. */
export type ManagerSeason = {
  year: number;
  club: string;
  wins: number;
  /** Games with a decision. */
  games: number;
  /** Wins expected from the roster's estimated runs scored and allowed. */
  expected: number;
  /** The club's winning percentage the year before. */
  previous: number;
};
/** The furthest postseason round reached each year, with 5 for a title. */
export type PostseasonResults = Map<number, number>;
type SeasonRecord = Pick<ManagerSeason, "wins" | "games" | "expected">;

const fullSeason = 162;
/** Neutral decisions added to career totals to steady short careers. */
const priorGames = 324;
const roundPoints = [0, 0.25, 0.5, 1, 2, 4];
const weights = {
  results: 35,
  improvement: 25,
  postseason: 20,
  peak: 15,
  longevity: 5,
};

/** Five signals on a common -1 to 1 scale, with zero neutral. */
export function careerFactors(
  history: ManagerSeason[],
  playoffs: PostseasonResults,
): Record<keyof typeof weights, number> {
  const tenures = followTenures(history);
  const games = sum(history.map((season) => season.games));
  const surplus = sum(tenures.map(rosterSurplus));
  const later = tenures.filter(({ season, start }) => season.year > start);
  const growth = sum(later.map(improvement));
  const growthGames = sum(later.map(({ season }) => season.games));
  // A projected 97-win roster should reach the division series.
  const playoffTarget = sum(
    history.map(
      ({ games, expected }) =>
        Math.max(0, 0.2 * games + 3 * (expected - games / 2)) / fullSeason,
    ),
  );
  const points = sum([...playoffs.values()].map((round) => roundPoints[round]));
  return {
    results: bounded((fullSeason * surplus) / (games + priorGames) / 4),
    improvement: bounded(growth / (growthGames + priorGames) / 0.07),
    postseason: bounded((points - playoffTarget) / 5),
    peak: bounded(bestStretch(poolBy(history, (season) => season.year))),
    longevity: longevity(history),
  };
}

export function careerGrade(
  history: ManagerSeason[],
  playoffs: PostseasonResults,
) {
  const factors = careerFactors(history, playoffs);
  const score = sum(
    (Object.keys(weights) as (keyof typeof weights)[]).map(
      (factor) => weights[factor] * factors[factor],
    ),
  );
  if (score >= 55) return "A";
  if (score >= 15) return "B";
  if (score > -10) return "C";
  if (score > -25) return "D";
  return "F";
}

/** A season with the year the manager took over and the record they inherited. */
type TenureSeason = { season: ManagerSeason; start: number; inherited: number };

function followTenures(history: ManagerSeason[]) {
  const latest = new Map<string, TenureSeason>();
  return history.map((season): TenureSeason => {
    const last = latest.get(season.club);
    // A year away from the club starts a new tenure.
    const continues = last && season.year <= last.season.year + 1;
    const tenure = {
      season,
      start: continues ? last.start : season.year,
      inherited: continues ? last.inherited : season.previous,
    };
    latest.set(season.club, tenure);
    return tenure;
  });
}

/** Wins beyond what the roster should have managed. */
function rosterSurplus({ season, start, inherited }: TenureSeason) {
  const { wins, expected, games, year } = season;
  // Limit one disastrous season's influence and ease the first two years of a
  // rebuild. Positive surprises still count in full.
  const surplus = Math.max(wins - expected, (-8 * games) / fullSeason);
  const rebuilding = inherited < 0.5 && year - start < 2;
  return surplus < 0 && rebuilding ? surplus * 0.5 : surplus;
}

/** Wins beyond the record the manager inherited. */
function improvement({ season, inherited }: TenureSeason) {
  const { wins, expected, games } = season;
  // Discount rebounds from unusually weak inherited records.
  const baseline = Math.max(inherited, (0.5 + inherited) / 2);
  // Give no credit below the inherited bar, but forgive declines attributable
  // to a weaker roster.
  return Math.max(wins - baseline * games, Math.min(0, wins - expected));
}

function poolBy<Key>(
  history: ManagerSeason[],
  key: (season: ManagerSeason) => Key,
) {
  const pooled = new Map<Key, SeasonRecord>();
  for (const season of history) {
    const record = getOrAdd(pooled, key(season), () => ({
      wins: 0,
      games: 0,
      expected: 0,
    }));
    record.wins += season.wins;
    record.games += season.games;
    record.expected += season.expected;
  }
  return pooled;
}

/** The best five consecutive years, or the whole of a shorter career. */
function bestStretch(seasons: Map<number, SeasonRecord>) {
  const first = Math.min(...seasons.keys());
  const last = Math.max(...seasons.keys());
  const span = Math.min(5, last - first + 1);
  let best = -1;
  for (let end = first + span - 1; end <= last; end++) {
    const stretch = [...seasons]
      .filter(([year]) => year > end - span && year <= end)
      .map(([, record]) => record);
    if (!stretch.length) continue;
    const games = sum(stretch.map((record) => record.games));
    const wins = sum(stretch.map((record) => record.wins));
    const expected = sum(stretch.map((record) => record.expected));
    // Pad incomplete stretches with average results.
    best = Math.max(best, (wins - (games / 2 + expected) / 2) / 50);
  }
  return best;
}

/** Ten winning seasons, with credit for winning at more than one club. */
function longevity(history: ManagerSeason[]) {
  const isWinning = ({ wins, games }: SeasonRecord) => wins > games / 2;
  const winningYears = [
    ...poolBy(history, (season) => season.year).values(),
  ].filter(isWinning);
  const winningClubs = [
    ...poolBy(history, (season) => season.club).values(),
  ].filter((club) => club.games >= fullSeason && isWinning(club));
  return Math.min(
    1,
    sum(winningYears.map((record) => record.games)) / 1620 +
      0.2 * Math.max(0, winningClubs.length - 1),
  );
}

function bounded(value: number) {
  return Math.max(-1, Math.min(1, value));
}
