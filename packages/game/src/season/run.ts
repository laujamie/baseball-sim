import {
  rotationSize,
  automaticRunnerFrom,
  simulate,
  seeded,
  drawSeed,
  manage,
  type History,
  type Manager,
  eraRules,
} from "@eras/engine";
import { opponentManager } from "./opponents.ts";
import { fipOffset, playLog } from "../stats/reports.ts";
import { roster, type Era, type Fixture, type Pick } from "../roster/rules.ts";
import { modernRounds as stages, matchups, races } from "./postseason.ts";
import { playerTotals } from "../stats/totals.ts";
import { withOrder, type Order } from "../roster/lineups.ts";
const starterRestDays = 4;

export function season(
  eraWindow: Era,
  games: Fixture[],
  team: string,
  picks: Pick[],
  seed: number,
  hard = false,
  vsLeft?: Order,
  managerId?: Manager,
  managerRules: 0 | 1 | 2 | 3 | 4 = 4,
) {
  const rules = eraRules(eraWindow.running, managerRules >= 4);
  rules.situationalRunning = managerRules >= 3;
  const legacyPinchHitting = managerRules < 2;
  const random = seeded(seed);
  const year = eraWindow.draws[Math.floor(random() * eraWindow.draws.length)];
  const field = {
    ...eraWindow.legends,
    [team]: roster(picks),
  };
  const alternate = vsLeft ? roster(withOrder(picks, vsLeft)) : undefined;
  const regularHitters = [...field[team].lineup, ...field[team].bench];
  const battingOrder = alternate
    ? [...alternate.lineup, ...alternate.bench].map((c) =>
        regularHitters.indexOf(c),
      )
    : undefined;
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
        opponents: {} as Record<string, number>,
        lastStart: Array<number>(rotationSize).fill(-Infinity),
        history: new Map() as History,
      },
    ]),
  );
  const seasonClubs = hard ? undefined : eraWindow.seasons[year];
  const managers = new Map<string, ReturnType<typeof opponentManager>>();
  if (seasonClubs) {
    for (const [name, club] of Object.entries(seasonClubs)) {
      if (name === team) continue;
      managers.set(name, opponentManager(club, clubs[name].tie, year));
    }
  }
  const boxes: ReturnType<typeof simulate>["boxes"][] = [];
  const league = { outs: 0, ER: 0, HR: 0, BB: 0, HBP: 0, K: 0 };
  const regular = playerTotals();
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
      const opponent = managers.get(name);
      if (opponent) {
        const card = opponent.prepare(day, club.history, postseason);
        return manage(
          { ...card, name },
          club.history,
          day,
          drawSeed(random),
          undefined,
          legacyPinchHitting,
        );
      }
      let starter = club.next++ % rotationSize;
      if (postseason) {
        const rested = club.lastStart.findIndex(
          (last) => day - last > starterRestDays,
        );
        if (rested >= 0) starter = rested;
      }
      club.lastStart[starter] = day;
      return manage(
        {
          ...rosterForTeam,
          name,
          starter: rosterForTeam.rotation[starter],
        },
        club.history,
        day,
        drawSeed(random),
        name === team ? managerId : undefined,
        legacyPinchHitting,
      );
    });
    const userSide = [away, home].indexOf(team);
    if (
      alternate &&
      userSide >= 0 &&
      sides[1 - userSide].staff[0].hand === "L"
    ) {
      Object.assign(sides[userSide].team, {
        lineup: alternate.lineup,
        positions: alternate.positions,
        bench: alternate.bench,
        battingOrder,
      });
    }
    if (managerRules === 0 && userSide >= 0)
      sides[userSide].team.tactics = undefined;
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
      managers.get(club.name)?.finish(day, club.history, manager.staff[0].id);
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
      if (club.name === win) {
        club.w++;
        const opponent = boxesForGame[1 - i].name;
        club.opponents[opponent] = (club.opponents[opponent] ?? 0) + 1;
      } else club.l++;
      if (club.name === team) {
        boxes.push(boxesForGame);
        regular.add(
          line,
          manager.staff.map((p) => p.id),
        );
      }
    }
    return {
      pitcherIds: postseason
        ? sides.map((manager) => manager.staff.map((p) => p.id))
        : [],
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

  function advance(
    days: number,
    observe?: (boxes: ReturnType<typeof simulate>["boxes"]) => void,
  ) {
    const gamesPerDay = Object.keys(clubs).length / 2;
    const end = Math.min(games.length, scheduleIndex + days * gamesPerDay);
    while (scheduleIndex < end) {
      const g = games[scheduleIndex++];
      const game = playGame(g.away, g.home, g.day);
      observe?.(game.boxes);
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

  function nextSeries() {
    if (scheduleIndex !== games.length || rounds.length >= stages.length)
      return [];
    return matchups(standings(), rounds);
  }
  function simulateRound() {
    const pairs = nextSeries();
    if (!pairs.length) throw Error("Round unavailable");
    const stage = stages[rounds.length];
    const start = games.at(-1)!.day + stage.start;
    const seriesWins = Math.ceil(stage.hosts.length / 2);
    const series = pairs.map(([high, low]) => {
      const results = [];
      let wins = 0,
        losses = 0;
      while (wins < seriesWins && losses < seriesWins) {
        const index = wins + losses;
        const host = stage.hosts[index] === "H";
        const day = start + stage.days[index];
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
    if (!pending) return;
    const seriesWins = Math.ceil(stages[rounds.length].hosts.length / 2);
    return pending.map(({ high, low, results }) => {
      const played = results.slice(0, day);
      const wins = played.filter((g) => g.win === high).length;
      const losses = played.length - wins;
      let winner = "";
      if (wins === seriesWins) winner = high;
      if (losses === seriesWins) winner = low;
      return { high, low, results: played, wins, losses, winner };
    });
  }
  function postseasonStats() {
    const totals = playerTotals();
    let gamesPlayed = 0;
    for (const series of [...rounds.flat(), ...(activeRound() ?? [])]) {
      for (const game of series.results) {
        const side = game.boxes.findIndex((box) => box.name === team);
        if (side < 0) continue;
        totals.add(game.boxes[side], game.pitcherIds[side]);
        gamesPlayed++;
      }
    }
    return {
      gamesPlayed,
      batting: totals.batting,
      pitching: Object.fromEntries(totals.pitching),
    };
  }
  function playoffDay() {
    return day;
  }
  return {
    stages,
    hard,
    managerRules,
    nextSeries,
    races: () => races(standings()),
    activeRound,
    playoffDay,
    fipConstant: () => fipOffset(league),
    standings,
    advance,
    playoffs,
    rounds,
    boxes,
    pitching: regular.pitching,
    batting: regular.batting,
    postseasonStats,
    year,
    seed,
    team,
  };
}
