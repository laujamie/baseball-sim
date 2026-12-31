import { gzipSync } from "node:zlib";
import type { Data } from "@eras/game";
import { packRows, splitCards } from "./src/cardFiles.ts";

// gameData() validates the complete dataset before we split it into cacheable files.
export function packGameData(data: Data, emit: (bytes: Buffer) => string) {
  const pack = (value: unknown) =>
    emit(gzipSync(JSON.stringify(value), { level: 9 }));
  return JSON.stringify({
    codes: data.codes,
    games: pack(data.games),
    windows: data.windows.map(
      ({
        pool,
        legends,
        running,
        pitcherBats,
        calendars,
        seasons,
        ...meta
      }) => {
        const { core, details } = splitCards(pool);
        return {
          ...meta,
          pool: pack(packRows(core)),
          details: pack(packRows(details)),
          simulation: pack({ legends, running, pitcherBats, calendars }),
          seasons: Object.fromEntries(
            Object.entries(seasons).map(([year, clubs]) => [year, pack(clubs)]),
          ),
        };
      },
    ),
  }).replaceAll("<", "\\u003c");
}
