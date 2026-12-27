import { gamesPerSeason } from "@eras/engine";

const divisions = {
  "AL East": ["BAL", "BOS", "NYY", "TBR", "TOR"],
  "AL Central": ["CHW", "CLE", "DET", "KCR", "MIN"],
  "AL West": ["ATH", "HOU", "LAA", "SEA", "TEX"],
  "NL East": ["ATL", "MIA", "NYM", "PHI", "WSN"],
  "NL Central": ["CHC", "CIN", "MIL", "PIT", "STL"],
  "NL West": ["ARI", "COL", "LAD", "SDP", "SFG"],
};
const division = Object.fromEntries(
  Object.entries(divisions).flatMap(([key, clubs]) =>
    clubs.map((name) => [name, key]),
  ),
);
const leagues = ["AL", "NL"];
type Club = {
  name: string;
  w: number;
  l: number;
  opponents: Record<string, number>;
};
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
function ranked(group: Club[], all: Club[]) {
  const rows = group.map((c) => {
    const tied = group.filter((t) => t.w === c.w);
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
        b.c.w - a.c.w ||
        b.head - a.head ||
        b.intra - a.intra ||
        b.inter - a.inter ||
        all.indexOf(a.c) - all.indexOf(b.c),
    )
    .map((r) => r.c);
}

export function races(all: Club[]) {
  return leagues.map((league) => {
    const groups = Object.entries(divisions)
      .filter(([key]) => key.startsWith(league))
      .map(([label, names]) => ({
        label,
        clubs: ranked(
          all.filter((c) => names.includes(c.name)),
          all,
        ),
      }));
    const leaders = ranked(
      groups.map((g) => g.clubs[0]),
      all,
    );
    const wild = ranked(
      groups.flatMap((g) => g.clubs.slice(1)),
      all,
    );
    const seeds = [...leaders, ...wild.slice(0, 3)].map((c) => c.name);
    const complete = all.every((c) => c.w + c.l === gamesPerSeason);
    function row(team: Club, reference: Club) {
      const seed = seeds.indexOf(team.name) + 1;
      const rivals = groups.map((g) => g.clubs.filter((c) => c !== team));
      const own = rivals.find((group) => group.length === 4)!;
      const maxWins = (c: Club) => gamesPerSeason - c.l;
      // Remove a division champion from each group before testing the last wild card.
      function threshold(value: (c: Club) => number) {
        const sorted = rivals.map((group) =>
          group.map(value).sort((a, b) => b - a),
        );
        const cutoff = sorted
          .flatMap((group) => group.slice(1))
          .sort((a, b) => b - a)[2];
        return Math.min(Math.max(...own.map(value)), cutoff);
      }
      const divisionClinched = complete
        ? seed > 0 && seed <= 3
        : own.every((c) => maxWins(c) < team.w);
      const clinched = complete ? seed > 0 : team.w > threshold(maxWins);
      const elimination = Math.max(
        0,
        maxWins(team) - threshold((c) => c.w) + 1,
      );
      const out = complete ? !seed : elimination === 0;
      let status = "";
      if (out) status = "Eliminated";
      if (clinched) status = "Clinched";
      if (divisionClinched) status = "Division";
      if (complete && seed && seed <= 2) status = "Bye";
      return {
        name: team.name,
        w: team.w,
        l: team.l,
        seed,
        status,
        elimination: complete || clinched ? null : elimination,
        gb: (reference.w - team.w + team.l - reference.l) / 2,
      };
    }
    return {
      league,
      seeds,
      divisions: groups.map((g) => ({
        label: g.label,
        rows: g.clubs.map((c) => row(c, g.clubs[0])),
      })),
      wild: wild.map((c) => row(c, wild[2])),
    };
  });
}

const seven = { hosts: "HHAAAHH", days: [0, 1, 3, 4, 5, 7, 8] };
export const modernRounds = [
  { name: "Wild Card", start: 2, hosts: "HHH", days: [0, 1, 2] },
  { name: "Division Series", start: 6, hosts: "HHAAH", days: [0, 1, 3, 4, 6] },
  { name: "League Championship", start: 14, ...seven },
  { name: "World Series", start: 25, ...seven },
];
export const classicRounds = [
  { name: "Semifinals", start: 4, ...seven },
  { name: "Championship", start: 16, ...seven },
];
type Winners = { winner: string }[][];
export function matchups(all: Club[], rounds: Winners, classic: boolean) {
  const rank = all.map((c) => c.name);
  const winners = rounds.at(-1)?.map((s) => s.winner) ?? [];
  if (classic) {
    if (!rounds.length)
      return [
        [rank[0], rank[3]],
        [rank[1], rank[2]],
      ];
    return [rank.filter((name) => winners.includes(name))];
  }
  if (rounds.length === 3)
    return [
      ranked(
        all.filter((c) => winners.includes(c.name)),
        all,
      ).map((c) => c.name),
    ];
  return races(all).flatMap(({ seeds }, i) => {
    const offset = i * 2;
    if (!rounds.length)
      return [
        [seeds[3], seeds[4]],
        [seeds[2], seeds[5]],
      ];
    if (rounds.length === 1)
      return [
        [seeds[0], winners[offset]],
        [seeds[1], winners[offset + 1]],
      ];
    return [
      seeds.filter((name) => winners.slice(offset, offset + 2).includes(name)),
    ];
  });
}
