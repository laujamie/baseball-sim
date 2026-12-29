import {
  events,
  neutralPlatoon,
  type Batter,
  type Player,
  type Platoon,
  type Staff,
  type StealDefense,
} from "@eras/engine";
import type { Era } from "../index.ts";
import type { Code } from "../teams.ts";
import type { AnnualLine, Profile } from "./inputs.ts";

function checkPlatoon(player: Platoon & { name: string }) {
  if (
    !Number.isFinite(player.share) ||
    player.share < 0 ||
    player.share > 1 ||
    !Array.isArray(player.contrast) ||
    player.contrast.length !== neutralPlatoon.contrast.length ||
    !player.contrast.every(Number.isFinite)
  )
    throw Error("Invalid platoon ratings for " + player.name);
}

function validAttempts(successes: number, attempts: number) {
  return (
    Number.isInteger(successes) &&
    Number.isInteger(attempts) &&
    successes >= 0 &&
    successes <= attempts
  );
}

function checkStealDefense(name: string, defense: StealDefense) {
  if (
    !Number.isFinite(defense?.caughtOdds) ||
    defense.caughtOdds <= 0 ||
    !Number.isFinite(defense.attemptRatio) ||
    defense.attemptRatio < 0 ||
    !validAttempts(defense.caught, defense.attempts)
  )
    throw Error("Invalid steal defense for " + name);
}

function checkTendencies(name: string, ratings: Batter["tendencies"]) {
  if (
    !Number.isFinite(ratings?.steal) ||
    ratings.steal < 0 ||
    !Number.isFinite(ratings.bunt) ||
    ratings.bunt < 0 ||
    !Number.isFinite(ratings.stealOdds) ||
    ratings.stealOdds <= 0 ||
    !validAttempts(ratings.stolen, ratings.attempts)
  )
    throw Error("Invalid tendencies for " + name);
  if (ratings.catcher !== undefined) checkStealDefense(name, ratings.catcher);
}

// Source rows acquire platoon ratings before event factors are projected.
export function checkSourceRatings(row: Profile | (AnnualLine & Platoon)) {
  checkPlatoon(row);
  if (row.role === "bat") checkTendencies(row.name, row.tendencies);
  else checkStealDefense(row.name, row.holdRunners);
}

function checkPlayer(player: Player) {
  checkPlatoon(player);
  for (const event of events) {
    const factor = player.factors?.[event];
    if (!Number.isFinite(factor) || factor < 0)
      throw Error("Invalid " + event + " factor for " + player.name);
  }
}

function checkBatter(batter: Batter) {
  checkPlayer(batter);
  checkTendencies(batter.name, batter.tendencies);
}

function checkPitcher(pitcher: Staff) {
  checkPlayer(pitcher);
  checkStealDefense(pitcher.name, pitcher.holdRunners);
  if (
    !Number.isInteger(pitcher.limit) ||
    pitcher.limit < 1 ||
    !Number.isFinite(pitcher.work) ||
    !Number.isFinite(pitcher.quality) ||
    !Number.isFinite(pitcher.closer) ||
    !Number.isFinite(pitcher.setup)
  )
    throw Error("Invalid pitching ratings for " + pitcher.name);
}

function checkWindow(era: Era) {
  checkPlayer(era.average.L);
  checkPlayer(era.average.R);
  for (const card of era.pool) {
    if (card.role === "bat") checkBatter(card);
    else checkPitcher(card);
  }
  for (const club of Object.values(era.legends)) {
    club.lineup.forEach(checkBatter);
    club.bench.forEach(checkBatter);
    club.rotation.forEach(checkPitcher);
    club.bullpen.forEach(checkPitcher);
  }
  for (const season of Object.values(era.seasons)) {
    for (const club of Object.values(season)) {
      club.hitters.forEach(checkBatter);
      club.starters.forEach(checkPitcher);
      club.relievers.forEach(checkPitcher);
    }
  }
}

export function parseGameData(raw: string) {
  const data: {
    windows: Era[];
    codes: Code[];
    games: { day: number; away: Code; home: Code }[];
  } = JSON.parse(raw);
  data.windows.forEach(checkWindow);
  return data;
}
