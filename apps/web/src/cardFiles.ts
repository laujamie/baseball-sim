import type { Card } from "@eras/game";

type Fields<T> = T extends unknown ? keyof T : never;

// Ratings the simulation, projections and splits need. Everything else ships
// first, so new card fields stay in the core file unless they are listed here.
export const detailFields = [
  "splits",
  "pitchProfile",
  "contrast",
  "share",
  "factors",
  "tendencies",
  "holdRunners",
  "pitchesPerGame",
  "limit",
  "quality",
  "closer",
  "setup",
] as const satisfies Fields<Card>[];

const isDetail = (field: string) =>
  detailFields.some((detail) => detail === field);

// Both halves keep the pool's order, so rows match up by index.
export function splitCards(pool: Card[]) {
  const half = (detail: boolean) =>
    pool.map((card) =>
      Object.fromEntries(
        Object.entries(card).filter(([field]) => isDetail(field) === detail),
      ),
    );
  return { core: half(false), details: half(true) };
}

// Storing values by field avoids repeating every key and groups similar numbers,
// which compress better together.
type Column =
  | { values: unknown[] }
  | { items: Column[] }
  | { shapes: Shape[]; order?: number[] };
type Shape = { keys: string[]; columns: Column[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function sameLength(values: unknown[]): values is unknown[][] {
  const [first] = values;
  return (
    Array.isArray(first) &&
    first.length > 0 &&
    values.every((v) => Array.isArray(v) && v.length === first.length)
  );
}

export function toColumns(values: unknown[]): Column {
  if (sameLength(values))
    return {
      items: values[0].map((_, i) => toColumns(values.map((v) => v[i]))),
    };
  if (!values.length || !values.every(isRecord)) return { values };
  const groups = new Map<
    string,
    { index: number; keys: string[]; rows: Record<string, unknown>[] }
  >();
  const order = values.map((row) => {
    const keys = Object.keys(row);
    const id = JSON.stringify(keys);
    let group = groups.get(id);
    if (!group) {
      group = { index: groups.size, keys, rows: [] };
      groups.set(id, group);
    }
    group.rows.push(row);
    return group.index;
  });
  const shapes = [...groups.values()].map(({ keys, rows }) => ({
    keys,
    columns: keys.map((key) => toColumns(rows.map((row) => row[key]))),
  }));
  return shapes.length > 1 ? { shapes, order } : { shapes };
}

export function fromColumns(column: Column, length: number): unknown[] {
  if ("values" in column) return column.values;
  if ("items" in column) {
    const items = column.items.map((item) => fromColumns(item, length));
    return Array.from({ length }, (_, row) => items.map((item) => item[row]));
  }
  const { shapes, order } = column;
  const counts = shapes.map(() => (order ? 0 : length));
  for (const shape of order ?? []) counts[shape]++;
  const groups = shapes.map(({ keys, columns }, shape) => {
    const fields = columns.map((c) => fromColumns(c, counts[shape]));
    return Array.from({ length: counts[shape] }, (_, row) => {
      const record: Record<string, unknown> = {};
      for (let i = 0; i < keys.length; i++) record[keys[i]] = fields[i][row];
      return record;
    });
  });
  if (!order) return groups[0];
  const next = shapes.map(() => 0);
  return order.map((shape) => groups[shape][next[shape]++]);
}

export type CardFile = { length: number; rows: Column };
export const packRows = (rows: unknown[]): CardFile => ({
  length: rows.length,
  rows: toColumns(rows),
});
export const unpackRows = ({ length, rows }: CardFile) =>
  fromColumns(rows, length);
