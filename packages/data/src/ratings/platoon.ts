import {
  neutralFactors,
  type Hand,
  type Platoon,
  type Player,
} from "@eras/engine";
import type { AnnualLine, SplitCounts } from "./inputs.ts";
type Pair = [SplitCounts, SplitCounts];
function empty(): Pair {
  return [Array(10).fill(0), Array(10).fill(0)] as Pair;
}
function add(sum: Pair, rows: Pair, weight = 1) {
  for (const i of [0, 1]) rows[i].forEach((n, j) => (sum[i][j] += n * weight));
}
function rate(line: SplitCounts, j: number) {
  return line[j] / line[0];
}
type Stint = Pick<AnnualLine, "team" | "id" | "role"> & { years: number[] };
export function platoonModel(history: AnnualLine[]) {
  const players = new Map<number, AnnualLine[]>(),
    groups = new Map<string, Pair>();
  function group(bat: boolean, hand: Hand) {
    const key = (bat ? "bat" : "arm") + hand;
    if (!groups.has(key)) groups.set(key, empty());
    return groups.get(key)!;
  }
  for (const line of history) {
    if (!line.splits) throw Error("Missing splits. Run pnpm data:retro.");
    if (line.year >= 2000 && line.pa !== line.splits[0][0] + line.splits[1][0])
      throw Error("Mismatched split counts for " + line.name);
    if (!players.has(line.id)) players.set(line.id, []);
    players.get(line.id)!.push(line);
    // Exclude occasional pitcher batting from the universal-DH prior.
    if (line.role !== "bat" || line.pa >= 100)
      add(group(line.role === "bat", line.hand), line.splits);
  }
  function estimate(bat: boolean, hand: Hand, counts: Pair, stint: Pair) {
    const prior = group(bat, hand === "B" && !bat ? "R" : hand);
    const [l, r] = counts;
    const share =
      (stint[0][0] + (100 * prior[0][0]) / (prior[0][0] + prior[1][0])) /
      (stint[0][0] + stint[1][0] + 100);
    // Effective opportunities are limited by the smaller of the two samples.
    const n = (l[0] * r[0]) / Math.max(1, l[0] + r[0]);
    function contrastFor(j: number, priorWeight: number) {
      const a = rate(prior[0], j);
      const b = rate(prior[1], j);
      const league = Math.log(a / b);
      const observed = Math.log(
        (l[j] + 100 * a) / (l[0] + 100) / ((r[j] + 100 * b) / (r[0] + 100)),
      );
      const strength = priorWeight * (bat && hand === "R" ? 2 : 1);
      // The hitter carries the league contrast. Pitchers contribute only deviations.
      return (bat ? league : 0) + ((observed - league) * n) / (n + strength);
    }
    const contrast: Platoon["contrast"] = [
      contrastFor(1, 500), // K
      contrastFor(2, 850), // BB
      contrastFor(3, 1800), // HBP
      contrastFor(4, 1200), // 1B
      contrastFor(5, 1600), // 2B
      contrastFor(6, 2400), // 3B
      contrastFor(7, 1200), // HR
    ];
    return { hand, contrast, share };
  }
  function profile(c: Stint) {
    const lines = players.get(c.id)!.filter((x) => x.role === c.role);
    const splits = empty(),
      counts = empty();
    const hands = new Map<Hand, number>();
    for (const x of lines) {
      const local = x.team === c.team && c.years.includes(x.year);
      if (local) {
        add(splits, x.splits);
        hands.set(x.hand, (hands.get(x.hand) ?? 0) + x.pa);
      }
      const distance = Math.min(...c.years.map((y) => Math.abs(x.year - y)));
      add(counts, x.splits, local ? 1 : 0.5 * 0.8 ** distance);
    }
    const hand = [...hands].sort((a, b) => b[1] - a[1])[0][0];
    return { ...estimate(c.role === "bat", hand, counts, splits), splits };
  }
  const average = (hand: "L" | "R"): Player => ({
    name: "Average",
    factors: neutralFactors,
    ...estimate(true, hand, empty(), empty()),
  });
  return { profile, average: { L: average("L"), R: average("R") } };
}
