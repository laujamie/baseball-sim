import type { Rates } from "@eras/engine";
import type { Profile, SeasonLine } from "./inputs.ts";
const annualRetention = 0.75;
const career = {
  strength: 3,
  weight: (distance: number) => annualRetention ** Math.max(0, distance - 1),
};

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

// Full box scores need no separate coverage payload.
export function opportunities(row: SeasonLine) {
  if (row.coverage) return row.coverage;
  const hits = row.hits - row.HR;
  return {
    walkPA: row.pa,
    hbpPA: row.pa,
    homerPA: row.pa,
    balls: row.pa - row.BB - row.HBP - row.HR - row.K,
    missingK: row.pa - (row.trackedStrikeoutPA ?? row.pa),
    inPlayHits: hits,
    doubleChances: hits,
    knownDoubles: row.doubles,
    tripleChances: hits,
    knownTriples: row.triples,
  };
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
    const c = opportunities(row);
    add(stats.BB, c.walkPA * scale, row.BB * scale, era.BB);
    add(stats.HBP, c.hbpPA * scale, row.HBP * scale, era.HBP);
    add(stats.HR, c.homerPA * scale, row.HR * scale, era.HR);
    const tracked = row.trackedStrikeoutPA ?? row.pa;
    if (tracked) add(stats.K, tracked * scale, row.K * scale, era.K);
    // Estimate unreported strikeouts only inside the matched hit sample.
    const balls = Math.max(c.inPlayHits, c.balls - c.missingK * era.K) * scale;
    // Judge pitchers as if an average outfield had played behind them.
    const prevented = balls * (row.hitsPrevented ?? 0);
    const hits = c.inPlayHits * scale + prevented;
    const leagueHits = era["1B"] + era["2B"] + era["3B"];
    add(
      stats.bip,
      balls,
      hits,
      leagueHits / (1 - era.K - era.BB - era.HBP - era.HR),
    );
    add(
      stats.doubles,
      c.doubleChances * scale,
      c.knownDoubles * scale,
      era["2B"] / leagueHits,
    );
    add(
      stats.triples,
      c.tripleChances * scale,
      c.knownTriples * scale,
      era["3B"] / leagueHits,
    );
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
  const players = new Map<number, SeasonLine[]>();
  for (const line of lines) {
    if (!players.has(line.id)) players.set(line.id, []);
    players.get(line.id)!.push(line);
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
