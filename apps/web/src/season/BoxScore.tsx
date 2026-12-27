import { boxScorePitchers } from "./pitchers.ts";
import { Fragment } from "react";
import type { SeasonSnapshot } from "@eras/game";
import { Stats } from "./Stats";

export function BoxScore({
  run,
  index,
  select,
}: {
  run: SeasonSnapshot;
  index: number;
  select: (i: number) => void;
}) {
  return (
    <>
      <select
        aria-label="Game"
        id="game"
        value={index}
        onChange={(e) => select(+e.target.value)}
      >
        {run.boxes.map(([a, h], i) => (
          <option key={i} value={i}>
            Game {i + 1} / {a.name} {a.runs}–{h.runs} {h.name}
          </option>
        ))}
      </select>
      <Lines b={run.boxes[index]} />
    </>
  );
}

export function Lines({ b }: { b: SeasonSnapshot["boxes"][number] }) {
  const innings = Array.from(
    { length: Math.max(...b.map((t) => t.innings.length)) },
    (_, i) => i,
  );
  return (
    <>
      <Stats
        head={["Club", ...innings.map((i) => String(i + 1)), "R"]}
        rows={b.map((t) => [
          t.name,
          ...innings.map((i) => t.innings[i] ?? "×"),
          t.runs,
        ])}
      />
      {b.map((t) => (
        <Fragment key={t.name}>
          <h3 className="wide">{t.name}</h3>
          <Stats
            head={["Batter", "AB", "R", "H", "HR", "RBI", "BB", "K"]}
            rows={t.hitters.map((p) => [
              p.name,
              p.AB,
              p.R,
              p.H,
              p.HR,
              p.RBI,
              p.BB,
              p.K,
            ])}
          />
          <Stats
            head={["Pitcher", "Outs", "BF", "H", "R", "ER", "HR", "BB", "K"]}
            rows={boxScorePitchers(t.pitchers).map((p) => [
              p.name,
              p.outs,
              p.BF,
              p.H,
              p.R,
              p.ER,
              p.HR,
              p.BB,
              p.K,
            ])}
          />
        </Fragment>
      ))}
    </>
  );
}
