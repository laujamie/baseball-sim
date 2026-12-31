export const firstYear = 1895;
export const lastYear = 2026;
/** Play-by-play and box scores are complete from this season on. */
export const firstCompleteYear = 2000;

/** Seasons read from Retrosheet's consolidated logs instead of annual archives. */
export function usesDailyLogs(year: number) {
  return year >= 1967 && year <= 1999 && year !== 1980;
}

export function yearsBetween(first: number, last: number) {
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

export const allYears = yearsBetween(firstYear, lastYear);
/** Seasons whose archives follow every runner. */
const firstAdvancementYear = 1910;
export const advancementYears = allYears.filter(
  (year) => year >= firstAdvancementYear && !usesDailyLogs(year),
);
export const allDecades = [...new Set(allYears.map(decadeOf))];

export function decadeOf(year: number) {
  return Math.floor(year / 10) * 10;
}

export function yearsInDecade(decade: number) {
  return allYears.filter((year) => decadeOf(year) === decade);
}

const currentFranchise: Record<string, string> = {
  BRO: "LAD",
  BSN: "ATL",
  MLN: "ATL",
  NY1: "SFG",
  PHA: "ATH",
  KC1: "ATH",
  SLA: "BAL",
  MLA: "BAL",
  BLA: "NYY",
  WS1: "MIN",
  WS2: "TEX",
  CAL: "LAA",
  SE1: "MIL",
  ANA: "LAA",
  FLO: "MIA",
  MON: "WSN",
  CHA: "CHW",
  CHN: "CHC",
  KCA: "KCR",
  LAN: "LAD",
  NYA: "NYY",
  NYN: "NYM",
  OAK: "ATH",
  SDN: "SDP",
  SFN: "SFG",
  SLN: "STL",
  TBA: "TBR",
  WAS: "WSN",
};

/** Map a Retrosheet team code to the franchise's current code. */
export function franchise(team: string) {
  return currentFranchise[team] ?? team;
}
