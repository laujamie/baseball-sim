import { benchStart, lineupSize, type Batter } from "@eras/engine";
import type { Slot } from "../roster/selection.ts";

type Lineup = {
  lineup: Batter[];
  positions: string[];
  bench: Batter[];
  /** Each hitter's row in the season totals. */
  battingOrder?: number[];
};

// Workload in starts. Every day without one works off the last two and a half,
// so three starts in four days is about the most a catcher can keep up.
const recoveryPerDay = 2.5;
const restAt = 8;
const tiredAt = 12;
/** Roughly where a catcher finishes after starting all 162 games. */
const exhaustedAt = 100;

// Effects at full exhaustion. The hitting cost is a balance setting, about 1.5
// times the drop in pnpm audit:catchers. Nobody in the records started every
// game, and managers rested the catchers who were wearing down. The throwing
// cost matches the audit.
const exhausted = {
  K: 1.24,
  BB: 0.87,
  HBP: 1,
  "1B": 0.87,
  "2B": 0.8,
  "3B": 0.8,
  HR: 0.64,
  GO: 1,
  FO: 1,
  LO: 1,
};
const exhaustedCatching = { passes: 1.1, caughtOdds: 0.62 };

/** Work off a catcher's starts over the days since the last one. */
export function recoverWorkload(workload: number, days: number) {
  return Math.max(0, workload - recoveryPerDay * Math.max(0, days - 1));
}

/** From zero for a rested catcher to one at exhaustion. */
export function catcherFatigue(workload: number, capped = true) {
  const fatigue = Math.max(0, (workload - tiredAt) / (exhaustedAt - tiredAt));
  return capped ? Math.min(1, fatigue) : fatigue;
}

export function tiredCatcher(catcher: Batter, fatigue: number): Batter {
  if (!fatigue) return catcher;
  const scale = (full: number) => 1 + fatigue * (full - 1);
  const factors = { ...catcher.factors };
  for (const event of Object.keys(exhausted) as (keyof typeof exhausted)[])
    factors[event] *= scale(exhausted[event]);
  const defense = catcher.tendencies.catcher;
  if (!defense) return { ...catcher, factors };
  const { receiving } = defense;
  return {
    ...catcher,
    factors,
    tendencies: {
      ...catcher.tendencies,
      catcher: {
        ...defense,
        caughtOdds: defense.caughtOdds * scale(exhaustedCatching.caughtOdds),
        ...(receiving && {
          receiving: {
            ...receiving,
            passes: receiving.passes * scale(exhaustedCatching.passes),
          },
        }),
      },
    },
  };
}

const catchingStarts = (hitter: Batter) =>
  hitter.tendencies.catcher?.receiving?.starts ?? 0;

/**
 * Give the catcher a day off. Prefer a reserve catcher, then one already in
 * the lineup who can trade places, then one whose spot a reserve can cover.
 * Returns the hitters in their new slots, or nothing without a backup.
 */
function restCatcher(
  hitters: (Pick<Batter, "positions"> | null)[],
  positions: string[],
  experience: (row: number) => number = () => 0,
) {
  const slot = positions.indexOf("C");
  const plays = (row: number, position: string) =>
    !!hitters[row] &&
    (position === "DH" || !!hitters[row].positions?.includes(position));
  const backups = hitters
    .map((_, row) => row)
    .filter((row) => row !== slot && plays(row, "C"))
    .sort((a, b) => experience(b) - experience(a));
  const rows = hitters.map((_, row) => row);
  const swap = (a: number, b: number) => {
    [rows[a], rows[b]] = [rows[b], rows[a]];
  };

  const reserve = backups.find((row) => row >= lineupSize);
  if (reserve !== undefined) {
    swap(slot, reserve);
    return rows;
  }
  const trade = backups.find((row) => plays(slot, positions[row]));
  if (trade !== undefined) {
    swap(slot, trade);
    return rows;
  }
  for (const backup of backups) {
    const cover = rows.find(
      (row) => row >= lineupSize && plays(row, positions[backup]),
    );
    if (cover === undefined) continue;
    swap(slot, backup);
    swap(backup, cover);
    return rows;
  }
}

/** Whether a roster's catcher would have to start every game. */
export function lacksBackupCatcher(rows: Slot[]) {
  const lineup = rows.slice(0, lineupSize);
  if (!lineup.some(({ pos, c }) => pos === "C" && c)) return false;
  const hitters = [...lineup, ...rows.slice(benchStart)].map(({ c }) =>
    c?.role === "bat" ? c : null,
  );
  return !restCatcher(
    hitters,
    lineup.map(({ pos }) => pos),
  );
}

/** Track one club's catchers through the regular season. */
export function catcherSchedule() {
  const history = new Map<Batter, { day: number; workload: number }>();

  function workload(catcher: Batter, day: number) {
    const last = history.get(catcher);
    if (!last) return 0;
    return recoverWorkload(last.workload, day - last.day);
  }

  /** Choose today's catcher and apply any fatigue. */
  return function prepare(club: Lineup, day: number): Lineup {
    const slot = club.positions.indexOf("C");
    if (slot < 0) return club;
    const starter = club.lineup[slot];
    const caughtToday = history.get(starter)?.day === day;
    let { lineup, bench, battingOrder } = club;
    if (caughtToday || workload(starter, day) >= restAt) {
      const hitters = [...lineup, ...bench];
      const rows = restCatcher(hitters, club.positions, (row) =>
        catchingStarts(hitters[row]),
      );
      if (rows) {
        const order = battingOrder ?? hitters.map((_, row) => row);
        lineup = rows.slice(0, lineupSize).map((row) => hitters[row]);
        bench = rows.slice(lineupSize).map((row) => hitters[row]);
        battingOrder = rows.map((row) => order[row]);
      }
    }
    const catcher = lineup[slot];
    const carried = workload(catcher, day);
    history.set(catcher, { day, workload: carried + 1 });
    const fatigue = catcherFatigue(carried);
    if (fatigue) lineup = lineup.with(slot, tiredCatcher(catcher, fatigue));
    return { ...club, lineup, bench, battingOrder };
  };
}
