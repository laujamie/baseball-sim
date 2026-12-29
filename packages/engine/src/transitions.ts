import {
  type Situation,
  stealFactor,
  buntFactor,
  stealSuccessOdds,
} from "./manager/tactics.ts";
import type { Bases, Team } from "./model.ts";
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
  let bases = 0;
  for (let i = 0; i < destinations.length; i++) {
    if (destinations[i] >= 0) bases += i + 1;
  }
  return scorers.length * runValue + bases - outs * outCost;
}
export type TransitionData = Record<string, Entry[]>;
export type RunningProfile = {
  pitchCounts?: Rules["pitchCounts"];
  tables: TransitionData;
  situations: NonNullable<Rules["situations"]>;
};
export function eraRules(profile: RunningProfile): Rules {
  return {
    ...runnerRules(profile.tables),
    situations: profile.situations,
    pitchCounts: profile.pitchCounts,
  };
}
type Table = {
  total: number;
  entries: Entry[];
  steals: number;
  byBase: number[];
  successful: number[];
  bunts: number;
};

// Adjust attempt frequencies first. Both safe and caught outcomes for a
// given base get the same multiplier, so their proportions stay intact.
function attemptWeights(
  table: Table,
  bases: Bases,
  outs: number,
  batterSlot: number,
  tactics?: Team["tactics"],
  situation?: Situation,
) {
  let bunt = tactics?.buntRatio ?? 1;
  if (situation && table.bunts) bunt *= buntFactor(situation, batterSlot, outs);

  const steal = tactics?.stealRatio ?? 1;
  let stealByBase: number[] | undefined;
  let extraSteals = table.steals * (steal - 1);
  if (situation && table.steals) {
    stealByBase = [1, 1, 1];
    extraSteals = 0;
    for (const [from, count] of table.byBase.entries()) {
      if (!count) continue;
      const factor = steal * stealFactor(situation, bases, outs, from);
      stealByBase[from] = factor;
      extraSteals += count * (factor - 1);
    }
  }
  const extraBunts = table.bunts * (bunt - 1);
  const total = table.total + extraSteals + extraBunts;
  return { total, bunt, steal, stealByBase };
}

// Redistribute attempts between safe and caught without changing their total.
// A table with only one outcome cannot supply the opposite outcome.
function outcomeFactor(table: Table, from: number, tag: string, odds: number) {
  const attempts = table.byBase[from];
  const safe = table.successful[from];
  const caught = attempts - safe;
  if (odds === 1 || !safe || !caught) return 1;
  const scale = attempts / (safe * odds + caught);
  if (tag.startsWith("sb")) return odds * scale;
  return scale;
}

function entryWeight(
  row: Entry,
  table: Table,
  weights: ReturnType<typeof attemptWeights>,
  bases: Bases,
  situation?: Situation,
) {
  const [count, , , , , tag] = row;
  if (tag === undefined) return count;
  if (tag === "sh") return count * weights.bunt;
  const from = stealFrom.get(tag);
  if (from === undefined) return count;

  const attempts = count * (weights.stealByBase?.[from] ?? weights.steal);
  const runner = bases[from];
  if (!runner || !situation) return attempts;
  const odds = stealSuccessOdds(situation, runner.slot);
  return attempts * outcomeFactor(table, from, tag, odds);
}

export function runnerRules(data: TransitionData): Rules {
  const tables = new Map<string, Table>();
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
      const [count, , , , , tag] = row;
      const from = stealFrom.get(tag);
      if (from !== undefined) {
        steals += count;
        byBase[from] += count;
        if (tag.startsWith("sb")) successful[from] += count;
      }
      if (tag === "sh") bunts += count;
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
    transition(event, bases, outs, batter, random, needed, tactics, situation) {
      const state = baseOutState(bases, outs);
      const table = tables.get(state + ":" + event);
      if (!table) return;
      const weights = attemptWeights(
        table,
        bases,
        outs,
        batter.slot,
        tactics,
        situation,
      );
      let roll = random() * weights.total;
      for (const row of table.entries) {
        roll -= entryWeight(row, table, weights, bases, situation);
        if (roll >= 0) continue;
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
