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
export const teams: Record<string, string> = {
  ...namesByCode,
  BLF: "Baltimore Terrapins",
  BLG: "Baltimore Elite Giants",
  BLN: "Baltimore Orioles",
  BRF: "Brooklyn Tip-Tops",
  BRN: "Brooklyn Eagles",
  BUF: "Buffalo Blues",
  CAG: "Chicago American Giants",
  CB2: "Columbus Bluebirds",
  CHF: "Chicago Whales",
  CI1: "Cincinnati Tigers",
  CL4: "Cleveland Spiders",
  CV9: "Cleveland Bears",
  HOM: "Homestead Grays",
  IND: "Indianapolis Hoosiers",
  KCF: "Kansas City Packers",
  KCM: "Kansas City Monarchs",
  LS3: "Louisville Colonels",
  NEW: "Newark Peppers",
  NW1: "Newark Dodgers",
  NW2: "Newark Eagles",
  NY6: "New York Cubans",
  PH5: "Philadelphia Stars",
  PTC: "Pittsburgh Crawfords",
  PTF: "Pittsburgh Rebels",
  SLF: "St. Louis Terriers",
  WEG: "Washington Elite Giants",
};
// Preserve insertion order for seeded schedules.
export const codes: readonly Code[] = Object.keys(namesByCode) as Code[];

export function cardTeam({ team, years }: { team: string; years: number[] }) {
  const names = years.map((year) => {
    if (team === "ATL" && year <= 1906) return "Boston Beaneaters";
    if (team === "ATL" && year <= 1910) return "Boston Doves";
    if (team === "ATL" && year === 1911) return "Boston Rustlers";
    if (team === "ATL" && year >= 1936 && year <= 1940) return "Boston Bees";
    if (team === "CHC" && year <= 1897) return "Chicago Colts";
    if (team === "CHC" && year <= 1902) return "Chicago Orphans";
    if (team === "LAD" && year === 1895) return "Brooklyn Grooms";
    if (team === "LAD" && year <= 1898) return "Brooklyn Bridegrooms";
    if (team === "LAD" && (year <= 1910 || year === 1913))
      return "Brooklyn Superbas";
    if (team === "LAD" && year >= 1914 && year <= 1931)
      return "Brooklyn Robins";
    if (team === "STL" && year <= 1898) return "St. Louis Browns";
    if (team === "STL" && year === 1899) return "St. Louis Perfectos";
    if (team === "BOS" && year < 1908) return "Boston Americans";
    if (team === "CLE" && year === 1901) return "Cleveland Blues";
    if (team === "CLE" && year === 1902) return "Cleveland Bronchos";
    if (team === "CLE" && year < 1915) return "Cleveland Naps";
    if (team === "CIN" && year >= 1954 && year <= 1958)
      return "Cincinnati Redlegs";
    if (team === "WSN" && year < 1900) return "Washington Senators";
    if (team === "LAD" && year < 1958) return "Brooklyn Dodgers";
    if (team === "SFG" && year < 1958) return "New York Giants";
    if ((team === "MIN" && year < 1961) || (team === "TEX" && year < 1972))
      return "Washington Senators";
    if (team === "ATL" && year < 1953) return "Boston Braves";
    if (team === "ATL" && year < 1966) return "Milwaukee Braves";
    if (team === "ATH" && year < 1955) return "Philadelphia Athletics";
    if (team === "ATH" && year < 1968) return "Kansas City Athletics";
    if (team === "BAL" && year === 1901) return "Milwaukee Brewers";
    if (team === "BAL" && year < 1954) return "St. Louis Browns";
    if (team === "NYY" && year < 1903) return "Baltimore Orioles";
    if (team === "NYY" && year < 1913) return "New York Highlanders";
    if (team === "MIL" && year === 1969) return "Seattle Pilots";
    if (team === "LAA" && year < 1965) return "Los Angeles Angels";
    if (team === "LAA" && year < 1997) return "California Angels";
    if (team === "HOU" && year < 1965) return "Houston Colt .45s";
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
