import { events, type Rates } from "@eras/engine";
export const opportunities = 25;
export function baseFactors(
  card: { name: string; ratios: Partial<Rates> },
  era: Rates,
) {
  const f = { ...card.ratios } as Rates;
  let left = 1,
    other = 0;
  for (const e of events) {
    if (f[e] === undefined) other += era[e];
    else left -= era[e] * f[e];
  }
  if (left <= 0 || other <= 0) throw Error("Invalid card " + card.name);
  for (const e of events) f[e] ??= left / other;
  return f;
}
