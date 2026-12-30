import { getOrAdd } from "./collections.ts";
import { type CsvRow, selectColumns } from "./csv.ts";
import {
  outingKey,
  type PlayerRole,
  type PlayTotals,
  splitKey,
} from "./play-totals.ts";
import { hasPlayer } from "./players.ts";
import { round } from "./numbers.ts";
import type { SeasonTables } from "./season-tables.ts";
import { firstCompleteYear } from "./seasons.ts";

/** Pitches per batter where sequences are missing. */
const estimatedPitches = 3.85;

/** A player's totals for one club and role. Pitchers count what they allowed. */
export type PlayerStats = ReturnType<typeof emptyStats>;

export function emptyStats() {
  return {
    games: 0,
    /** Plate appearances, or batters faced. */
    pa: 0,
    atBats: 0,
    hits: 0,
    doubles: 0,
    triples: 0,
    homers: 0,
    walks: 0,
    strikeouts: 0,
    hitByPitch: 0,
    runs: 0,
    // Batting
    sacrificeFlies: 0,
    sacrificeBunts: 0,
    stealAttempts: 0,
    /** Steals and attempts from games that also recorded caught stealing. */
    trackedSteals: 0,
    trackedAttempts: 0,
    // Pitching
    pitches: 0,
    outs: 0,
    earnedRuns: 0,
    /** Runs in games without earned run records. */
    unclassifiedRuns: 0,
    saves: 0,
    holds: 0,
    caughtStealing: 0,
    stealsAllowed: 0,
  };
}

export type PlayerStint = {
  team: string;
  player: string;
  role: PlayerRole;
  stats: PlayerStats;
};

const batting = selectColumns(
  "gametype",
  "stattype",
  "team",
  "id",
  "b_pa",
  "b_ab",
  "b_h",
  "b_d",
  "b_t",
  "b_hr",
  "b_w",
  "b_k",
  "b_hbp",
  "b_r",
  "b_sf",
  "b_sh",
  "b_sb",
  "b_cs",
);
const pitching = selectColumns(
  "gametype",
  "stattype",
  "gid",
  "team",
  "id",
  "p_gs",
  "p_gf",
  "p_bfp",
  "p_h",
  "p_d",
  "p_t",
  "p_hr",
  "p_w",
  "p_k",
  "p_hbp",
  "p_r",
  "p_er",
  "p_sh",
  "p_sf",
  "p_sb",
  "p_cs",
  "p_ipouts",
  "wp",
  "save",
);

/** Games each pitcher started. */
export function findStarts(season: SeasonTables) {
  const starts = new Set<string>();
  for (const row of season.rows("pitching", pitching))
    if (row.isSet(pitching.p_gs))
      starts.add(outingKey(row.text(pitching.gid), row.text(pitching.id)));
  return starts;
}

/** Total every player's box scores, listing hitters before pitchers. */
export function totalPlayers(season: SeasonTables, plays: PlayTotals) {
  const stints = new Map<string, PlayerStint>();
  const historical = season.year < firstCompleteYear;
  const isUsable = (row: CsvRow, player: number, opportunities: number) =>
    !historical || (hasPlayer(row, player) && !row.isEmpty(opportunities));
  function statsFor(team: string, player: string, role: PlayerRole) {
    return getOrAdd(stints, splitKey(team, player, role), () => ({
      team,
      player,
      role,
      stats: emptyStats(),
    })).stats;
  }

  for (const row of season.rows("batting", batting)) {
    if (!isUsable(row, batting.id, batting.b_pa)) continue;
    addBatting(
      statsFor(row.text(batting.team), row.text(batting.id), "bat"),
      row,
    );
  }
  for (const row of season.rows("pitching", pitching)) {
    if (!isUsable(row, pitching.id, pitching.p_bfp)) continue;
    const role = row.isSet(pitching.p_gs) ? "sp" : "rp";
    addPitching(
      statsFor(row.text(pitching.team), row.text(pitching.id), role),
      row,
      role,
      plays,
      historical,
    );
  }
  return [...stints.values()];
}

function addBatting(stats: PlayerStats, row: CsvRow) {
  const steals = row.integer(batting.b_sb);
  const attempts = steals + row.integer(batting.b_cs);
  stats.games++;
  stats.pa += row.integer(batting.b_pa);
  stats.atBats += row.integer(batting.b_ab);
  stats.hits += row.integer(batting.b_h);
  stats.doubles += row.integer(batting.b_d);
  stats.triples += row.integer(batting.b_t);
  stats.homers += row.integer(batting.b_hr);
  stats.walks += row.integer(batting.b_w);
  stats.strikeouts += row.integer(batting.b_k);
  stats.hitByPitch += row.integer(batting.b_hbp);
  stats.runs += row.integer(batting.b_r);
  stats.sacrificeFlies += row.integer(batting.b_sf);
  stats.sacrificeBunts += row.integer(batting.b_sh);
  stats.stealAttempts += attempts;
  if (!row.isEmpty(batting.b_cs)) {
    stats.trackedSteals += steals;
    stats.trackedAttempts += attempts;
  }
}

function addPitching(
  stats: PlayerStats,
  row: CsvRow,
  role: PlayerRole,
  plays: PlayTotals,
  historical: boolean,
) {
  const outing = plays.outings.get(
    outingKey(row.text(pitching.gid), row.text(pitching.id)),
  );
  const faced = row.integer(pitching.p_bfp);
  const walks = row.integer(pitching.p_w);
  const hitByPitch = row.integer(pitching.p_hbp);
  const runs = row.integer(pitching.p_r);
  const outs = row.integer(pitching.p_ipouts);
  stats.games++;
  stats.pa += faced;
  stats.hits += row.integer(pitching.p_h);
  stats.doubles += row.integer(pitching.p_d);
  stats.triples += row.integer(pitching.p_t);
  stats.homers += row.integer(pitching.p_hr);
  stats.walks += walks;
  stats.strikeouts += row.integer(pitching.p_k);
  stats.hitByPitch += hitByPitch;
  stats.runs += runs;
  stats.outs += outs;
  stats.atBats +=
    faced -
    walks -
    hitByPitch -
    row.integer(pitching.p_sh) -
    row.integer(pitching.p_sf) -
    (outing?.interference ?? 0);

  // Each batter sees at least one pitch, so a lower count is incomplete.
  const pitches = outing?.pitches ?? 0;
  stats.pitches +=
    historical && pitches < faced ? round(estimatedPitches * faced) : pitches;
  if (row.isEmpty(pitching.p_er)) stats.unclassifiedRuns += runs;
  else stats.earnedRuns += row.integer(pitching.p_er);
  if (!row.isEmpty(pitching.p_cs) && !row.isEmpty(pitching.p_sb)) {
    stats.caughtStealing += row.integer(pitching.p_cs);
    stats.stealsAllowed += row.integer(pitching.p_sb);
  }

  if (row.isSet(pitching.save)) stats.saves++;
  // The logs omit holds, so setup usage is an estimate.
  const lead = outing?.entryLead ?? 0;
  const held =
    role === "rp" &&
    lead >= 1 &&
    lead <= 3 &&
    outs > 0 &&
    runs < lead &&
    row.isEmpty(pitching.p_gf) &&
    row.isEmpty(pitching.wp);
  if (held) stats.holds++;
}
