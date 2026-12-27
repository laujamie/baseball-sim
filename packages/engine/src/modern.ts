import { baseOutState, type Rules, type Bases } from "./simulate.ts";
type Entry =
  | [count: number]
  | [
      count: number,
      outs: number,
      destinations: number[],
      scorers: number[],
      rbi: number,
      tag: string,
    ];
const runValue = 10;
const outCost = 4;
function progress(entry: Entry) {
  if (entry.length === 1) return 0;
  const [, outs, destinations, scorers] = entry;
  const bases = destinations.reduce(
    (total, player, i) => total + (player >= 0 ? i + 1 : 0),
    0,
  );
  return scorers.length * runValue + bases - outs * outCost;
}
export type TransitionData = Record<string, Entry[]>;
export type RunningProfile = {
  tables: TransitionData;
  situations: NonNullable<Rules["situations"]>;
};
export function eraRules(profile: RunningProfile): Rules {
  return { ...runnerRules(profile.tables), situations: profile.situations };
}
export function runnerRules(data: TransitionData): Rules {
  const tables = new Map<string, { total: number; entries: Entry[] }>();
  for (const [key, raw] of Object.entries(data)) {
    const entries = raw.slice();
    // The running bonus shifts draws toward the end of the table.
    if (key.endsWith("1B") || key.endsWith("2B"))
      entries.sort((a, b) => progress(a) - progress(b));
    tables.set(key, { entries, total: entries.reduce((s, e) => s + e[0], 0) });
  }
  return {
    automaticRunner: true,
    transition(event, bases, outs, batter, random, needed, bonus) {
      const state = baseOutState(bases, outs);
      const table = tables.get(state + ":" + event);
      if (!table) return;
      let u = random();
      // 4u(1-u) peaks at one, so the largest shift equals the bonus.
      if (event === "1B" || event === "2B") u += 4 * bonus * u * (1 - u);
      let roll = u * table.total;
      for (const row of table.entries) {
        if ((roll -= row[0]) >= 0) continue;
        if (row.length === 1) return;
        const [, added, dest, scorers, rbi, tag] = row;
        const players = [batter, ...bases];
        const scored = scorers.slice(0, needed).map((i) => players[i]!);
        return {
          bases: dest.map((i) => players[i] ?? null) as Bases,
          outs: outs + added,
          scored,
          dp: tag === "gdp",
          sf: tag === "sf",
          tag,
          rbi: Math.min(scored.length, rbi),
        };
      }
    },
  };
}
