import { createHash } from "node:crypto";
import legacyTables from "../../../data/transitions.json" with { type: "json" };
import { codes, schedule } from "./ratings/profiles.ts";
import type { Era, Fixture } from "./index.ts";
import { createWindow } from "./window.ts";
import { decades, loadDecade, type RatingModel } from "./ratings/retrosheet.ts";

function buildWindows(model: RatingModel) {
  return decades.map((decade) => {
    const {
      running,
      era,
      cards,
      rate,
      rivals,
      observed,
      positions,
      teams,
      scorebook,
      lines,
    } = loadDecade(decade, model);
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
        scorebook,
        lines,
      ),
    };
  });
}
export const windows = buildWindows("career");

function packageWindows(windows: Era[]) {
  const payload = JSON.stringify(
    { windows, codes: [...codes].sort(), games: schedule() },
    (_, value) =>
      typeof value === "number" ? Number(value.toFixed(9)) : value,
  );
  const inputs: { windows: Era[]; codes: string[]; games: Fixture[] } =
    JSON.parse(payload);
  // Display-only statistics do not change a saved season's replay.
  const simulation = JSON.stringify(inputs, (key, value) =>
    key === "scorebook" ? undefined : value,
  );
  const datasetVersion = createHash("sha256")
    .update(simulation)
    .update(JSON.stringify(legacyTables))
    .digest("hex");

  return { ...inputs, datasetVersion };
}

function previousRatingsFor(model: RatingModel, compatibleWith: string) {
  const previous = packageWindows(buildWindows(model));
  const previousRatings = Object.fromEntries(
    previous.windows.flatMap((w) =>
      w.pool.map((c) => [
        [w.d, c.team, c.id, c.role].join("/"),
        { factors: c.factors, quality: c.quality },
      ]),
    ),
  );
  return {
    datasetVersion: previous.datasetVersion,
    compatibleWith,
    ratings: previousRatings,
  };
}

export function gameData() {
  const data = packageWindows(windows);
  return {
    ...data,
    previous: [
      previousRatingsFor("original", data.datasetVersion),
      previousRatingsFor("nearby", data.datasetVersion),
    ],
  };
}
