import { lineupSize, benchSize, type simulate } from "@eras/engine";

export function playerTotals() {
  const pitching = new Map<number, Record<string, number>>();
  const batting = Array.from(
    { length: lineupSize + benchSize },
    () => ({}) as Record<string, number>,
  );

  function accumulate(totals: Record<string, number>, line: object) {
    for (const [k, v] of Object.entries(line))
      if (typeof v === "number") totals[k] = (totals[k] ?? 0) + v;
  }

  function add(
    line: ReturnType<typeof simulate>["boxes"][number],
    pitcherIds: number[],
  ) {
    line.hitters.forEach((h, j) =>
      accumulate(batting[line.battingOrder?.[j] ?? j], h),
    );
    line.pitchers.forEach((p, j) => {
      const id = pitcherIds[j];
      if (!pitching.has(id)) pitching.set(id, {});
      accumulate(pitching.get(id)!, p);
    });
  }

  return { batting, pitching, add };
}
