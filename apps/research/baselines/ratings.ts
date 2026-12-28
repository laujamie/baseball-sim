import { annualRates, playerFactors, type SeasonLine } from "@eras/data/node";
import type { Rates } from "@eras/engine";
import { baseFactors, opportunities } from "./factors.ts";

const nearbyYears = 3;
export function nearby(line: SeasonLine, past: SeasonLine[], era: Rates) {
  return playerFactors([line], past, annualRates, era, {
    strength: 1,
    weight: (distance) => (distance <= nearbyYears ? 1 : 0),
  });
}
function adjustBallsInPlay(
  era: Rates,
  base: Rates,
  { hitRatio, extraRatio }: { hitRatio: number; extraRatio: number },
): Rates {
  const hits =
    era["1B"] * base["1B"] + era["2B"] * base["2B"] + era["3B"] * base["3B"];
  const extra = era["2B"] * base["2B"] + era["3B"] * base["3B"];
  const outs = era.GO * base.GO + era.FO * base.FO + era.LO * base.LO;
  if (!outs || !hits || !era["1B"]) return base;
  const target = Math.min(hits + outs, hits * hitRatio);
  const scale = extra ? Math.min(extraRatio, target / extra) : 1;
  const f = { ...base };
  f["1B"] = Math.max(0, target - extra * scale) / era["1B"];
  f["2B"] *= scale;
  f["3B"] *= scale;
  for (const e of ["GO", "FO", "LO"] as const)
    f[e] *= (hits + outs - target) / outs;
  return f;
}
export function original(line: SeasonLine, era: Rates) {
  const { year, pa, id, role, HR, BB, HBP, K, doubles, triples } = line;
  const hits = line.hits - HR;
  const counts: Partial<Rates> = { HR, BB, HBP, K };
  if (role === "bat")
    Object.assign(counts, {
      "1B": hits - doubles - triples,
      "2B": doubles,
      "3B": triples,
    });
  // Reproduce the original importer's league prior and seven-decimal rounding.
  const weight = role === "bat" ? 100 : 80;
  const ratios: Partial<Rates> = {};
  for (const e of Object.keys(counts) as (keyof Rates)[]) {
    ratios[e] = Number(
      (
        (counts[e]! / annualRates[year].era[e] + weight) /
        (pa + weight)
      ).toFixed(7),
    );
  }
  for (const e of Object.keys(ratios) as (keyof Rates)[]) {
    ratios[e] = 1 + ((ratios[e]! - 1) * (pa + weight)) / (pa + opportunities);
  }
  const base = baseFactors({ name: String(id), ratios }, era);
  if (role === "bat") return base;
  const bip = 1 - era.K - era.BB - era.HBP - era.HR;
  const lgHit = (era["1B"] + era["2B"] + era["3B"]) / bip;
  const lgExtra = (era["2B"] + 2 * era["3B"]) / bip;
  const n = pa - HR - K - BB - HBP;
  const prior = 40;
  return adjustBallsInPlay(era, base, {
    hitRatio: (hits / lgHit + prior) / (n + prior),
    extraRatio: ((doubles + 2 * triples) / lgExtra + prior) / (n + prior),
  });
}
