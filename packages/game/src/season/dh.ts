import {
  lineupSize,
  neutralPlatoon,
  neutralTendencies,
  type Staff,
  type Team,
  type Batter,
} from "@eras/engine";
import type { Era } from "@eras/data";

export function usesDH(year: number, homeAL: boolean, worldSeries = false) {
  if (year < 1973) return false;
  if (year === 2020 || year >= 2022) return true;
  if (worldSeries && year < 1986) return year >= 1976 && year % 2 === 0;
  return homeAL;
}

export function pitchersHit(
  team: Team,
  staff: Staff[],
  ratings: Era["pitcherBats"],
) {
  const positions = [...team.positions!];
  const lineup = [...team.lineup];
  const bench = [...(team.bench ?? [])];
  const order =
    team.battingOrder?.slice() ?? [...lineup, ...bench].map((_, i) => i);
  const bats: Batter[] = staff.map(({ id, name }) => ({
    name,
    ...neutralPlatoon,
    ...(ratings.players[id] ?? {
      factors: ratings.average,
      tendencies: neutralTendencies,
    }),
  }));
  // Keep the historical pitcher's slot when it is known. Otherwise preserve
  // the order of the eight fielders and make the DH available to pinch-hit.
  let slot = positions.indexOf("P");
  if (slot < 0) {
    const dh = positions.indexOf("DH");
    if (dh < 0) throw Error("Missing DH slot");
    bench.push(...lineup.splice(dh, 1));
    positions.splice(dh, 1);
    order.push(...order.splice(dh, 1));
    slot = lineupSize - 1;
    order.splice(slot, 0, -1);
    positions.push("P");
  }
  lineup[slot] = bats[0];
  const pitcherRows = [slot];
  for (const bat of bats.slice(1)) {
    pitcherRows.push(lineupSize + bench.length);
    bench.push(bat);
  }
  Object.assign(team, {
    positions,
    lineup,
    bench,
    pitcherRows,
    battingOrder: order,
  });
}
