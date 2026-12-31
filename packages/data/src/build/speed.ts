import type { SpeedTables } from "../ratings/speed.ts";
import { readSource } from "./source.ts";
import type { DecadeFile } from "./source-files.ts";

let tables: SpeedTables | undefined;

function readTables() {
  try {
    return readSource("speed");
  } catch (cause) {
    throw Error(
      "Missing speed ratings. Run pnpm data:fetch --force or pnpm data:speed.",
      { cause },
    );
  }
}

/** Decade files hold steals and bunts. Add how well each hitter runs. */
export function restoreSpeed(input: DecadeFile, decade: number) {
  if (process.env.ERAS_DATA === "fake") return;
  tables ??= readTables();
  for (const row of [...input.cards, ...input.history]) {
    if (row.role !== "bat") continue;
    const speed = tables[decade][row.id];
    if (!speed)
      throw Error(`Missing speed for ${row.name}. Run pnpm data:speed.`);
    row.tendencies.speed = speed;
  }
}
