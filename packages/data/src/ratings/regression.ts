import type { Rates } from "@eras/engine";
import type { Profile, SeasonLine } from "./inputs.ts";
const annualRetention = 0.75;
const career = {
  strength: 3,
  weight: (distance: number) => annualRetention ** Math.max(0, distance - 1),
};
const direct = ["BB", "HBP", "HR"] as const;
// Equivalent opportunities: PA/BF, balls in play, then non-homer hits.
const weights = {
  bat: {
    K: 60,
    BB: 100,
    HBP: 200,
    HR: 200,
    bip: 450,
    doubles: 60,
    triples: 100,
  },
  arm: {
    K: 90,
    BB: 150,
    HBP: 250,
    HR: 350,
    bip: 900,
    doubles: 100,
    triples: 150,
  },
};

function sample() {
  return { n: 0, observed: 0, expected: 0 };
}
type Sample = ReturnType<typeof sample>;
function add(s: Sample, n: number, count: number, average: number) {
  s.n += n;
  s.observed += count;
  s.expected += n * average;
}

function summarize(
  rows: SeasonLine[],
  annual: Record<number, { era: Rates }>,
  weight: (year: number) => number = () => 1,
) {
  const stats = {
    K: sample(),
    BB: sample(),
    HBP: sample(),
    HR: sample(),
    bip: sample(),
    doubles: sample(),
    triples: sample(),
  };
  for (const row of rows) {
    const scale = weight(row.year);
    if (!scale) continue;
    const era = annual[row.year].era;
    for (const event of direct)
      add(stats[event], row.pa * scale, row[event] * scale, era[event]);
    const tracked = row.trackedStrikeoutPA ?? row.pa;
    if (tracked) add(stats.K, tracked * scale, row.K * scale, era.K);
    // Unknown strikeouts are not balls in play. Estimate only the missing
    // portion, bounded by the number of outs on the line.
    const outs = row.pa - row.hits - row.BB - row.HBP;
    const strikeouts =
      tracked === row.pa
        ? row.K
        : Math.min(outs, (tracked ? row.K : 0) + (row.pa - tracked) * era.K);
    const balls = (row.pa - strikeouts - row.BB - row.HBP - row.HR) * scale;
    const hits = (row.hits - row.HR) * scale;
    const leagueHits = era["1B"] + era["2B"] + era["3B"];
    add(
      stats.bip,
      balls,
      hits,
      leagueHits / (1 - era.K - era.BB - era.HBP - era.HR),
    );
    add(stats.doubles, hits, row.doubles * scale, era["2B"] / leagueHits);
    add(stats.triples, hits, row.triples * scale, era["3B"] / leagueHits);
  }
  return stats;
}

function blend(line: Sample, weight: number, prior: number) {
  if (!line.expected) return prior;
  return (
    ((line.n * line.observed) / line.expected + weight * prior) /
    (line.n + weight)
  );
}

export function playerFactors(
  stint: SeasonLine[],
  history: SeasonLine[],
  annual: Record<number, { era: Rates }>,
  era: Rates,
  { strength, weight } = career,
): Rates {
  const current = summarize(stint, annual);
  const other = summarize(history, annual, (year) =>
    weight(Math.min(...stint.map((row) => Math.abs(row.year - year)))),
  );
  const prior = stint[0].role === "bat" ? weights.bat : weights.arm;
  function factor(key: keyof typeof prior) {
    const baseline = blend(other[key], prior[key], 1);
    return blend(current[key], prior[key] * strength, baseline);
  }
  const K = factor("K"),
    BB = factor("BB"),
    HBP = factor("HBP"),
    HR = factor("HR");
  const remaining = 1 - K * era.K - BB * era.BB - HBP * era.HBP - HR * era.HR;
  const leagueHits = era["1B"] + era["2B"] + era["3B"];
  const leagueOuts = era.GO + era.FO + era.LO;
  const hits =
    (remaining * factor("bip") * leagueHits) / (leagueHits + leagueOuts);
  const doubles = (hits * factor("doubles") * era["2B"]) / leagueHits;
  const triples = (hits * factor("triples") * era["3B"]) / leagueHits;
  const out = (remaining - hits) / leagueOuts;
  const rates = {
    K,
    BB,
    HBP,
    HR,
    "1B": (hits - doubles - triples) / era["1B"],
    "2B": doubles / era["2B"],
    "3B": triples / era["3B"],
    GO: out,
    FO: out,
    LO: out,
  };
  if (Object.values(rates).some((v) => !Number.isFinite(v) || v < 0))
    throw Error("Invalid projection for " + stint[0].id);
  return rates;
}

export function ratingModel(
  lines: SeasonLine[],
  annual: Record<number, { era: Rates }>,
) {
  // Published archives predate per-game K coverage. Only flag a substantial
  // team sample with implausibly few recorded Ks, never an individual outlier.
  const clubs = new Map<string, { expected: number; recorded: number }>();
  const key = (line: SeasonLine) =>
    line.year + "/" + line.team + "/" + (line.role === "bat" ? "bat" : "arm");
  for (const line of lines) {
    if (line.trackedStrikeoutPA !== undefined) continue;
    const id = key(line);
    const club = clubs.get(id) ?? { expected: 0, recorded: 0 };
    club.expected += line.pa * annual[line.year].era.K;
    club.recorded += line.K;
    clubs.set(id, club);
  }
  const players = new Map<number, SeasonLine[]>();
  for (const line of lines) {
    if (!players.has(line.id)) players.set(line.id, []);
    const club = clubs.get(key(line));
    const missing =
      line.trackedStrikeoutPA === undefined &&
      club &&
      club.expected >= 20 &&
      club.recorded < club.expected / 3;
    players
      .get(line.id)!
      .push(missing ? { ...line, trackedStrikeoutPA: 0 } : line);
  }
  return (
    card: Pick<Profile, "id" | "name" | "team" | "years" | "role" | "pa">,
    era: Rates,
  ) => {
    const stint: SeasonLine[] = [],
      history: SeasonLine[] = [];
    for (const line of players.get(card.id) ?? []) {
      if (line.role !== card.role) continue;
      if (line.team === card.team && card.years.includes(line.year))
        stint.push(line);
      else history.push(line);
    }
    if (stint.reduce((n, line) => n + line.pa, 0) !== card.pa)
      throw Error("Incomplete history for " + card.name);
    return playerFactors(stint, history, annual, era);
  };
}
