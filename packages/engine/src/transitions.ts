import { stealFactor, buntFactor } from "./manager/tactics.ts";
import type { Bases } from "./model.ts";
import { baseOutState, type Rules } from "./simulate.ts";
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
const stealFrom = new Map([
  ["sb2", 0],
  ["cs2", 0],
  ["sb3", 1],
  ["cs3", 1],
  ["sbh", 2],
  ["csh", 2],
]);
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
export function eraRules(
  profile: RunningProfile,
  individualSteals = true,
): Rules {
  return {
    ...runnerRules(profile.tables, individualSteals),
    situations: profile.situations,
  };
}
export function runnerRules(
  data: TransitionData,
  individualSteals = true,
): Rules {
  const tables = new Map<
    string,
    {
      total: number;
      entries: Entry[];
      steals: number;
      byBase: number[];
      successful: number[];
      bunts: number;
    }
  >();
  for (const [key, raw] of Object.entries(data)) {
    const entries = raw.slice();
    // Keep single and double outcomes in stable advancement order for seeded games.
    if (key.endsWith("1B") || key.endsWith("2B"))
      entries.sort((a, b) => progress(a) - progress(b));
    const byBase = [0, 0, 0];
    const successful = [0, 0, 0];
    let steals = 0,
      bunts = 0;
    for (const row of entries) {
      if (row.length === 1) continue;
      const from = stealFrom.get(row[5]);
      if (from !== undefined) {
        steals += row[0];
        byBase[from] += row[0];
        if (row[5].startsWith("sb")) successful[from] += row[0];
      }
      if (row[5] === "sh") bunts += row[0];
    }
    tables.set(key, {
      entries,
      steals,
      byBase,
      successful,
      bunts,
      total: entries.reduce((s, e) => s + e[0], 0),
    });
  }
  return {
    automaticRunner: true,
    situationalRunning: true,
    transition(event, bases, outs, batter, random, needed, tactics, situation) {
      const state = baseOutState(bases, outs);
      const table = tables.get(state + ":" + event);
      if (!table) return;
      // Decide how much probability belongs to attempts before splitting SB and CS.
      const steal = tactics?.stealRatio ?? 1;
      const bunt =
        (tactics?.buntRatio ?? 1) *
        (situation && table.bunts
          ? buntFactor(situation, batter.slot, outs)
          : 1);
      const attempts =
        situation && table.steals
          ? table.byBase.map((count, from) =>
              count ? steal * stealFactor(situation, bases, outs, from) : 1,
            )
          : undefined;
      const adjustment = attempts
        ? table.byBase.reduce(
            (sum, count, from) => sum + count * (attempts[from] - 1),
            0,
          )
        : table.steals * (steal - 1);
      const total = table.total + adjustment + table.bunts * (bunt - 1);
      let roll = random() * total;
      for (const row of table.entries) {
        let weight = row[0];
        if ((tactics || situation) && row.length !== 1) {
          if (row[5] === "sh") weight *= bunt;
          else {
            const from = stealFrom.get(row[5]);
            if (from !== undefined) {
              weight *= attempts?.[from] ?? steal;
              const runner = bases[from];
              if (individualSteals && runner && situation) {
                const odds =
                  situation.hitters[runner.slot].tendencies?.stealOdds ?? 1;
                const all = table.byBase[from];
                const safe = table.successful[from];
                // Keep the total weight for this base constant. A sparse table
                // with just one outcome cannot supply the opposite outcome.
                if (odds !== 1 && safe && safe < all) {
                  const scale = all / (safe * odds + (all - safe));
                  weight *= row[5].startsWith("sb") ? odds * scale : scale;
                }
              }
            }
          }
        }
        if ((roll -= weight) >= 0) continue;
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
