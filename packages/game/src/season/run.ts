import { translateCard } from "../roster/translation.ts";
import { pitchersHit, usesDH } from "./dh.ts";
import { members, seasonCode, alignment } from "@eras/data";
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
import { catcherSchedule } from "./catchers.ts";
import { playoffStaff } from "./rotation.ts";
import { postseason } from "./formats.ts";
import { pct, matchups, races } from "./postseason.ts";
import { playerTotals } from "../stats/totals.ts";
import { withOrder, type Order } from "../roster/lineups.ts";

// Preload the same year the simulation will draw without advancing its RNG.
export function seasonYear(era: Era, seed: number, team?: string) {
  return drawYear(era, seeded(seed)(), team);
}

function drawYear(era: Era, sample: number, team?: string) {
  const eligible = new Set(
    [...new Set(era.draws)].filter((y) => !team || members(y).includes(team)),
  );
  const draws = era.draws.filter((y) => eligible.has(y));
  if (!draws.length) throw Error("Club was inactive throughout this era");
  return draws[Math.floor(sample * draws.length)];
}

export function season(
  eraWindow: Era,
  _modernGames: Fixture[],
  franchise: string,
  picks: Pick[],
  seed: number,
  hard = false,
  vsLeft?: Order,
  managerId?: Manager,
) {
  const random = seeded(seed);
  const year = drawYear(eraWindow, random(), franchise);
  const active = members(year);
  const team = seasonCode(franchise, year);
  const calendar = eraWindow.calendars[year];
  const games = calendar.games;
  const totals: Record<string, number> = {};
  for (const g of games)
    for (const c of [g.home, g.away]) totals[c] = (totals[c] ?? 0) + 1;
  const length = totals[team];
  const divisions = alignment(year);
  const al = new Set(
    Object.entries(divisions)
      .filter(([d]) => d.startsWith("AL"))
      .flatMap(([, clubs]) => clubs),
  );
  const stages = postseason(year, calendar);
  const rules = eraRules(eraWindow.running, eraWindow.d);
  const translated = picks.map(({ pos, c }) => ({
    pos,
    c: translateCard(c, eraWindow.d),
  }));
  const field = {
    ...Object.fromEntries(
      active.map((c) => [seasonCode(c, year), eraWindow.legends[c]] as const),
    ),
    [team]: roster(translated),
  };
  const alternate = vsLeft ? roster(withOrder(translated, vsLeft)) : undefined;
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
        total: totals[name],
        first: year === 1981 ? { w: 0, l: 0 } : undefined,
        w: 0,
        l: 0,
        rs: 0,
        ra: 0,
        tie: random(),
        next: name === team ? 0 : Math.floor(random() * rotationSize),
        opponents: {} as Record<string, number>,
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
  const catchers = new Map(
    Object.keys(field).map((name) => [name, catcherSchedule()]),
  );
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
    const dh = usesDH(eraWindow.d, al.has(home));
    const sides = [away, home].map((name) => {
      const club = clubs[name],
        rosterForTeam = field[name];
      const opponent = managers.get(name);
      if (opponent) {
        const card = opponent.prepare(day, club.history, postseason, dh);
        return manage(
          { ...card, name },
          club.history,
          day,
          drawSeed(random),
          undefined,
          { year, postseason },
        );
      }
      const pitching = postseason
        ? playoffStaff(rosterForTeam, club.history, day)
        : {
            starter: rosterForTeam.rotation[club.next++ % rotationSize],
            bullpen: rosterForTeam.bullpen,
          };
      return manage(
        {
          ...rosterForTeam,
          name,
          ...pitching,
        },
        club.history,
        day,
        drawSeed(random),
        name === team ? managerId : undefined,
        { year, postseason },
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
    // Recorded lineups already rest their catchers, and nobody sits in October.
    if (!postseason)
      for (const { team: club } of sides) {
        if (managers.has(club.name)) continue;
        const { lineup, positions = [], bench = [], battingOrder } = club;
        const prepare = catchers.get(club.name)!;
        Object.assign(
          club,
          prepare({ lineup, positions, bench, battingOrder }, day),
        );
      }
    if (!dh)
      for (const side of sides)
        pitchersHit(side.team, side.staff, eraWindow.pitcherBats);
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
      // The 1981 strike ran from June 12 until August.
      if (club.first && day < 162) club.first[club.name === win ? "w" : "l"]++;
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
      (a, b) => pct(b) - pct(a) || b.rs - b.ra - (a.rs - a.ra) || a.tie - b.tie,
    );
  }

  function advance(
    count: number,
    observe?: (boxes: ReturnType<typeof simulate>["boxes"]) => void,
  ) {
    for (const boxes of advanceSteps(count)) observe?.(boxes);
  }

  // Pause only between complete league games. Both paths consume the same RNG.
  function* advanceSteps(count: number) {
    const target = Math.min(length, boxes.length + count);
    if (target === boxes.length) return;
    // Stop before the next user game, even on a doubleheader. At the
    // user's season finale finish the other clubs' remaining fixtures.
    while (scheduleIndex < games.length) {
      const next = games[scheduleIndex];
      if (
        boxes.length === target &&
        target < length &&
        (next.day !== games[scheduleIndex - 1].day ||
          next.home === team ||
          next.away === team)
      )
        break;
      const g = games[scheduleIndex++];
      const game = playGame(g.away, g.home, g.day);
      yield game.boxes;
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
    return matchups(standings(), rounds, divisions, year, calendar);
  }
  function* simulateRound() {
    const pairs = nextSeries();
    if (!pairs.length) throw Error("Round unavailable");
    const stage = stages[rounds.length];
    const start = games.at(-1)!.day + stage.start;
    const seriesWins = Math.ceil(stage.hosts.length / 2);
    const sweeps =
      year === 1981 && !rounds.length
        ? races(standings(), divisions, year).flatMap((r) => r.sweeps)
        : [];
    const series = [];
    for (const [high, low] of pairs) {
      // A 1981 winner of both halves opened on the road, then hosted games 2–5.
      const sweep = sweeps.includes(high);
      const hosts = sweep ? "AHHHH" : stage.hosts;
      const days = sweep ? [0, 2, 3, 4, 5] : stage.days;
      const results = [];
      let wins = 0,
        losses = 0;
      while (wins < seriesWins && losses < seriesWins) {
        const index = wins + losses;
        const host = hosts[index] === "H";
        const day = start + days[index];
        const result = playGame(
          host ? low : high,
          host ? high : low,
          day,
          true,
        );
        results.push(result);
        yield;
        if (result.win === high) wins++;
        else losses++;
      }
      series.push({
        high,
        low,
        wins,
        losses,
        winner: wins === seriesWins ? high : low,
        results,
      });
    }
    return series;
  }

  let pending: (typeof rounds)[number] | undefined;
  let day = 0;
  function playoffs(singleGame = false) {
    const steps = playoffSteps(singleGame);
    while (!steps.next().done) {
      /* synchronous replay */
    }
  }
  function* playoffSteps(singleGame = false) {
    pending ??= yield* simulateRound();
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
      pitcherBatting: Object.fromEntries(totals.pitcherBatting),
      pitching: Object.fromEntries(totals.pitching),
    };
  }
  function playoffDay() {
    return day;
  }
  return {
    length,
    stages,
    hard,
    nextSeries,
    races: () => races(standings(), divisions, year),
    activeRound,
    playoffDay,
    fipConstant: () => fipOffset(league),
    standings,
    advance,
    advanceSteps,
    playoffSteps,
    playoffs,
    rounds,
    boxes,
    pitching: regular.pitching,
    batting: regular.batting,
    pitcherBatting: regular.pitcherBatting,
    postseasonStats,
    year,
    seed,
    team,
  };
}
