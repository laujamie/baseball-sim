import type { Rates } from "../model.ts";

// One point for reaching base, plus one for each total base on a hit.
export function offense(r: Rates, total = 1) {
  return (
    r.BB / total +
    r.HBP / total +
    2 * (r["1B"] / total) +
    3 * (r["2B"] / total) +
    4 * (r["3B"] / total) +
    5 * (r.HR / total)
  );
}
