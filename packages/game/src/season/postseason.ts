import { wildCards, postseason } from "./formats.ts";
import { alignment, type Calendar } from "@eras/data";
import { gamesPerSeason } from "@eras/engine";

type Divisions = Record<string, string[]>;
function divisionMap(divisions: Divisions) {
  return Object.fromEntries(
    Object.entries(divisions).flatMap(([label, names]) =>
      names.map((name) => [name, label]),
    ),
  );
}
type Club = {
  name: string;
  w: number;
  l: number;
  opponents: Record<string, number>;
  total?: number;
  first?: { w: number; l: number };
};
export function pct(c: { w: number; l: number }) {
  return c.w / (c.w + c.l || 1);
}
function record(team: Club, opponents: Club[]) {
  let wins = 0,
    losses = 0;
  for (const other of opponents) {
    wins += team.opponents[other.name] ?? 0;
    losses += other.opponents[team.name] ?? 0;
  }
  return wins / (wins + losses || 1);
}

// The input order supplies the run differential and seeded fallback.
function ranked(group: Club[], all: Club[], division: Record<string, string>) {
  const rows = group.map((c) => {
    const tied = group.filter((t) => pct(t) === pct(c));
    const own = division[c.name];
    const intra = all.filter((t) => division[t.name] === own);
    const inter = all.filter(
      (t) =>
        division[t.name] !== own &&
        division[t.name].slice(0, 2) === own.slice(0, 2),
    );
    return {
      c,
      head: record(c, tied),
      intra: record(c, intra),
      inter: record(c, inter),
    };
  });
  return rows
    .sort(
      (a, b) =>
        pct(b.c) - pct(a.c) ||
        b.head - a.head ||
        b.intra - a.intra ||
        b.inter - a.inter ||
        all.indexOf(a.c) - all.indexOf(b.c),
    )
    .map((r) => r.c);
}

export function races(all: Club[], divisions = alignment(2026), year = 2026) {
  const division = divisionMap(divisions);
  const leagues = ["AL", "NL"].filter((l) =>
    Object.keys(divisions).some((k) => k.startsWith(l)),
  );
  const order = ["East", "Central", "West"];
  const complete = all.every((c) => c.w + c.l === (c.total ?? gamesPerSeason));
  const equal = all.every((c) => c.total === all[0].total);
  const hasSeries = postseason(year).length > 0;
  const rank = (clubs: Club[]) => ranked(clubs, all, division);
  return leagues.map((league) => {
    const groups = Object.entries(divisions)
      .filter(([k]) => k.startsWith(league))
      .sort(([a], [b]) => order.indexOf(a.slice(3)) - order.indexOf(b.slice(3)))
      .map(([label, names]) => ({
        label,
        clubs: rank(all.filter((c) => names.includes(c.name))),
      }));
    const leaders = rank(groups.map((g) => g.clubs[0]));
    const guaranteed = year === 2020 ? 2 : 1;
    const runners = year === 2020 ? rank(groups.map((g) => g.clubs[1])) : [];
    const wildCount = wildCards(year);
    const wild = rank(groups.flatMap((g) => g.clubs.slice(guaranteed)));
    let seeds = hasSeries
      ? [...leaders, ...runners, ...wild.slice(0, wildCount)].map((c) => c.name)
      : [];
    if (year <= 1900 && hasSeries)
      seeds = groups[0].clubs.slice(0, 2).map((c) => c.name);
    const sweeps: string[] = [];
    const halfWinners = new Map<string, string>();
    if (year === 1981) {
      seeds = groups.flatMap(({ clubs }) => {
        const first = (c: Club) => c.first ?? { w: 0, l: 0 };
        const second = (c: Club) => ({
          w: c.w - first(c).w,
          l: c.l - first(c).l,
        });
        const halfOrder = (half: typeof first) =>
          [...clubs].sort((a, b) => pct(half(b)) - pct(half(a)));
        const a = halfOrder(first)[0],
          [b, runnerUp] = halfOrder(second);
        if (a === b) sweeps.push(a.name);
        const opponent = a === b ? runnerUp : b;
        halfWinners.set(a.name, a === b ? "Both halves" : "1st half");
        halfWinners.set(opponent.name, a === b ? "Runner-up" : "2nd half");
        return [a.name, opponent.name];
      });
    }
    function row(team: Club, reference: Club) {
      const seed = seeds.indexOf(team.name) + 1;
      const rivals = groups.map((g) => g.clubs.filter((c) => c !== team));
      const own = rivals[groups.findIndex((g) => g.clubs.includes(team))];
      const maxWins = (c: Club) => (c.total ?? gamesPerSeason) - c.l;
      function threshold(value: (c: Club) => number) {
        const sorted = rivals.map((group) =>
          group.map(value).sort((a, b) => b - a),
        );
        const cutoff =
          sorted.flatMap((g) => g.slice(guaranteed)).sort((a, b) => b - a)[
            wildCount - 1
          ] ?? Infinity;
        return Math.min(
          [...own].map(value).sort((a, b) => b - a)[guaranteed - 1],
          cutoff,
        );
      }
      let status = "";
      let elimination: number | null = null;
      const leader = leaders.includes(team);
      if (complete) {
        if (hasSeries) status = seed ? "Clinched" : "Eliminated";
        if (leader) status = groups.length === 1 ? "Pennant" : "Division";
        if (year === 1994) status = "";
        if (year === 1981) status = halfWinners.get(team.name) ?? "Eliminated";
        if (seed && year >= 2022 && seed <= 2) status = "Bye";
        if (seed && year >= 2012 && year < 2022 && year !== 2020 && seed <= 3)
          status = "Bye";
      } else if (hasSeries && equal && year >= 1903 && year !== 1981) {
        if (own.every((c) => maxWins(c) < team.w))
          status = groups.length === 1 ? "Pennant" : "Division";
        else if (team.w > threshold(maxWins)) status = "Clinched";
        else {
          elimination = Math.max(0, maxWins(team) - threshold((c) => c.w) + 1);
          if (!elimination) status = "Eliminated";
        }
      }
      const first = team.first;
      return {
        name: team.name,
        w: team.w,
        l: team.l,
        seed,
        status,
        elimination,
        first: first ? first.w + "–" + first.l : "",
        second: first ? team.w - first.w + "–" + (team.l - first.l) : "",
        gb: (reference.w - team.w + team.l - reference.l) / 2,
      };
    }
    return {
      league,
      sweeps,
      wildCount,
      seeds,
      divisions: groups.map((g) => ({
        label: g.label,
        rows: g.clubs.map((c) => row(c, g.clubs[0])),
      })),
      wild: wildCount ? wild.map((c) => row(c, wild[wildCount - 1])) : [],
    };
  });
}

type Winners = { winner: string }[][];
export function matchups(
  all: Club[],
  rounds: Winners,
  divisions: Divisions,
  year: number,
  calendar: Calendar,
) {
  const division = divisionMap(divisions);
  const leagues = races(all, divisions, year);
  const stage = postseason(year, calendar)[rounds.length];
  const winners = rounds.at(-1)?.map((s) => s.winner) ?? [];
  if (year < 1901) return [leagues[0].seeds];
  if (stage.name === "World Series") {
    const finalists = winners.length ? winners : leagues.map((l) => l.seeds[0]);
    const home = calendar.worldSeries?.league;
    if (home) return [home === "AL" ? finalists : [...finalists].reverse()];
    return [
      ranked(
        all.filter((c) => finalists.includes(c.name)),
        all,
        division,
      ).map((c) => c.name),
    ];
  }
  return leagues.flatMap(({ league, seeds: s }) => {
    const won = winners.filter((c) => division[c].startsWith(league));
    if (stage.name === "Wild Card") {
      if (year === 2020)
        return [
          [s[0], s[7]],
          [s[3], s[4]],
          [s[1], s[6]],
          [s[2], s[5]],
        ];
      if (year >= 2022)
        return [
          [s[3], s[4]],
          [s[2], s[5]],
        ];
      return [[s[3], s[4]]];
    }
    if (stage.name === "Division Series") {
      if (year === 1981)
        return [
          [s[0], s[1]],
          [s[2], s[3]],
        ];
      if (year === 2020) {
        const pair = (x: number) =>
          s.filter((c) => won.slice(x, x + 2).includes(c));
        return [pair(0), pair(2)];
      }
      if (year >= 2022)
        return [
          [s[0], won[0]],
          [s[1], won[1]],
        ];
      if (year >= 2012)
        return [
          [s[0], won[0]],
          [s[1], s[2]],
        ];
      return division[s[0]] === division[s[3]]
        ? [
            [s[0], s[2]],
            [s[1], s[3]],
          ]
        : [
            [s[0], s[3]],
            [s[1], s[2]],
          ];
    }
    const pair = won.length ? s.filter((c) => won.includes(c)) : s;
    if (year <= 1993 && division[pair[1]] === calendar.lcsHome[league])
      pair.reverse();
    return [pair];
  });
}
