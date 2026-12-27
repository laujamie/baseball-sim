import {
  lineupSize,
  rotationSize,
  automaticRunnerFrom,
  playoffTeams,
  playoffRounds,
  seriesWins,
  simulate,
  seeded,
  drawSeed,
  manage,
  type History,
  eraRules,
} from "@eras/engine";
import { fipOffset, playLog } from "./reports.ts";
import { legacyRules } from "@eras/data/legacy";
import { roster, type Era, type Fixture, type Pick } from "./roster.ts";

const seriesSchedule = [
  { dayOffset: 0, highHosts: true },
  { dayOffset: 1, highHosts: true },
  { dayOffset: 3, highHosts: false },
  { dayOffset: 4, highHosts: false },
  { dayOffset: 5, highHosts: false },
  { dayOffset: 7, highHosts: true },
  { dayOffset: 8, highHosts: true },
];
const postseasonDelay = 4;
const roundSpacing = seriesSchedule.at(-1)!.dayOffset + postseasonDelay;

export function season(
  eraWindow: Era,
  games: Fixture[],
  team: string,
  picks: Pick[],
  seed: number,
  hard = false,
  useEraRules = true,
) {
  const rules =
    useEraRules && eraWindow.running
      ? eraRules(eraWindow.running)
      : legacyRules;
  // Saves must replay identically whether the user advances one day or a full season.
  const random = seeded(seed);
  const year = eraWindow.draws[Math.floor(random() * eraWindow.draws.length)];
  const field = {
    ...(hard ? eraWindow.legends : eraWindow.years[year]),
    [team]: roster(picks),
  };
  const clubs = Object.fromEntries(
    Object.keys(field).map((name) => [
      name,
      {
        name,
        w: 0,
        l: 0,
        rs: 0,
        ra: 0,
        tie: random(),
        next: name === team ? 0 : Math.floor(random() * rotationSize),
        history: new Map() as History,
      },
    ]),
  );
  const boxes: ReturnType<typeof simulate>["boxes"][] = [];
  const league = { outs: 0, ER: 0, HR: 0, BB: 0, HBP: 0, K: 0 };
  const pitching = new Map<number, Record<string, number>>();
  const batting = Array.from(
    { length: lineupSize },
    () => ({}) as Record<string, number>,
  );

  function accumulate(totals: Record<string, number>, line: object) {
    for (const [k, v] of Object.entries(line))
      if (typeof v === "number") totals[k] = (totals[k] ?? 0) + v;
  }
  let scheduleIndex = 0;

  function playGame(
    away: string,
    home: string,
    day: number,
    postseason = false,
  ) {
    const sides = [away, home].map((name) => {
      const club = clubs[name],
        rosterForTeam = field[name];
      return manage(
        {
          ...rosterForTeam,
          name,
          starter: rosterForTeam.rotation[club.next++ % rotationSize],
        },
        club.history,
        day,
        drawSeed(random),
      );
    });
    const game = simulate(
      [sides[0].team, sides[1].team],
      eraWindow.era,
      drawSeed(random),
      postseason,
      {
        ...rules,
        automaticRunner: !postseason && eraWindow.d >= automaticRunnerFrom,
      },
    );
    const boxesForGame = game.boxes;
    const win = boxesForGame[0].runs > boxesForGame[1].runs ? away : home;
    for (const [i, manager] of sides.entries()) {
      const line = boxesForGame[i],
        club = clubs[line.name];
      manager.finish(line.pitchers);
      if (postseason) continue;
      for (const p of line.pitchers) {
        league.outs += p.outs;
        league.ER += p.ER;
        league.HR += p.HR;
        league.BB += p.BB;
        league.HBP += p.HBP;
        league.K += p.K;
      }
      club.rs += line.runs;
      club.ra += boxesForGame[1 - i].runs;
      if (club.name === win) club.w++;
      else club.l++;
      if (club.name === team) {
        boxes.push(boxesForGame);
        line.hitters.forEach((h, j) => accumulate(batting[j], h));
        line.pitchers.forEach((p, j) => {
          const id = manager.staff[j].id;
          if (!pitching.has(id)) pitching.set(id, {});
          accumulate(pitching.get(id)!, p);
        });
      }
    }
    return {
      boxes: boxesForGame,
      log: postseason ? playLog(game) : [],
      away,
      home,
      a: boxesForGame[0].runs,
      h: boxesForGame[1].runs,
      win,
    };
  }

  function standings() {
    return Object.values(clubs).sort(
      (a, b) => b.w - a.w || b.rs - b.ra - (a.rs - a.ra) || a.tie - b.tie,
    );
  }

  function advance(days: number) {
    const gamesPerDay = Object.keys(clubs).length / 2;
    const end = Math.min(games.length, scheduleIndex + days * gamesPerDay);
    while (scheduleIndex < end) {
      const g = games[scheduleIndex++];
      playGame(g.away, g.home, g.day);
    }
  }
  const rounds: {
    high: string;
    low: string;
    wins: number;
    losses: number;
    winner: string;
    results: ReturnType<typeof playGame>[];
  }[][] = [];

  function simulateRound() {
    if (scheduleIndex !== games.length || rounds.length >= playoffRounds)
      throw Error("Round unavailable");
    const rank = standings().map((c) => c.name);
    const seeds = rounds.length
      ? rank.filter((c) => rounds[0].some((s) => s.winner === c))
      : rank.slice(0, playoffTeams);
    const start =
      games.at(-1)!.day + postseasonDelay + rounds.length * roundSpacing;
    const series = seeds.slice(0, seeds.length / 2).map((high, i) => {
      const low = seeds[seeds.length - 1 - i],
        results = [];
      let wins = 0,
        losses = 0;
      while (wins < seriesWins && losses < seriesWins) {
        const { highHosts: host, dayOffset } = seriesSchedule[wins + losses];
        const day = start + dayOffset;
        const result = playGame(
          host ? low : high,
          host ? high : low,
          day,
          true,
        );
        results.push(result);
        if (result.win === high) wins++;
        else losses++;
      }
      return {
        high,
        low,
        wins,
        losses,
        winner: wins === seriesWins ? high : low,
        results,
      };
    });
    return series;
  }

  // Keep the original series-by-series random draw order for existing saves.
  let pending: ReturnType<typeof simulateRound> | undefined;
  let day = 0;
  function playoffs(singleGame = false) {
    pending ??= simulateRound();
    day++;
    if (singleGame && pending.some((s) => s.results.length > day)) return;
    rounds.push(pending);
    pending = undefined;
    day = 0;
  }
  function activeRound() {
    return pending?.map(({ high, low, results }) => {
      const played = results.slice(0, day);
      const wins = played.filter((g) => g.win === high).length;
      const losses = played.length - wins;
      let winner = "";
      if (wins === seriesWins) winner = high;
      if (losses === seriesWins) winner = low;
      return { high, low, results: played, wins, losses, winner };
    });
  }
  function playoffDay() {
    return day;
  }
  return {
    activeRound,
    playoffDay,
    fipConstant: () => fipOffset(league),
    useEraRules,
    standings,
    advance,
    playoffs,
    rounds,
    boxes,
    pitching,
    batting,
    year,
    seed,
    team,
  };
}
