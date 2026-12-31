import {
  events,
  pitcherStyles,
  lineupSize,
  benchSize,
  rotationSize,
  neutralPlatoon,
  type Batter,
  type CatcherDefense,
  type Player,
  type Rates,
  type Platoon,
  type Staff,
  type StealDefense,
} from "@eras/engine";
import type { Card, Era, SeasonClub } from "../index.ts";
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

function checkCatcher(name: string, defense: CatcherDefense) {
  checkStealDefense(name, defense);
  if (!defense.receiving) return;
  const { K, BB, passes, starts } = defense.receiving;
  if (
    ![K, BB, passes].every((n) => Number.isFinite(n) && n > 0) ||
    !Number.isInteger(starts) ||
    starts < 0
  )
    throw Error("Invalid receiving ratings for " + name);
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
  if (ratings.catcher !== undefined) checkCatcher(name, ratings.catcher);
  const { speed } = ratings;
  if (
    speed !== undefined &&
    (!Number.isFinite(speed.rating) ||
      Math.abs(speed.rating) > 3 ||
      !validAttempts(speed.taken, speed.chances))
  )
    throw Error("Invalid speed for " + name);
  if (ratings.range !== undefined && !Number.isFinite(ratings.range))
    throw Error("Invalid range for " + name);
}

// Source rows acquire platoon ratings before event factors are projected.
export function checkSourceRatings(row: Profile | (AnnualLine & Platoon)) {
  checkPlatoon(row);
  if (row.role === "bat") checkTendencies(row.name, row.tendencies);
  else {
    if (!Number.isSafeInteger(row.pitches) || row.pitches < 0)
      throw Error(
        "Missing pitch totals for " + row.name + ". Run pnpm data:retro.",
      );
    checkStealDefense(row.name, row.holdRunners);
  }
}

export function checkRates(rates: Rates, description: string) {
  for (const event of events) {
    const value = rates?.[event];
    if (!Number.isFinite(value) || value < 0)
      throw Error("Invalid " + event + " " + description);
  }
}

function checkPlayer(player: Player) {
  checkPlatoon(player);
  const profile = player.pitchProfile;
  if (profile) {
    const balance = profile.flyGroundBalance;
    if (
      balance !== undefined &&
      (!Number.isFinite(balance) || Math.abs(balance) > 1)
    )
      throw Error("Invalid fly-ground balance for " + player.name);
    if (profile.style !== undefined && !pitcherStyles.includes(profile.style))
      throw Error("Invalid pitching style for " + player.name);
    for (const effects of [profile.KByStyle, profile.BBByStyle]) {
      if (effects === undefined) continue;
      if (
        !effects ||
        typeof effects !== "object" ||
        Array.isArray(effects) ||
        Object.entries(effects).some(
          ([key, value]) =>
            !pitcherStyles.some((style) => style === key) ||
            !Number.isFinite(value) ||
            Math.abs(value) > 1,
        )
      )
        throw Error("Invalid style effects for " + player.name);
    }
    const factors = [
      profile.B,
      profile.C,
      profile.S,
      profile.F,
      profile.X,
      profile.ground,
      profile.fly,
      profile.line,
    ];
    if (factors.some((factor) => !Number.isFinite(factor) || factor <= 0))
      throw Error("Invalid pitch profile for " + player.name);
  }
  checkRates(player.factors, "factor for " + player.name);
}

function checkCosts({ name, costs }: Card, eras: number[]) {
  if (!eras.every((d) => [1, 2, 3, 4, 5].includes(costs?.[d])))
    throw Error("Invalid draft cost for " + name);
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
    !Number.isFinite(pitcher.pitchesPerGame) ||
    pitcher.pitchesPerGame <= 0 ||
    !Number.isFinite(pitcher.quality) ||
    !Number.isFinite(pitcher.closer) ||
    !Number.isFinite(pitcher.setup)
  )
    throw Error("Invalid pitching ratings for " + pitcher.name);
}

// Historical starts store a pitcher index followed by the batting order.
export function checkStarts(club: SeasonClub, name: string) {
  if (!club.starts.length) throw Error("Missing starts for " + name);
  for (const [starter, ...order] of club.starts) {
    if (
      !club.starters[starter] ||
      order.length !== lineupSize ||
      order.some((index) => !club.hitters[index])
    )
      throw Error("Incomplete lineup for " + name);
  }
}

function checkWindow(era: Era) {
  const rows = era.running.pitchCounts;
  if (
    rows &&
    (rows.length !== 12 ||
      rows.some((row) =>
        [row.B, row.C, row.S, row.F, row.X, row.H].some(
          (n) => !Number.isSafeInteger(n) || n <= 0,
        ),
      ))
  )
    throw Error("Invalid pitch counts for " + era.d);
  checkRates(era.era, "rate for " + era.d + "s");
  checkPlayer(era.average.L);
  checkPlayer(era.average.R);
  for (const card of era.pool) {
    if (card.role === "bat") checkBatter(card);
    else checkPitcher(card);
  }
  for (const [name, club] of Object.entries(era.legends)) {
    if (
      club.lineup.length !== lineupSize ||
      club.bench.length > benchSize ||
      club.rotation.length !== rotationSize
    )
      throw Error("Invalid roster for " + name);
    club.lineup.forEach(checkBatter);
    club.bench.forEach(checkBatter);
    club.rotation.forEach(checkPitcher);
    club.bullpen.forEach(checkPitcher);
  }
  for (const [year, season] of Object.entries(era.seasons)) {
    for (const [name, club] of Object.entries(season)) {
      checkStarts(club, year + " " + name);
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
  const eras = data.windows.map((w) => w.d);
  for (const { pool } of data.windows)
    for (const card of pool) checkCosts(card, eras);
  return data;
}
