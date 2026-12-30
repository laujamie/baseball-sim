/** Look up a key, storing a new value the first time it appears. */
export function getOrAdd<Key, Value>(
  map: Map<Key, Value>,
  key: Key,
  create: () => Value,
) {
  let value = map.get(key);
  if (value === undefined) {
    value = create();
    map.set(key, value);
  }
  return value;
}

/** Add to a running count. */
export function increment<Key>(map: Map<Key, number>, key: Key, amount = 1) {
  map.set(key, (map.get(key) ?? 0) + amount);
}

/** Add every field of one record to another, in place. */
export function addTo<Totals extends Record<string, number>>(
  totals: Totals,
  line: Totals,
) {
  for (const field in line)
    totals[field] = (totals[field] + line[field]) as Totals[typeof field];
  return totals;
}
