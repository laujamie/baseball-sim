import { codes, schedule } from "./ratings/profiles.ts";
import type { Era } from "./index.ts";
import { createWindow } from "./window.ts";
import {
  decades,
  individualOpponents,
  loadDecade,
} from "./ratings/retrosheet.ts";

export const windows: Era[] = decades.map((decade) => {
  const {
    running,
    era,
    cards,
    rate,
    draws,
    observed,
    positions,
    teams,
    scorebook,
    lines,
  } = loadDecade(decade);
  return {
    running,
    draws,
    seasons: individualOpponents(decade, era),
    ...createWindow(
      decade,
      era,
      cards,
      rate,
      observed,
      positions,
      Object.fromEntries(teams),
      scorebook,
      lines,
    ),
  };
});

export function gameData() {
  const data = { windows, codes: [...codes].sort(), games: schedule() };
  const payload = JSON.stringify(data, (_, value) =>
    typeof value === "number" ? Number(value.toFixed(9)) : value,
  );
  return JSON.parse(payload) as typeof data;
}
