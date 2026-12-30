/**
 * Grade the careers of managers active in the game's seasons.
 *
 * The information used here was obtained free of charge from and is copyrighted
 * by Retrosheet. Interested parties may contact Retrosheet at
 * "www.retrosheet.org".
 */
import { writeFileSync } from "node:fs";
import { openArchive } from "./archives.ts";
import {
  careerGrade,
  championshipRound,
  type FurthestRoundByYear,
  type ManagerSeason,
} from "./careers.ts";
import { getOrAdd } from "./collections.ts";
import { type CsvRow, readCsv, selectColumns } from "./csv.ts";
import { dailyLogs, downloadArchives } from "./download.ts";
import { roundHalfToEven } from "./numbers.ts";
import {
  evenOdds,
  expectedWinShare,
  type ManagerStint,
  RosterStrength,
  stintKey,
} from "./roster-strength.ts";
import { firstYear, franchise, lastYear } from "./seasons.ts";

const minimumGames = 162;
const output = new URL(
  "../../../engine/src/manager/careers.json",
  import.meta.url,
);
const rounds: Record<string, number> = {
  wildcard: 1,
  divisionseries: 2,
  lcs: 3,
  worldseries: 4,
};
const forfeitWithoutLineup = "CHA197907122";
const priorAverageEvents = 20;

type Name = { first: string; last: string; debut: number };

function emptyUsage() {
  return {
    games: 0,
    starts: 0,
    battersFaced: 0,
    pinchHitters: 0,
    gamesWithStealsAndBunts: 0,
    attempts: 0,
    bunts: 0,
  };
}
type Usage = ReturnType<typeof emptyUsage>;
function emptyCareer() {
  return { ...emptyUsage(), wins: 0, losses: 0 };
}

type TeamGame = {
  stint: ManagerStint;
  leagueUnderSameDHRule: Usage;
  recordsStealsAndBunts: boolean;
};
type Decisions = {
  stint: ManagerStint;
  wins: number;
  decisionsWithLineup: number;
  forfeitsWithoutLineup: number;
};

function readTable(name: "batting" | "pitching" | "teamstats") {
  return openArchive(name).then((archive) => archive.read(name + ".csv"));
}

async function readNamesOfManagersInGameYears() {
  const line = selectColumns("id firstname lastname first_g last_g");
  const archive = await openArchive("biodata");
  const names = new Map<string, Name>();
  for (const row of readCsv(await archive.read("managers0.csv"), line)) {
    const debut = row.text(line.first_g).slice(0, 4);
    const finale = row.text(line.last_g).slice(0, 4);
    if (finale >= String(firstYear) && debut <= String(lastYear))
      names.set(row.text(line.id), {
        first: row.text(line.firstname),
        last: row.text(line.lastname),
        debut: Number(debut),
      });
  }
  return names;
}

async function readGames(earliest: number) {
  const line = selectColumns(
    "gid team mgr date gametype start_f10 win loss stattype b_sb b_cs b_sh b_r",
  );
  const games = new Map<string, TeamGame>();
  const careers = new Map<string, ReturnType<typeof emptyCareer>>();
  const leagues = new Map<string, Usage>();
  const scoring = new Map<number, { games: number; runs: number }>();
  const clubs = new Map<string, { wins: number; games: number }>();
  const decisions = new Map<string, Decisions>();
  const postseason = new Map<string, FurthestRoundByYear>();
  const latestWorldSeriesWins = new Map<number, string>();
  const active = new Set<string>();
  const firstInheritedYear = earliest - 1;

  for (const row of readCsv(await readTable("teamstats"), line)) {
    const date = row.text(line.date);
    const year = Number(date.slice(0, 4));
    const inRange = year >= firstInheritedYear && year <= lastYear;
    if (!inRange || !row.equals(line.stattype, "value")) continue;
    const club = franchise(row.text(line.team));
    const manager = row.text(line.mgr);
    const wins = row.integerOrZero(line.win);
    const losses = row.integerOrZero(line.loss);
    const kind = row.text(line.gametype);
    if (kind in rounds) {
      const results = getOrAdd(
        postseason,
        manager,
        (): FurthestRoundByYear => new Map(),
      );
      results.set(year, Math.max(results.get(year) ?? 0, rounds[kind]));
      const win = date + "/" + manager;
      const isLatestWin = win > (latestWorldSeriesWins.get(year) ?? "");
      if (kind === "worldseries" && wins && isLatestWin)
        latestWorldSeriesWins.set(year, win);
    }
    if (kind !== "regular") continue;
    const record = getOrAdd(clubs, `${year}/${club}`, () => ({
      wins: 0,
      games: 0,
    }));
    record.wins += wins;
    record.games += wins + losses;
    if (year < earliest) continue;

    if (year >= firstYear) active.add(manager);
    const season = getOrAdd(scoring, year, () => ({ games: 0, runs: 0 }));
    season.games++;
    season.runs += row.integerOrZero(line.b_r);

    const stint = { year, club, manager };
    const decided = getOrAdd(decisions, stintKey(stint), () => ({
      stint,
      wins: 0,
      decisionsWithLineup: 0,
      forfeitsWithoutLineup: 0,
    }));
    const game = row.text(line.gid);
    decided.wins += wins;
    if (game === forfeitWithoutLineup) decided.forfeitsWithoutLineup++;
    else decided.decisionsWithLineup += wins + losses;

    const career = getOrAdd(careers, manager, emptyCareer);
    career.wins += wins;
    career.losses += losses;
    const designatedHitter = !row.isEmpty(line.start_f10);
    const leagueUnderSameDHRule = getOrAdd(
      leagues,
      `${year}/${designatedHitter}`,
      emptyUsage,
    );
    const recordsStealsAndBunts = [line.b_sb, line.b_cs, line.b_sh].every(
      (column) => !row.isEmpty(column),
    );
    for (const usage of [career, leagueUnderSameDHRule]) {
      usage.games++;
      if (!recordsStealsAndBunts) continue;
      usage.gamesWithStealsAndBunts++;
      usage.attempts +=
        row.integerOrZero(line.b_sb) + row.integerOrZero(line.b_cs);
      usage.bunts += row.integerOrZero(line.b_sh);
    }
    games.set(gameKey(row, line), {
      stint,
      leagueUnderSameDHRule,
      recordsStealsAndBunts,
    });
  }

  for (const [year, clinchingWin] of latestWorldSeriesWins) {
    const [, champion] = clinchingWin.split("/");
    postseason.get(champion)!.set(year, championshipRound);
  }
  return { games, careers, scoring, clubs, decisions, postseason, active };
}

function gameKey(row: CsvRow, line: { gid: number; team: number }) {
  return row.text(line.gid) + "/" + row.text(line.team);
}

type Games = Awaited<ReturnType<typeof readGames>>;

async function readPitching({ games, careers }: Games) {
  const line = selectColumns(
    "gid team p_gs stattype id p_bfp p_h p_d p_t p_hr p_w p_hbp",
  );
  const strength = new RosterStrength();
  for (const row of readCsv(await readTable("pitching"), line)) {
    if (!row.equals(line.stattype, "value")) continue;
    const game = games.get(gameKey(row, line));
    if (!game) continue;
    const faced = row.integerOrZero(line.p_bfp);
    strength.add(game.stint, row.text(line.id), {
      pa: faced,
      hits: row.integerOrZero(line.p_h),
      doubles: row.integerOrZero(line.p_d),
      triples: row.integerOrZero(line.p_t),
      homers: row.integerOrZero(line.p_hr),
      walks: row.integerOrZero(line.p_w),
      hitByPitch: row.integerOrZero(line.p_hbp),
    });
    if (!row.isSet(line.p_gs) || row.isEmpty(line.p_bfp)) continue;
    for (const usage of [
      game.leagueUnderSameDHRule,
      careers.get(game.stint.manager)!,
    ]) {
      usage.starts++;
      usage.battersFaced += faced;
    }
  }
  return strength;
}

async function readBatting({ games, careers }: Games) {
  const line = selectColumns(
    "gid team ph stattype id b_pa b_h b_d b_t b_hr b_w b_hbp",
  );
  const strength = new RosterStrength();
  for (const row of readCsv(await readTable("batting"), line)) {
    if (!row.equals(line.stattype, "value")) continue;
    const game = games.get(gameKey(row, line));
    if (!game) continue;
    strength.add(game.stint, row.text(line.id), {
      pa: row.integerOrZero(line.b_pa),
      hits: row.integerOrZero(line.b_h),
      doubles: row.integerOrZero(line.b_d),
      triples: row.integerOrZero(line.b_t),
      homers: row.integerOrZero(line.b_hr),
      walks: row.integerOrZero(line.b_w),
      hitByPitch: row.integerOrZero(line.b_hbp),
    });
    if (!row.isSet(line.ph)) continue;
    game.leagueUnderSameDHRule.pinchHitters++;
    careers.get(game.stint.manager)!.pinchHitters++;
  }
  return strength;
}

function averageManagerUsage(games: Games["games"]) {
  const managers = new Map<
    string,
    Omit<Usage, "games" | "starts" | "gamesWithStealsAndBunts">
  >();
  for (const game of games.values()) {
    const { stint, leagueUnderSameDHRule: league } = game;
    const expected = getOrAdd(managers, stint.manager, () => ({
      battersFaced: 0,
      pinchHitters: 0,
      attempts: 0,
      bunts: 0,
    }));
    expected.battersFaced += league.battersFaced / league.starts;
    expected.pinchHitters += league.pinchHitters / league.games;
    if (!game.recordsStealsAndBunts) continue;
    expected.attempts += league.attempts / league.gamesWithStealsAndBunts;
    expected.bunts += league.bunts / league.gamesWithStealsAndBunts;
  }
  return managers;
}

function buildHistories(
  { decisions, clubs, scoring }: Games,
  batting: RosterStrength,
  pitching: RosterStrength,
) {
  const scored = batting.estimateRunsPerGame(scoring);
  const allowed = pitching.estimateRunsPerGame(scoring);
  const histories = new Map<string, ManagerSeason[]>();
  const inOrder = [...decisions].sort(([a], [b]) => (a < b ? -1 : 1));
  for (const [key, decided] of inOrder) {
    const { stint, wins, decisionsWithLineup, forfeitsWithoutLineup } = decided;
    const decisions = decisionsWithLineup + forfeitsWithoutLineup;
    if (!decisions) continue;
    const { year, club, manager } = stint;
    const before = clubs.get(`${year - 1}/${club}`);
    getOrAdd(histories, manager, () => []).push({
      year,
      club,
      wins,
      decisions,
      winsExpectedFromRoster:
        decisionsWithLineup *
          expectedWinShare(scored.get(key), allowed.get(key)) +
        forfeitsWithoutLineup * evenOdds,
      clubWinRateYearBefore: before?.games
        ? before.wins / before.games
        : evenOdds,
    });
  }
  return histories;
}

async function buildCareers() {
  const names = await readNamesOfManagersInGameYears();
  const earliest = Math.min(...[...names.values()].map(({ debut }) => debut));
  const totals = await readGames(earliest);
  const pitching = await readPitching(totals);
  const batting = await readBatting(totals);
  const histories = buildHistories(totals, batting, pitching);
  const averages = averageManagerUsage(totals.games);

  const managers = [...totals.active]
    .flatMap((id) => {
      const name = names.get(id);
      return name ? [{ id, ...name }] : [];
    })
    .sort(
      (a, b) =>
        compare(a.last, b.last) ||
        compare(a.first, b.first) ||
        compare(a.id, b.id),
    );
  const careers = managers.flatMap(({ id, first, last }) => {
    const career = totals.careers.get(id)!;
    if (career.games < minimumGames || !career.starts) return [];
    const history = histories.get(id)!;
    const average = averages.get(id)!;
    const perStart = career.battersFaced / career.starts;
    const ratio = (events: number, expected: number) =>
      roundHalfToEven(
        (events + priorAverageEvents) / (expected + priorAverageEvents),
        3,
      );
    const summary = {
      name: `${first} ${last}`,
      grade: careerGrade(history, totals.postseason.get(id) ?? new Map()),
      games: career.games,
      wins: career.wins,
      losses: career.losses,
      expectedWins: roundHalfToEven(
        history.reduce(
          (total, season) => total + season.winsExpectedFromRoster,
          0,
        ),
        2,
      ),
      battersPerStart: roundHalfToEven(perStart, 2),
      pinchHittersPerGame: roundHalfToEven(
        career.pinchHitters / career.games,
        2,
      ),
      starterAdjustment: roundHalfToEven(
        perStart - average.battersFaced / career.games,
        2,
      ),
      stealRatio: ratio(career.attempts, average.attempts),
      buntRatio: ratio(career.bunts, average.bunts),
      benchRatio:
        average.pinchHitters && career.pinchHitters
          ? roundHalfToEven(career.pinchHitters / average.pinchHitters, 3)
          : 1,
    };
    return [[id, summary] as const];
  });
  return Object.fromEntries(careers);
}

function compare(a: string, b: string) {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

await downloadArchives(dailyLogs);
const careers = await buildCareers();
writeFileSync(output, JSON.stringify(careers, null, 2) + "\n");
console.log("Generated", Object.keys(careers).length, "manager careers");
