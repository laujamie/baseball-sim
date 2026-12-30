import { createHash } from "node:crypto";
import { schedule } from "@eras/data/node";
import { gameData } from "@eras/data/windows";
import { fill, season } from "@eras/game";

const { windows } = gameData();
const games = schedule();
let elapsed = 0;
// Keep these scenarios stable so replay digests can be compared across revisions.
const scenarios = [
  { seed: 42, hard: false },
  { seed: 43, hard: false },
  { seed: 44, hard: false },
  { seed: 45, hard: true },
  { seed: 46, hard: false },
];

for (const [i, { seed, hard }] of scenarios.entries()) {
  const window = windows[i % windows.length];
  const picks = fill(window.pool, "LAD");
  const start = performance.now();
  const sim = season(window, games, "LAD", picks, seed, hard);
  sim.advance(sim.length);
  const duration = performance.now() - start;
  elapsed += duration;

  // Include recorded playoff games in the replay check, outside the timed region.
  const digest = createHash("sha256")
    .update(
      JSON.stringify([
        sim.standings(),
        sim.boxes,
        sim.batting,
        sim.stages.length ? sim.playoffs() : [],
      ]),
    )
    .digest("hex");
  console.log(`Seed ${seed}  ${Math.round(duration)} ms  ${digest}`);
}
console.log(
  `Mean regular season  ${Math.round(elapsed / scenarios.length)} ms`,
);
