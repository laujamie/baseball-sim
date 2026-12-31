import {
  firstYear,
  firstCompleteYear,
  lastYear,
  yearsBetween,
  openArchive,
  readPlays,
  selectColumns,
  readCsv,
  outingPitches,
} from "@eras/data/import";
import { pitchesPerBatter } from "@eras/engine";

export type Start = { id: string; postseason: boolean; pitches: number };
const playoffs = new Set(["wildcard", "divisionseries", "lcs", "worldseries"]);

export async function readStarts() {
  const seasons = new Map(
    yearsBetween(firstYear, lastYear).map((year) => [year, [] as Start[]]),
  );
  const c = selectColumns("gid id stattype p_gs gametype p_bfp");
  const p = selectColumns("gid event pitcher pitches pa outs_post");
  const logs = await (await openArchive("pitching")).read("pitching.csv");
  const modern = new Map<string, Start>();
  for (const row of readCsv(logs, c)) {
    if (!row.isSet(c.p_gs) || !row.equals(c.stattype, "value")) continue;
    const type = row.text(c.gametype);
    if (type !== "regular" && !playoffs.has(type)) continue;
    const gid = row.text(c.gid),
      year = Number(gid.slice(3, 7));
    const starts = seasons.get(year);
    if (!starts || row.isEmpty(c.p_bfp)) continue;
    const id = row.text(c.id);
    const start = {
      id,
      postseason: type !== "regular",
      pitches: Math.round(row.integer(c.p_bfp) * pitchesPerBatter),
    };
    starts.push(start);
    if (year >= firstCompleteYear) modern.set(gid + id, start);
  }
  for (const year of yearsBetween(firstCompleteYear, lastYear)) {
    const totals = new Map<Start, number>();
    for (const row of await readPlays(await openArchive(year), year, p)) {
      const start = modern.get(row.text(p.gid) + row.text(p.pitcher));
      if (start)
        totals.set(start, (totals.get(start) ?? 0) + outingPitches(row, p));
    }
    for (const start of seasons.get(year)!) {
      const pitches = totals.get(start);
      if (!pitches && start.pitches > 0)
        throw Error("Missing pitches for " + start.id + " in " + year);
      start.pitches = pitches ?? 0;
    }
  }
  return seasons;
}

export function workloads(starts: Start[]) {
  const stats = new Map<string, { total: number; games: number }>();
  for (const { id, pitches, postseason } of starts) {
    if (postseason) continue;
    const line = stats.get(id) ?? { total: 0, games: 0 };
    line.total += pitches;
    line.games++;
    stats.set(id, line);
  }
  const regular: number[] = [],
    matched: number[] = [],
    drops: number[] = [];
  for (const { id, pitches, postseason } of starts) {
    const line = stats.get(id);
    if (!line) continue;
    const average = line.total / line.games;
    if (!postseason) regular.push(average);
    else if (line.games >= 10) {
      matched.push(average);
      drops.push(average - pitches);
    }
  }
  return { regular, matched, drops };
}
