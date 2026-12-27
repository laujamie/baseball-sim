import {
  lineupSize,
  rotationSize,
  bullpenSize,
  bullpenStart,
  rosterSize,
  battingPositions,
} from "@eras/engine";
import type { Card, Club } from "@eras/data";
export type { Card, Club, Era, Fixture } from "@eras/data";
export const slots: string[] = [
  ...battingPositions,
  ...Array(rotationSize).fill("SP"),
  ...Array(bullpenSize).fill("RP"),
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
    ? pos === "DH" || c.positions.includes(pos)
    : c.role.toUpperCase() === pos;
}

export type Pick = { pos: string; c: Card };

export function fill(pool: Card[], team: string) {
  const choices = [...pool].sort(
    (a, b) => Number(b.team === team) - Number(a.team === team) || b.pa - a.pa,
  );
  const picked: Pick[] = [];
  for (const pos of slots) {
    const c = choices.find(
      (c) =>
        fits(c, pos) &&
        !picked.some(
          (p) => p.c.id === c.id && (p.c.role === "bat") === (c.role === "bat"),
        ),
    );
    if (!c) throw Error("Missing " + pos);
    picked.push({ pos, c });
  }
  const pen = picked
    .splice(bullpenStart)
    .sort((a, b) => b.c.closer - a.c.closer);
  return [
    ...picked.slice(0, lineupSize).sort((a, b) => b.c.pa - a.c.pa),
    ...picked.slice(lineupSize),
    ...pen,
  ];
}

export function roster(picks: Pick[]): Club {
  const group = (start: number, end: number) =>
    picks.slice(start, end).map((p) => p.c);
  const lineup = group(0, lineupSize),
    rotation = group(lineupSize, bullpenStart),
    pen = group(bullpenStart, rosterSize);
  if (
    !validPositions(picks) ||
    picks.some((p) => !fits(p.c, p.pos)) ||
    lineup.some((p) => p.role !== "bat") ||
    rotation.some((p) => p.role !== "sp") ||
    pen.some((p) => p.role !== "rp") ||
    new Set(lineup.map((c) => c.id)).size !== lineupSize ||
    new Set([...rotation, ...pen].map((c) => c.id)).size !==
      rotationSize + bullpenSize
  )
    throw Error("Check positions and duplicate players");
  const bullpen = pen.map((c, i) => ({
    ...c,
    closer: i === 0 ? 1 : 0,
    setup: i === 1 ? 1 : 0,
  }));
  return { lineup, rotation, bullpen };
}
