import { parseGameData } from "../ratings/validate.ts";
import { codes } from "../teams.ts";
import { schedule } from "./schedule.ts";
import type { Era } from "../index.ts";
import { createWindow } from "./cards.ts";
import { decades, individualOpponents, loadDecade } from "./retrosheet.ts";

export const windows: Era[] = decades.map((decade) => {
  const {
    running,
    average,
    era,
    cards,
    rate,
    draws,
    positions,
    teams,
    scorebook,
    lines,
  } = loadDecade(decade);
  return {
    running,
    average,
    draws,
    seasons: individualOpponents(decade, era),
    ...createWindow(
      decade,
      era,
      cards,
      rate,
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
  return parseGameData(payload);
}
