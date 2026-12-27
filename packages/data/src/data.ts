import { createHash } from "node:crypto";
import legacyTables from "../../../data/transitions.json" with { type: "json" };
import { codes, schedule } from "./ratings/profiles.ts";
import type { Era, Fixture } from "./index.ts";
import { createWindow } from "./window.ts";
import { decades, loadDecade } from "./ratings/retrosheet.ts";

export const windows = decades.map((decade) => {
  const { running, era, cards, rate, rivals, observed, positions, teams } =
    loadDecade(decade);
  return {
    running,
    ...createWindow(
      decade,
      era,
      cards,
      rate,
      rivals,
      observed,
      positions,
      Object.fromEntries(teams),
    ),
  };
});

export function gameData() {
  const payload = JSON.stringify(
    { windows, codes: [...codes].sort(), games: schedule() },
    (_, value) =>
      typeof value === "number" ? Number(value.toFixed(9)) : value,
  );
  const datasetVersion = createHash("sha256")
    .update(payload)
    .update(JSON.stringify(legacyTables))
    .digest("hex");
  const inputs: { windows: Era[]; codes: string[]; games: Fixture[] } =
    JSON.parse(payload);
  return { ...inputs, datasetVersion };
}
