import { getOrAdd } from "./collections.ts";
import { type CsvRow, selectColumns } from "./csv.ts";
import {
  outingKey,
  type PlayerRole,
  type PlayTotals,
  splitKey,
} from "./play-totals.ts";
import { hasIdentifiedPlayer } from "./players.ts";
import { roundHalfToEven } from "./numbers.ts";
import type { SeasonTables } from "./season-tables.ts";
import { firstCompleteYear } from "./seasons.ts";

const estimatedPitchesPerBatter = 3.85;

const madeOrAllowed = {
  games: 0,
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
};
const battingOnly = {
  sacrificeFlies: 0,
  sacrificeBunts: 0,
  stealAttempts: 0,
  stealsWithCaughtRecorded: 0,
  attemptsWithCaughtRecorded: 0,
};
const pitchingOnly = {
  pitches: 0,
  outs: 0,
  earnedRuns: 0,
  runsWithoutEarnedRecord: 0,
  saves: 0,
  holds: 0,
  caughtStealing: 0,
  stealsAllowed: 0,
};
export type PlayerStats = ReturnType<typeof emptyStats>;

export function emptyStats() {
  return { ...madeOrAllowed, ...battingOnly, ...pitchingOnly };
}

export type PlayerStint = {
  team: string;
  player: string;
  role: PlayerRole;
  stats: PlayerStats;
};

const batting = selectColumns(
  "gametype stattype team id b_pa b_ab b_h b_d b_t b_hr b_w b_k b_hbp b_r b_sf",
  "b_sh b_sb b_cs",
);
const pitching = selectColumns(
  "gametype stattype gid team id p_gs p_gf p_bfp p_h p_d p_t p_hr p_w p_k",
  "p_hbp p_r p_er p_sh p_sf p_sb p_cs p_ipouts wp save",
);

export function findStarts(season: SeasonTables) {
  const starts = new Set<string>();
  for (const row of season.acceptedRows("pitching", pitching))
    if (row.isSet(pitching.p_gs))
      starts.add(outingKey(row.text(pitching.gid), row.text(pitching.id)));
  return starts;
}

export function totalPlayers(season: SeasonTables, plays: PlayTotals) {
  const stints = new Map<string, PlayerStint>();
  const historical = season.year < firstCompleteYear;
  const isUsable = (row: CsvRow, player: number, opportunities: number) =>
    !historical ||
    (hasIdentifiedPlayer(row, player) && !row.isEmpty(opportunities));
  function statsFor(team: string, player: string, role: PlayerRole) {
    return getOrAdd(stints, splitKey(team, player, role), () => ({
      team,
      player,
      role,
      stats: emptyStats(),
    })).stats;
  }

  for (const row of season.acceptedRows("batting", batting)) {
    if (!isUsable(row, batting.id, batting.b_pa)) continue;
    addBatting(
      statsFor(row.text(batting.team), row.text(batting.id), "bat"),
      row,
    );
  }
  for (const row of season.acceptedRows("pitching", pitching)) {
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
  const steals = row.integerOrZero(batting.b_sb);
  const attempts = steals + row.integerOrZero(batting.b_cs);
  stats.games++;
  stats.pa += row.integerOrZero(batting.b_pa);
  stats.atBats += row.integerOrZero(batting.b_ab);
  stats.hits += row.integerOrZero(batting.b_h);
  stats.doubles += row.integerOrZero(batting.b_d);
  stats.triples += row.integerOrZero(batting.b_t);
  stats.homers += row.integerOrZero(batting.b_hr);
  stats.walks += row.integerOrZero(batting.b_w);
  stats.strikeouts += row.integerOrZero(batting.b_k);
  stats.hitByPitch += row.integerOrZero(batting.b_hbp);
  stats.runs += row.integerOrZero(batting.b_r);
  stats.sacrificeFlies += row.integerOrZero(batting.b_sf);
  stats.sacrificeBunts += row.integerOrZero(batting.b_sh);
  stats.stealAttempts += attempts;
  if (!row.isEmpty(batting.b_cs)) {
    stats.stealsWithCaughtRecorded += steals;
    stats.attemptsWithCaughtRecorded += attempts;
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
  const faced = row.integerOrZero(pitching.p_bfp);
  const walks = row.integerOrZero(pitching.p_w);
  const hitByPitch = row.integerOrZero(pitching.p_hbp);
  const runs = row.integerOrZero(pitching.p_r);
  const outs = row.integerOrZero(pitching.p_ipouts);
  stats.games++;
  stats.pa += faced;
  stats.hits += row.integerOrZero(pitching.p_h);
  stats.doubles += row.integerOrZero(pitching.p_d);
  stats.triples += row.integerOrZero(pitching.p_t);
  stats.homers += row.integerOrZero(pitching.p_hr);
  stats.walks += walks;
  stats.strikeouts += row.integerOrZero(pitching.p_k);
  stats.hitByPitch += hitByPitch;
  stats.runs += runs;
  stats.outs += outs;
  stats.atBats +=
    faced -
    walks -
    hitByPitch -
    row.integerOrZero(pitching.p_sh) -
    row.integerOrZero(pitching.p_sf) -
    (outing?.interference ?? 0);

  const pitches = outing?.pitches ?? 0;
  const hasMissingPitches = pitches < faced;
  stats.pitches +=
    historical && hasMissingPitches
      ? roundHalfToEven(estimatedPitchesPerBatter * faced)
      : pitches;
  if (row.isEmpty(pitching.p_er)) stats.runsWithoutEarnedRecord += runs;
  else stats.earnedRuns += row.integerOrZero(pitching.p_er);
  if (!row.isEmpty(pitching.p_cs) && !row.isEmpty(pitching.p_sb)) {
    stats.caughtStealing += row.integerOrZero(pitching.p_cs);
    stats.stealsAllowed += row.integerOrZero(pitching.p_sb);
  }

  if (row.isSet(pitching.save)) stats.saves++;
  const lead = outing?.leadOnEntry ?? 0;
  const probablyEarnedHold =
    role === "rp" &&
    lead >= 1 &&
    lead <= 3 &&
    outs > 0 &&
    runs < lead &&
    row.isEmpty(pitching.p_gf) &&
    row.isEmpty(pitching.wp);
  if (probablyEarnedHold) stats.holds++;
}
