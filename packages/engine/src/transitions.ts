import {
  type Situation,
  stealFactor,
  buntFactor,
  stealSuccessOdds,
} from "./manager/tactics.ts";
import type { Bases, Event, Runner, Team } from "./model.ts";
import { baseOutState, type Rules, type Transition } from "./simulate.ts";
import { type Advances, extraBases, speedFactor } from "./speed.ts";
type Entry = [count: number] | RunnerPlay;
type RunnerPlay = [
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
const passes = new Set(["wp", "pb"]);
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
  runnerPeriods?: { before2023: TransitionData; since2023: TransitionData };
  situations: NonNullable<Rules["situations"]>;
};
export function eraRules(profile: RunningProfile, decade: number): Rules {
  // Use the modern running rules throughout the 2020s. Contact outcomes
  // still come from the full decade.
  const period = decade >= 2020 ? profile.runnerPeriods?.since2023 : undefined;
  return {
    ...runnerRules(period ? { ...profile.tables, ...period } : profile.tables),
    minimumBatters: decade < 2020 ? 1 : 3,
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
  passes: number;
  /** Plays grouped by who took an extra base, and each entry's group. */
  advances: { effects: Advances; count: number }[];
  groups: number[];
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
    for (let from = 0; from < table.byBase.length; from++) {
      const count = table.byBase[from];
      if (!count) continue;
      const factor = steal * stealFactor(situation, bases, outs, from);
      stealByBase[from] = factor;
      extraSteals += count * (factor - 1);
    }
  }
  const extraBunts = table.bunts * (bunt - 1);
  const pass = situation?.catcherPasses ?? 1;
  const extraPasses = table.passes * (pass - 1);
  const total = table.total + extraSteals + extraBunts + extraPasses;
  return { total, bunt, steal, stealByBase, pass };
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
  if (passes.has(tag)) return count * weights.pass;
  const from = stealFrom.get(tag);
  if (from === undefined) return count;

  const attempts = count * (weights.stealByBase?.[from] ?? weights.steal);
  const runner = bases[from];
  if (!runner || !situation) return attempts;
  const odds = stealSuccessOdds(situation, runner.slot);
  return attempts * outcomeFactor(table, from, tag, odds);
}

/** Group plays by who took an extra base, so each game play weighs a few groups. */
function groupAdvances(
  event: Event | "run",
  state: number,
  entries: Entry[],
): Pick<Table, "advances" | "groups"> {
  const advances: Table["advances"] = [];
  const groups = entries.map((row) => {
    if (row.length === 1) return -1;
    const [count, , destinations, scorers, , tag] = row;
    const effects = extraBases(event, state, { destinations, scorers, tag });
    if (!effects.some(Boolean)) return -1;
    let group = advances.findIndex((a) =>
      a.effects.every((effect, i) => effect === effects[i]),
    );
    if (group < 0) group = advances.push({ effects, count: 0 }) - 1;
    advances[group].count += count;
    return group;
  });
  return { advances, groups };
}

export function runnerRules(data: TransitionData): Rules {
  const tables = new Map<string, Table[]>();
  for (const [key, raw] of Object.entries(data)) {
    const entries = raw.slice();
    // Keep single and double outcomes in stable advancement order for seeded games.
    if (key.endsWith("1B") || key.endsWith("2B"))
      entries.sort((a, b) => progress(a) - progress(b));
    const byBase = [0, 0, 0];
    const successful = [0, 0, 0];
    let steals = 0,
      bunts = 0,
      passed = 0;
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
      if (passes.has(tag)) passed += count;
    }
    // Parse the state once instead of building a string key for every play.
    const [state, event] = key.split(":");
    const byState = tables.get(event) ?? [];
    tables.set(event, byState);
    byState[Number(state)] = {
      entries,
      steals,
      byBase,
      successful,
      bunts,
      passes: passed,
      ...groupAdvances(event as Event | "run", Number(state), entries),
      total: entries.reduce((s, e) => s + e[0], 0),
    };
  }
  return {
    automaticRunner: true,
    transition(
      event,
      bases,
      outs,
      batter,
      random,
      needed,
      tactics,
      situation,
      speeds,
    ) {
      const state = baseOutState(bases, outs);
      const table = tables.get(event)?.[state];
      if (!table) return;
      const weights =
        table.steals || table.bunts || table.passes
          ? attemptWeights(table, bases, outs, batter.slot, tactics, situation)
          : undefined;
      let total = weights?.total ?? table.total;
      let factors: number[] | undefined;
      if (speeds && table.advances.length) {
        factors = [];
        for (const { effects, count } of table.advances) {
          const factor = speedFactor(effects, bases, batter, speeds);
          factors.push(factor);
          total += count * (factor - 1);
        }
      }
      let roll = random() * total;
      for (let i = 0; i < table.entries.length; i++) {
        const row = table.entries[i];
        const weight = weights
          ? entryWeight(row, table, weights, bases, situation)
          : row[0];
        const group = table.groups[i];
        roll -= factors && group >= 0 ? weight * factors[group] : weight;
        if (roll >= 0) continue;
        if (row.length === 1) return;
        return applyTransition(row, bases, batter, outs, needed);
      }
    },
  };
}

function applyTransition(
  row: RunnerPlay,
  bases: Bases,
  batter: Runner,
  outs: number,
  needed: number,
): Transition {
  const [, added, [first, second, third], scorers, rbi, tag] = row;
  // Table indices use 0 for the batter, 1–3 for runners and -1 for empty.
  function player(index: number) {
    if (index === 0) return batter;
    return index < 0 ? null : bases[index - 1];
  }
  const scored = [];
  for (let i = 0; i < scorers.length && i < needed; i++)
    scored.push(player(scorers[i])!);
  return {
    bases: [player(first), player(second), player(third)],
    outs: outs + added,
    scored,
    dp: tag === "gdp",
    sf: tag === "sf",
    tag,
    rbi: Math.min(scored.length, rbi),
  };
}
