import { lineupSize, benchSize, type simulate } from "@eras/engine";

export function playerTotals() {
  const pitcherBatting = new Map<number, Record<string, number>>();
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
    line.hitters.forEach((h, j) => {
      const arm = line.pitcherRows?.indexOf(j) ?? -1;
      if (arm < 0) return accumulate(batting[line.battingOrder?.[j] ?? j], h);
      if (!h.PA && !h.R) return;
      const id = pitcherIds[arm];
      if (!pitcherBatting.has(id)) pitcherBatting.set(id, {});
      accumulate(pitcherBatting.get(id)!, h);
    });
    line.pitchers.forEach((p, j) => {
      const id = pitcherIds[j];
      if (!pitching.has(id)) pitching.set(id, {});
      accumulate(pitching.get(id)!, p);
    });
  }

  return { batting, pitcherBatting, pitching, add };
}
