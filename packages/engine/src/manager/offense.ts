import type { Rates } from "../model.ts";

// One point for reaching base, plus one for each total base on a hit.
export function offense(r: Rates) {
  return r.BB + r.HBP + 2 * r["1B"] + 3 * r["2B"] + 4 * r["3B"] + 5 * r.HR;
}
