import { parseGameData } from "../ratings/validate.ts";
import { addCosts } from "../ratings/costs.ts";
import { codes } from "../teams.ts";
import { pitcherBats } from "./pitcher-bats.ts";
import { calendar } from "./calendar.ts";
import { schedule } from "./schedule.ts";
import type { Era } from "../index.ts";
import { createWindow } from "./cards.ts";
import {
  history,
  annualRates,
  decades,
  individualOpponents,
  loadDecade,
} from "./retrosheet.ts";

const built = decades.map((decade): Era => {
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
    pitcherBats: pitcherBats(
      history.filter((r) => r.year >= decade && r.year < decade + 10),
      annualRates,
      era,
    ),
    calendars: Object.fromEntries(
      [...new Set(draws)].map((y) => [y, calendar(y)]),
    ),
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
// Costs rank cards from every era together.
export const windows = addCosts(built);

export function serializeGameData() {
  const data = { windows, codes: [...codes].sort(), games: schedule() };
  return JSON.stringify(data, (_, value) =>
    typeof value === "number" ? Number(value.toFixed(9)) : value,
  );
}

export function gameData() {
  return parseGameData(serializeGameData());
}
