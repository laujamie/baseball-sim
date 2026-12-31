import { translateCard } from "../roster/translation.ts";
import { averagePlayer, matchup } from "@eras/engine";
import type { Card, Era } from "@eras/data";
import { fieldingIndependentRuns } from "./reports.ts";

export function slashLine({ H, AB, BB, HBP, SF, TB }: Record<string, number>) {
  const AVG = H / AB;
  const OBP = (H + BB + HBP) / (AB + BB + HBP + SF);
  const SLG = TB / AB;
  return { AVG, OBP, SLG, OPS: OBP + SLG };
}

export type Split = "L" | "R" | undefined;
export function projection(c: Card, era: Era, side?: Split) {
  c = translateCard(c, era.d);
  const neutral = { ...averagePlayer, hand: side };
  const r =
    c.role === "bat"
      ? matchup(era.era, c, neutral)
      : matchup(era.era, side ? era.average[side] : neutral, c);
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
  side?: Split,
): Record<string, number> {
  if (side && c.splits) {
    const [n, K, BB, HBP, s, d, t, HR, AB, SF] = c.splits[side === "L" ? 0 : 1];
    if (historical && !n) return {};
    const H = s + d + t + HR,
      TB = s + 2 * d + 3 * t + 4 * HR;
    const line = historical
      ? { H, K, BB, HBP, TB, AB, SF, HR }
      : projection(c, era, side);
    const scale = historical ? n : 1;
    if (c.role === "bat")
      return {
        PA: n,
        ...slashLine(line),
        HR,
        "HR/600": (600 * line.HR) / scale,
      };
    return {
      BF: n,
      "K%": (100 * line.K) / scale,
      "BB%": (100 * line.BB) / scale,
      "HR%": (100 * line.HR) / scale,
      "H%": (100 * line.H) / scale,
      "K-BB%": (100 * (line.K - line.BB)) / scale,
    };
  }
  const [H, HR, K, BB, TB] = c.totals;
  const { ab: AB, sf: SF, hbp: HBP, outs, er, fipConstant } = c.scorebook;
  const line = historical
    ? { H, HR, K, BB, HBP, TB, AB, SF, outs, fipConstant }
    : projection(c, era);
  const incomplete = historical ? c.scorebook.incomplete : undefined;
  const known = (...fields: string[]) =>
    !fields.some((field) => incomplete?.includes(field));
  if (c.role === "bat") {
    const { AVG, OBP, SLG, OPS } = slashLine(line);
    const average = known("H", "AB");
    const onBase = average && known("BB", "HBP", "SF");
    const power = average && known("2B", "3B", "HR");
    return {
      PA: c.pa,
      ...(average && { AVG }),
      ...(onBase && { OBP }),
      ...(power && { SLG }),
      ...(onBase && power && { OPS }),
      ...(known("HR") && {
        HR,
        "HR/600": (600 * line.HR) / (historical ? c.pa : 1),
      }),
    };
  }
  const ip = line.outs / 3;
  return {
    IP: outs / 3,
    ...(historical && er !== null ? { ERA: (27 * er) / outs } : {}),
    ...(known("HR", "BB", "HBP", "K") && {
      FIP: fieldingIndependentRuns(line) / ip + line.fipConstant,
    }),
    ...(known("BB", "H") && { WHIP: (line.BB + line.H) / ip }),
    ...(known("K") && { "K/9": (9 * line.K) / ip }),
    ...(known("BB") && { "BB/9": (9 * line.BB) / ip }),
    ...(known("HR") && { "HR/9": (9 * line.HR) / ip }),
  };
}
