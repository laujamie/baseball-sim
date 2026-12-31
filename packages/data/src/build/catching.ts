import { readSource } from "./source.ts";
import type { CatchingFile, DecadeFile } from "./source-files.ts";

let tables: CatchingFile | undefined;

function readTables() {
  try {
    return readSource("catching");
  } catch (cause) {
    throw Error(
      "Missing catcher ratings. Run pnpm data:fetch --force or pnpm data:catching.",
      { cause },
    );
  }
}

// Decade files rate throwing only, and only where fielding records name the
// catcher. These ratings cover every decade.
export function restoreCatching(input: DecadeFile, decade: number) {
  if (process.env.ERAS_DATA === "fake") return;
  tables ??= readTables();
  const { untested, players } = tables[decade];
  const eligible = new Set<number>();
  for (const [key, positions] of Object.entries(input.positions))
    if (positions.includes("C")) eligible.add(Number(key.split("/")[2]));
  for (const row of [...input.cards, ...input.history]) {
    if (row.role !== "bat") continue;
    const rating = players[row.id] ?? (eligible.has(row.id) && untested);
    if (rating) row.tendencies.catcher = rating;
  }
}
