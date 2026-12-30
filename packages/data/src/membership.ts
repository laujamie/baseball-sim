import { codes, cardTeam } from "./teams.ts";

// Franchise keys stay stable for cards and saves. The on-field code follows
// the club's location in the season being played.
const entry: Record<string, number> = {
  ATL: 1895,
  CHC: 1895,
  CIN: 1895,
  LAD: 1895,
  PHI: 1895,
  PIT: 1895,
  SFG: 1895,
  STL: 1895,
  ATH: 1901,
  BAL: 1901,
  BOS: 1901,
  CHW: 1901,
  CLE: 1901,
  DET: 1901,
  MIN: 1901,
  NYY: 1901,
  LAA: 1961,
  TEX: 1961,
  HOU: 1962,
  NYM: 1962,
  KCR: 1969,
  MIL: 1969,
  SDP: 1969,
  WSN: 1969,
  SEA: 1977,
  TOR: 1977,
  COL: 1993,
  MIA: 1993,
  ARI: 1998,
  TBR: 1998,
};
const originalNL = ["BLN", "CL4", "LS3", "WSN"];
export function members(year: number): string[] {
  const active: string[] = codes.filter((c) => entry[c] <= year);
  if (year < 1900) active.push(...originalNL);
  return active;
}
export function eraMembers(era: { draws: number[] }) {
  return [...new Set([...new Set(era.draws)].flatMap(members))].sort();
}
export function clubLabel(
  team: string,
  era: { draws: number[] },
  year?: number,
) {
  const years = year
    ? [year]
    : [...new Set(era.draws)].filter((y) => members(y).includes(team));
  return cardTeam({ team, years });
}
const locations: Record<string, [number, string][]> = {
  ATL: [
    [1952, "BSN"],
    [1965, "MLN"],
  ],
  LAD: [[1957, "BRO"]],
  SFG: [[1957, "NYG"]],
  ATH: [
    [1954, "PHA"],
    [1967, "KCA"],
    [2024, "OAK"],
  ],
  BAL: [
    [1901, "MLA"],
    [1953, "SLB"],
  ],
  NYY: [
    [1902, "BLA"],
    [1912, "NYH"],
  ],
  MIN: [[1960, "WAS"]],
  TEX: [[1971, "WAS"]],
  WSN: [
    [1899, "WAS"],
    [2004, "MON"],
  ],
  MIL: [[1969, "SEP"]],
  MIA: [[2011, "FLA"]],
  LAA: [
    [1964, "LAA"],
    [1996, "CAL"],
    [2004, "ANA"],
  ],
};
export function seasonCode(team: string, year: number) {
  return locations[team]?.find(([end]) => year <= end)?.[1] ?? team;
}
export function alignment(year: number) {
  const groups: Record<string, string[]> = {};
  for (const team of members(year)) {
    const al =
      [
        "ATH",
        "BAL",
        "BOS",
        "CHW",
        "CLE",
        "DET",
        "MIN",
        "NYY",
        "LAA",
        "TEX",
        "KCR",
        "SEA",
        "TOR",
        "TBR",
      ].includes(team) ||
      (team === "MIL" && year < 1998) ||
      (team === "HOU" && year >= 2013);
    let label = al ? "AL" : "NL";
    if (year >= 1994) {
      const east =
        [
          "BAL",
          "BOS",
          "NYY",
          "TBR",
          "TOR",
          "ATL",
          "MIA",
          "NYM",
          "PHI",
          "WSN",
        ].includes(team) ||
        (team === "DET" && year < 1998);
      const west =
        [
          "ATH",
          "LAA",
          "SEA",
          "TEX",
          "ARI",
          "COL",
          "LAD",
          "SDP",
          "SFG",
        ].includes(team) ||
        (team === "HOU" && year >= 2013);
      if (east) label += " East";
      else if (west) label += " West";
      else label += " Central";
    } else if (year >= 1969) {
      const east =
        [
          "BAL",
          "BOS",
          "NYY",
          "CLE",
          "DET",
          "TOR",
          "CHC",
          "NYM",
          "PHI",
          "PIT",
          "STL",
          "WSN",
        ].includes(team) ||
        (team === "TEX" && year < 1972) ||
        (team === "MIL" && year >= 1972);
      label += east ? " East" : " West";
    }
    (groups[label] ??= []).push(seasonCode(team, year));
  }
  return groups;
}
