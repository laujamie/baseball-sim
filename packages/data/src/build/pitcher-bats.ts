import { neutralTendencies, type Batter, type Rates } from "@eras/engine";
import type { AnnualLine } from "../ratings/inputs.ts";
import { opportunities, playerFactors } from "../ratings/regression.ts";

// Pitchers rarely reach the hitter-card thresholds. Regress their batting
// lines toward other pitchers from the era, excluding regular position players.
export function pitcherBats(
  lines: AnnualLine[],
  annual: Record<number, { era: Rates }>,
  era: Rates,
) {
  const arms = new Set<number>();
  const faced = new Map<string, number>();
  for (const row of lines) {
    if (row.role === "bat") continue;
    arms.add(row.id);
    const key = row.year + "/" + row.id;
    faced.set(key, (faced.get(key) ?? 0) + row.pa);
  }
  const groups = new Map<number, AnnualLine[]>();
  const sample = new Map<number, AnnualLine>();
  for (const row of lines) {
    if (row.role !== "bat" || !arms.has(row.id) || !row.pa) continue;
    if (!groups.has(row.id)) groups.set(row.id, []);
    groups.get(row.id)!.push(row);
    // Keep emergency mound appearances by position players out of the prior.
    if ((faced.get(row.year + "/" + row.id) ?? 0) < row.pa || row.pa >= 200)
      continue;
    const total = sample.get(row.year);
    if (!total)
      sample.set(row.year, {
        ...row,
        trackedStrikeoutPA: row.trackedStrikeoutPA ?? row.pa,
        coverage: { ...opportunities(row) },
      });
    else {
      const counts = opportunities(row);
      for (const key of Object.keys(counts) as (keyof typeof counts)[])
        total.coverage![key] += counts[key];
      total.trackedStrikeoutPA! += row.trackedStrikeoutPA ?? row.pa;
      for (const key of [
        "pa",
        "K",
        "BB",
        "HBP",
        "HR",
        "hits",
        "doubles",
        "triples",
      ] as const)
        total[key] += row[key];
    }
  }
  const prior = [...sample.values()];
  const average = playerFactors(prior, [], annual, era);
  const players: Record<
    number,
    Pick<Batter, "factors" | "hand" | "tendencies">
  > = {};
  for (const [id, rows] of groups) {
    const first = rows[0];
    if (first.role !== "bat") continue;
    players[id] = {
      hand: first.hand,
      tendencies: first.tendencies ?? neutralTendencies,
      factors: playerFactors(rows, prior, annual, era, {
        strength: 1,
        weight: () => 1,
      }),
    };
  }
  return { average, players };
}
