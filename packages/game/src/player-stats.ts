import { matchup } from "@eras/engine";
import type { Card, Era } from "./roster.ts";
import { fieldingIndependentRuns } from "./reports.ts";

export function slashLine({ H, AB, BB, HBP, SF, TB }: Record<string, number>) {
  const AVG = H / AB;
  const OBP = (H + BB + HBP) / (AB + BB + HBP + SF);
  const SLG = TB / AB;
  return { AVG, OBP, SLG, OPS: OBP + SLG };
}

export function projection(c: Card, era: Era) {
  const r = matchup(era.era, c, { name: "Average", factors: {} });
  const { HR, K, BB, HBP } = r;
  const H = r["1B"] + r["2B"] + r["3B"] + HR;
  const TB = H + r["2B"] + 2 * r["3B"] + 3 * HR;
  const { abShare, sfShare, outScale, fipConstant } = era.scorebook;
  return {
    H,
    HR,
    K,
    BB,
    HBP,
    TB,
    AB: (1 - BB - HBP) * abShare,
    SF: sfShare,
    outs: (1 - H - BB - HBP) * outScale,
    fipConstant,
  };
}

export function cardStats(
  c: Card,
  era: Era,
  historical = false,
): Record<string, number> {
  const [H, HR, K, BB, TB] = c.totals;
  const { ab: AB, sf: SF, hbp: HBP, outs, er, fipConstant } = c.scorebook;
  const line = historical
    ? { H, HR, K, BB, HBP, TB, AB, SF, outs, fipConstant }
    : projection(c, era);
  if (c.role === "bat")
    return {
      PA: c.pa,
      ...slashLine(line),
      HR,
      "HR/600": (600 * line.HR) / (historical ? c.pa : 1),
    };
  const ip = line.outs / 3;
  return {
    IP: outs / 3,
    ...(historical ? { ERA: (27 * er) / outs } : {}),
    FIP: fieldingIndependentRuns(line) / ip + line.fipConstant,
    WHIP: (line.BB + line.H) / ip,
    "K/9": (9 * line.K) / ip,
    "BB/9": (9 * line.BB) / ip,
    "HR/9": (9 * line.HR) / ip,
  };
}
