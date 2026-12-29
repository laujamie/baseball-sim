const namesByCode = {
  ARI: "Arizona Diamondbacks",
  ATH: "Athletics",
  ATL: "Atlanta Braves",
  BAL: "Baltimore Orioles",
  BOS: "Boston Red Sox",
  CHC: "Chicago Cubs",
  CHW: "Chicago White Sox",
  CIN: "Cincinnati Reds",
  CLE: "Cleveland Guardians",
  COL: "Colorado Rockies",
  DET: "Detroit Tigers",
  HOU: "Houston Astros",
  KCR: "Kansas City Royals",
  LAA: "Los Angeles Angels",
  LAD: "Los Angeles Dodgers",
  MIA: "Miami Marlins",
  MIL: "Milwaukee Brewers",
  MIN: "Minnesota Twins",
  NYM: "New York Mets",
  NYY: "New York Yankees",
  PHI: "Philadelphia Phillies",
  PIT: "Pittsburgh Pirates",
  SDP: "San Diego Padres",
  SEA: "Seattle Mariners",
  SFG: "San Francisco Giants",
  STL: "St. Louis Cardinals",
  TBR: "Tampa Bay Rays",
  TEX: "Texas Rangers",
  TOR: "Toronto Blue Jays",
  WSN: "Washington Nationals",
};

export type Code = keyof typeof namesByCode;
export const teams: Record<string, string> = namesByCode;
// Preserve insertion order for seeded schedules.
export const codes: readonly Code[] = Object.keys(namesByCode) as Code[];

export function cardTeam({ team, years }: { team: string; years: number[] }) {
  const names = years.map((year) => {
    if (team === "WSN" && year <= 2004) return "Montreal Expos";
    if (team === "MIA" && year <= 2011) return "Florida Marlins";
    if (team === "LAA" && year <= 2004) return "Anaheim Angels";
    if (team === "TBR" && year <= 2007) return "Tampa Bay Devil Rays";
    if (team === "ATH" && year <= 2024) return "Oakland Athletics";
    if (team === "CLE" && year <= 2021) return "Cleveland Indians";
    return teams[team];
  });
  return [...new Set(names)].join(" / ");
}
