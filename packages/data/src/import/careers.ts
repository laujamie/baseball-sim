import { getOrAdd } from "./collections.ts";
import { sum } from "./numbers.ts";

export type ManagerSeason = {
  year: number;
  club: string;
  wins: number;
  decisions: number;
  winsExpectedFromRoster: number;
  clubWinRateYearBefore: number;
};
export const championshipRound = 5;
export type FurthestRoundByYear = Map<number, number>;
type SeasonRecord = Pick<
  ManagerSeason,
  "wins" | "decisions" | "winsExpectedFromRoster"
>;

const fullSeason = 162;
const priorNeutralDecisions = 324;
const maximumDeficitPerSeason = 8;
const rebuildingYears = 2;
const rebuildingPenaltyShare = 0.5;
const peakYears = 5;
const winsInFullPeak = 50;
const decisionsInFullCareer = 1620;
const creditPerExtraWinningClub = 0.2;
const pointsByRound = [0, 0.25, 0.5, 1, 2, 4];
const weights = {
  results: 35,
  improvement: 25,
  postseason: 20,
  peak: 15,
  longevity: 5,
};

export function careerFactors(
  history: ManagerSeason[],
  playoffs: FurthestRoundByYear,
): Record<keyof typeof weights, number> {
  const tenures = followTenures(history);
  const decisions = sum(history.map((season) => season.decisions));
  const surplus = sum(tenures.map(winsAboveRoster));
  const later = tenures.filter(
    ({ season, tenureStart }) => season.year > tenureStart,
  );
  const growth = sum(later.map(winsAboveInherited));
  const growthDecisions = sum(later.map(({ season }) => season.decisions));
  const pointsExpected = sum(history.map(postseasonPointsExpectedFromRoster));
  const points = sum(
    [...playoffs.values()].map((round) => pointsByRound[round]),
  );
  return {
    results: clampToUnitScale(
      (fullSeason * surplus) / (decisions + priorNeutralDecisions) / 4,
    ),
    improvement: clampToUnitScale(
      growth / (growthDecisions + priorNeutralDecisions) / 0.07,
    ),
    postseason: clampToUnitScale((points - pointsExpected) / 5),
    peak: clampToUnitScale(peak(poolBy(history, (season) => season.year))),
    longevity: longevity(history),
  };
}

function postseasonPointsExpectedFromRoster({
  decisions,
  winsExpectedFromRoster,
}: ManagerSeason) {
  const winsAboveEven = winsExpectedFromRoster - decisions / 2;
  return Math.max(0, 0.2 * decisions + 3 * winsAboveEven) / fullSeason;
}

export function careerGrade(
  history: ManagerSeason[],
  playoffs: FurthestRoundByYear,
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

type TenureSeason = {
  season: ManagerSeason;
  tenureStart: number;
  inheritedWinRate: number;
};

function followTenures(history: ManagerSeason[]) {
  const latest = new Map<string, TenureSeason>();
  return history.map((season): TenureSeason => {
    const last = latest.get(season.club);
    const stayedWithClub = last && season.year <= last.season.year + 1;
    const tenure = {
      season,
      tenureStart: stayedWithClub ? last.tenureStart : season.year,
      inheritedWinRate: stayedWithClub
        ? last.inheritedWinRate
        : season.clubWinRateYearBefore,
    };
    latest.set(season.club, tenure);
    return tenure;
  });
}

function winsAboveRoster(tenure: TenureSeason) {
  const { season, tenureStart, inheritedWinRate } = tenure;
  const { wins, winsExpectedFromRoster, decisions, year } = season;
  const largestDeficit = (-maximumDeficitPerSeason * decisions) / fullSeason;
  const surplus = Math.max(wins - winsExpectedFromRoster, largestDeficit);
  const isRebuilding =
    inheritedWinRate < 0.5 && year - tenureStart < rebuildingYears;
  return surplus < 0 && isRebuilding
    ? surplus * rebuildingPenaltyShare
    : surplus;
}

function winsAboveInherited({ season, inheritedWinRate }: TenureSeason) {
  const { wins, winsExpectedFromRoster, decisions } = season;
  const naturalRebound = (0.5 + inheritedWinRate) / 2;
  const winRateToBeat = Math.max(inheritedWinRate, naturalRebound);
  const shortfallAgainstRoster = Math.min(0, wins - winsExpectedFromRoster);
  return Math.max(wins - winRateToBeat * decisions, shortfallAgainstRoster);
}

function poolBy<Key>(
  history: ManagerSeason[],
  key: (season: ManagerSeason) => Key,
) {
  const pooled = new Map<Key, SeasonRecord>();
  for (const season of history) {
    const record = getOrAdd(pooled, key(season), () => ({
      wins: 0,
      decisions: 0,
      winsExpectedFromRoster: 0,
    }));
    record.wins += season.wins;
    record.decisions += season.decisions;
    record.winsExpectedFromRoster += season.winsExpectedFromRoster;
  }
  return pooled;
}

function peak(seasons: Map<number, SeasonRecord>) {
  const first = Math.min(...seasons.keys());
  const last = Math.max(...seasons.keys());
  const span = Math.min(peakYears, last - first + 1);
  let best = -1;
  for (let end = first + span - 1; end <= last; end++) {
    const stretch = [...seasons]
      .filter(([year]) => year > end - span && year <= end)
      .map(([, record]) => record);
    if (!stretch.length) continue;
    const decisions = sum(stretch.map((record) => record.decisions));
    const wins = sum(stretch.map((record) => record.wins));
    const fromRoster = sum(
      stretch.map((record) => record.winsExpectedFromRoster),
    );
    const winsToBeat = (decisions / 2 + fromRoster) / 2;
    best = Math.max(best, (wins - winsToBeat) / winsInFullPeak);
  }
  return best;
}

function longevity(history: ManagerSeason[]) {
  const isWinning = ({ wins, decisions }: SeasonRecord) => wins > decisions / 2;
  const winningYears = [
    ...poolBy(history, (season) => season.year).values(),
  ].filter(isWinning);
  const winningClubs = [
    ...poolBy(history, (season) => season.club).values(),
  ].filter((club) => club.decisions >= fullSeason && isWinning(club));
  return Math.min(
    1,
    sum(winningYears.map((record) => record.decisions)) /
      decisionsInFullCareer +
      creditPerExtraWinningClub * Math.max(0, winningClubs.length - 1),
  );
}

function clampToUnitScale(value: number) {
  return Math.max(-1, Math.min(1, value));
}
