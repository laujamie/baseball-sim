import { inningsPitched } from "../lib/playerStats";
import { boxScorePitchers } from "./pitchers.ts";
import { Fragment } from "react";
import { lineupSize, type SeasonSnapshot } from "@eras/game";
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
      <p>{b[0].pitcherRows ? "Pitchers bat" : "Designated hitter"}</p>
      <Stats
        head={["Club", ...innings.map((i) => String(i + 1)), "R", "H"]}
        rows={b.map((t) => [
          t.name,
          ...innings.map((i) => t.innings[i] ?? "×"),
          t.runs,
          t.hitters.reduce((sum, h) => sum + h.H, 0),
        ])}
      />
      {b.map((t) => (
        <Fragment key={t.name}>
          <h3 className="mt-4.5">
            {t.name} {t.starterHand && " · " + t.starterHand + "HP starter"}
          </h3>
          <Stats
            head={["Batter", "AB", "R", "H", "HR", "RBI", "BB", "K"]}
            rows={t.hitters
              .slice(0, lineupSize)
              .flatMap((_, slot) => [
                slot,
                ...t.substitutions
                  .filter((s) => s.slot === slot)
                  .map((s) => s.to),
              ])
              .map((i) => {
                const p = t.hitters[i];
                const label = t.pitcherRows?.includes(i) ? "P " : "PH ";
                const prefix = i >= lineupSize ? "↳ " + label : "";
                return [
                  prefix + p.name + (i === t.pitcherRows?.[0] ? " (P)" : ""),
                  p.AB,
                  p.R,
                  p.H,
                  p.HR,
                  p.RBI,
                  p.BB,
                  p.K,
                ];
              })}
          />
          <Stats
            head={["Pitcher", "IP", "P", "H", "R", "ER", "BB", "K", "HR"]}
            rows={boxScorePitchers(t.pitchers, t.pitcherOrder).map((p) => [
              p.name,
              inningsPitched(p.outs),
              p.pitches || "—",
              p.H,
              p.R,
              p.ER,
              p.BB,
              p.K,
              p.HR,
            ])}
          />
        </Fragment>
      ))}
    </>
  );
}
