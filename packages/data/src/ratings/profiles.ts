import {
  lineupSize,
  rotationSize,
  bullpenSize,
  gamesPerSeason,
  events,
  type Event,
  type Rates,
} from "@eras/engine";
export type ContactFactors = { hitRatio: number; extraRatio: number };
const prior = {
  importedHitterPA: 100,
  importedPitcherBF: 80,
  adjustedOpportunities: 25,
  ballsInPlay: 40,
  roleGames: 8,
};
const opponentDraws = 500;
const walkPenalty = 0.45;
const homerPenalty = 0.55;

export function pitchingProfile(
  factors: Rates,
  work: number,
  stats?: { g: number; sv: number; holds: number },
) {
  const games = (stats?.g ?? 0) + prior.roleGames;
  return {
    limit: Math.max(3, Math.round(work)),
    quality: factors.K - walkPenalty * factors.BB - homerPenalty * factors.HR,
    closer: (stats?.sv ?? 0) / games,
    setup: (stats?.holds ?? 0) / games,
  };
}

export const codes = [
  "ARI",
  "ATH",
  "ATL",
  "BAL",
  "BOS",
  "CHC",
  "CHW",
  "CIN",
  "CLE",
  "COL",
  "DET",
  "HOU",
  "KCR",
  "LAA",
  "LAD",
  "MIA",
  "MIL",
  "MIN",
  "NYM",
  "NYY",
  "PHI",
  "PIT",
  "SDP",
  "SEA",
  "SFG",
  "STL",
  "TBR",
  "TEX",
  "TOR",
  "WSN",
] as const;
export type Code = (typeof codes)[number];
export type Card = {
  id: number;
  name: string;
  team: Code;
  decade: number;
  years: number[];
  qualified: number[];
  pa: number;
  actual: Partial<Rates>;
  ratios: Partial<Rates>;
} & (
  | { role: "bat" }
  | {
      role: "sp" | "rp";
      g: number;
      sv: number;
      holds: number;
    }
);
export function baseFactors(card: Pick<Card, "name" | "ratios">, era: Rates) {
  const f = { ...card.ratios } as Rates;
  let left = 1,
    other = 0;
  for (const e of events) {
    if (f[e] === undefined) other += era[e];
    else left -= era[e] * f[e];
  }
  if (left <= 0 || other <= 0) throw Error("Invalid card " + card.name);
  for (const e of events) f[e] ??= left / other;
  return f;
}

export function adjustBallsInPlay(
  era: Rates,
  base: Rates,
  { hitRatio, extraRatio }: ContactFactors,
): Rates {
  const hits =
    era["1B"] * base["1B"] + era["2B"] * base["2B"] + era["3B"] * base["3B"];
  const extra = era["2B"] * base["2B"] + era["3B"] * base["3B"];
  const outs = era.GO * base.GO + era.FO * base.FO + era.LO * base.LO;
  if (!outs || !hits || !era["1B"]) return base;
  const target = Math.min(hits + outs, hits * hitRatio);
  const scale = extra ? Math.min(extraRatio, target / extra) : 1;
  const f = { ...base };
  f["1B"] = Math.max(0, target - extra * scale) / era["1B"];
  f["2B"] *= scale;
  f["3B"] *= scale;
  for (const e of ["GO", "FO", "LO"] as const)
    f[e] *= (hits + outs - target) / outs;
  return f;
}
export function adjustedFactors(
  c: Pick<Card, "name" | "pa" | "team" | "id" | "role" | "decade" | "ratios">,
  era: Rates,
  obs: Record<string, number[]>,
) {
  const bat = c.role === "bat",
    d = c.decade;
  const bip = 1 - era.K - era.BB - era.HBP - era.HR;
  const lgHit = (era["1B"] + era["2B"] + era["3B"]) / bip;
  const lgExtra = (era["2B"] + 2 * era["3B"]) / bip;
  const ratios = { ...c.ratios };
  for (const e of events)
    if (ratios[e] != null)
      ratios[e] =
        1 +
        ((ratios[e]! - 1) *
          (c.pa + (bat ? prior.importedHitterPA : prior.importedPitcherBF))) /
          (c.pa + prior.adjustedOpportunities);
  const base = baseFactors({ ...c, ratios }, era);

  if (c.role === "bat") return base;

  const [n, hits, extra] = obs[[d, c.team, c.id, c.role].join("/")];
  return adjustBallsInPlay(era, base, {
    hitRatio: (hits / lgHit + prior.ballsInPlay) / (n + prior.ballsInPlay),
    extraRatio: (extra / lgExtra + prior.ballsInPlay) / (n + prior.ballsInPlay),
  });
}
export function createFranchise(
  cards: Card[],
  team: Code,
  decade: number,
  era: Rates,
  rate: (card: Card, era: Rates) => Rates,
) {
  const pool = cards
    .filter((c) => c.team === team && c.decade === decade)
    .sort((a, b) => b.pa - a.pa || a.id - b.id);
  const lineup = pool
    .filter((c) => c.role === "bat")
    .slice(0, lineupSize)
    .map((c) => ({ ...c, factors: rate(c, era) }));
  function staff(role: "sp" | "rp", count: number, skip: number[]) {
    return pool
      .filter((c) => c.role === role && !skip.includes(c.id))
      .slice(0, count)
      .map((c) => {
        if (c.role === "bat") throw Error("Expected pitcher");
        const factors = rate(c, era),
          work = c.pa / c.g;
        return {
          ...c,
          factors,
          work,
          ...pitchingProfile(factors, work, c),
        };
      });
  }
  const rotation = staff("sp", rotationSize, []);
  const bullpen = staff(
    "rp",
    bullpenSize,
    rotation.map((c) => c.id),
  );
  if (
    lineup.length !== lineupSize ||
    rotation.length !== rotationSize ||
    bullpen.length !== bullpenSize
  )
    throw Error("Incomplete roster " + team);
  return { name: team, lineup, rotation, bullpen, advancement: 0 };
}

export function schedule() {
  const gamesPerDay = codes.length / 2;
  const cycle = codes.length - 1;
  const fullCycles = Math.floor(gamesPerSeason / cycle);
  const finalCycleStart = fullCycles * cycle;
  // Only the tail of the last full cycle lacks a reverse fixture.
  const unpairedStart = finalCycleStart - cycle + (gamesPerSeason % cycle);
  const gamesBetweenRestDays = 6;
  const ring = [...codes];
  const games: { day: number; away: Code; home: Code }[] = [];
  const unpaired = new Map(codes.map((c) => [c, new Set<number>()]));
  for (let r = 0; r < gamesPerSeason; r++) {
    for (let i = 0; i < gamesPerDay; i++) {
      const [away, home] =
        Math.floor(r / cycle) % 2
          ? [ring[cycle - i], ring[i]]
          : [ring[i], ring[cycle - i]];
      if (r >= unpairedStart && r < finalCycleStart)
        for (const c of [away, home]) unpaired.get(c)!.add(games.length);
      games.push({ day: r + Math.floor(r / gamesBetweenRestDays), away, home });
    }
    ring.splice(1, 0, ring.pop()!);
  }
  // Each club has even unpaired degree. Closed walks give it equal home and away games.
  for (let c of codes) {
    while (unpaired.get(c)!.size) {
      const i = unpaired.get(c)!.values().next().value!;
      const g = games[i];
      if (g.home === c) [g.home, g.away] = [g.away, g.home];
      for (const t of [g.home, g.away]) unpaired.get(t)!.delete(i);
      c = g.home;
    }
  }
  return games;
}
type Slot = {
  name: string;
  pa: number;
  events: Partial<Rates>;
  g: number;
  sv: number;
  holds: number;
};
export type OpponentLines = Record<
  number,
  Record<Code, Record<"bat" | "sp" | "rp", Slot[]>>
>;
export function createOpponents(
  data: OpponentLines,
  sourceEra: (year: number) => Rates,
  decade: number,
  era: Rates,
) {
  const pool = Object.keys(data)
    .map(Number)
    .filter((y) => Math.floor(y / 10) * 10 === decade)
    .map((year) => {
      const source = sourceEra(year);
      const teams = new Map(
        codes.map((code) => {
          const team = data[year][code];
          function players(role: "sp" | "rp" | "bat") {
            return team[role].map((line, i) => {
              const ratios: Partial<Rates> = {};
              for (const e of Object.keys(line.events) as Event[])
                ratios[e] =
                  (line.events[e]! / source[e] + prior.adjustedOpportunities) /
                  (line.pa + prior.adjustedOpportunities);
              const name = line.name;
              if (!name)
                throw Error("Missing opponent names. Run pnpm data:retro.");
              const factors = baseFactors({ name, ratios }, era);
              const work = line.pa / line.g;
              return {
                id: role === "rp" ? i + 10 : i,
                name,
                factors,
                work,
                ...pitchingProfile(factors, work, line),
              };
            });
          }
          return [
            code,
            {
              name: code + " " + year,
              lineup: players("bat"),
              rotation: players("sp"),
              bullpen: players("rp"),
              advancement: 0,
            },
          ];
        }),
      );
      return { year, teams };
    });
  return Object.fromEntries(pool.map(({ year, teams }) => [year, teams]));
}

export function yearDraws(annual: Record<number, { games: number }>) {
  const pool = Object.entries(annual);
  const total = pool.reduce((n, [, season]) => n + season.games, 0);
  return Array.from({ length: opponentDraws }, (_, seed) => {
    let target = ((seed + 0.5) * total) / opponentDraws;
    return Number(pool.find(([, p]) => (target -= p.games) < 0)![0]);
  });
}
