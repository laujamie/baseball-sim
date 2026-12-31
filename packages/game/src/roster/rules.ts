import {
  lineupSize,
  rotationSize,
  bullpenSize,
  bullpenStart,
  benchSize,
  benchStart,
  rosterSize,
  battingPositions,
} from "@eras/engine";
import type { Card, Club } from "@eras/data";
export type { Card, Club, Era, Fixture } from "@eras/data";
export const slots: string[] = [
  ...battingPositions,
  ...Array(rotationSize).fill("SP"),
  ...Array(bullpenSize).fill("RP"),
  ...Array(benchSize).fill("BN"),
];

export function slotLabel(index: number, position: string) {
  if (index === bullpenStart) return "CL";
  if (index === bullpenStart + 1) return "SU";
  return position;
}

export function validPositions(rows: { pos: string }[]) {
  if (rows.length !== slots.length) return false;
  const lineupPositions = rows
    .slice(0, lineupSize)
    .map((row) => row.pos)
    .sort();
  const expected = [...battingPositions].sort();
  return (
    lineupPositions.every((pos, i) => pos === expected[i]) &&
    rows.slice(lineupSize).every((row, i) => row.pos === slots[lineupSize + i])
  );
}

export function fits(c: Card, pos: string) {
  return c.role === "bat"
    ? pos === "BN" || pos === "DH" || c.positions.includes(pos)
    : c.role.toUpperCase() === pos;
}

export type Pick = { pos: string; c: Card };

function pitcher({ c }: Pick) {
  if (c.role === "bat") throw Error("Expected a pitcher");
  return c;
}

// Cover catcher first, then prefer reserves who cover more unfilled positions.
export function reserve(
  pool: Card[],
  rows: { pos: string; c: Card | null }[],
  team: string,
) {
  const covered = new Set(
    rows
      .slice(benchStart)
      .flatMap(({ c }) => (c?.role === "bat" ? c.positions : [])),
  );
  const used = new Set(
    rows.flatMap(({ c }) => (c?.role === "bat" ? [c.id] : [])),
  );
  let best: Card | undefined,
    score = -Infinity;
  for (const c of pool) {
    if (c.role !== "bat" || used.has(c.id)) continue;
    const fresh = c.positions.filter((p) => !covered.has(p));
    const value =
      Number(c.team === team) * 20 +
      Number(fresh.includes("C")) * 10 +
      fresh.length;
    if (value > score || (value === score && c.pa > (best?.pa ?? 0))) {
      best = c;
      score = value;
    }
  }
  return best;
}

export function fill(pool: Card[], team: string) {
  const choices = [...pool].sort(
    (a, b) => Number(b.team === team) - Number(a.team === team) || b.pa - a.pa,
  );
  const picked: Pick[] = [];
  for (const pos of slots) {
    const c =
      pos === "BN"
        ? reserve(choices, picked, team)
        : choices.find(
            (c) =>
              fits(c, pos) &&
              !picked.some(
                (p) =>
                  p.c.id === c.id &&
                  (p.c.role === "bat") === (c.role === "bat"),
              ),
          );
    if (!c) throw Error("Missing " + pos);
    picked.push({ pos, c });
  }
  const pen = picked
    .slice(bullpenStart, benchStart)
    .sort((a, b) => pitcher(b).closer - pitcher(a).closer);
  return [
    ...picked.slice(0, lineupSize).sort((a, b) => b.c.pa - a.c.pa),
    ...picked.slice(lineupSize, bullpenStart),
    ...pen,
    ...picked.slice(benchStart),
  ];
}

// Validation only needs positions and roles, so it works before ratings load.
export function checkRoster(picks: Pick[]) {
  const lineup = picks.slice(0, lineupSize).map((p) => p.c);
  const rotation = picks.slice(lineupSize, bullpenStart).map(pitcher);
  const pen = picks.slice(bullpenStart, benchStart).map(pitcher);
  const bench = picks.slice(benchStart, rosterSize).map((p) => p.c);
  if (
    !validPositions(picks) ||
    picks.some((p) => !fits(p.c, p.pos)) ||
    !lineup.every((p) => p.role === "bat") ||
    !bench.every((p) => p.role === "bat") ||
    rotation.some((p) => p.role !== "sp") ||
    pen.some((p) => p.role !== "rp") ||
    new Set([...lineup, ...bench].map((c) => c.id)).size !==
      lineupSize + benchSize ||
    new Set([...rotation, ...pen].map((c) => c.id)).size !==
      rotationSize + bullpenSize
  )
    throw Error("Check positions and duplicate players");
  return { lineup, rotation, pen, bench };
}

export function roster(picks: Pick[]): Club {
  const { lineup, rotation, pen, bench } = checkRoster(picks);
  // Copying a card would silently drop ratings that have not loaded.
  if (picks.some(({ c }) => !c.factors)) throw Error("Missing player ratings");
  const bullpen = pen.map((c, i) => ({
    ...c,
    closer: i === 0 ? 1 : 0,
    setup: i === 1 ? 1 : 0,
  }));
  return {
    lineup,
    positions: picks.slice(0, lineupSize).map((p) => p.pos),
    bench,
    rotation,
    bullpen,
  };
}
