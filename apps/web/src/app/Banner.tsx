import {
  period as formatPeriod,
  type Setup,
  type SeasonSnapshot,
} from "@eras/game";
import { useEffect, useRef } from "react";
import { ballpark } from "./park.ts";
import { teams } from "@eras/data";

export function Banner({ game, run }: { game: Setup; run?: SeasonSnapshot }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => ballpark(canvas.current!, game.team), [game.team]);
  const us = run?.record;
  const period = formatPeriod(game.era.d);
  function subtitle() {
    if (run) {
      const opponents = game.hard
        ? "All-decade opponents"
        : run.year + " opponents";
      return period + " / " + opponents;
    }
    if (game.draft) return game.team + " / Sandbox / " + period;
    return "Roster for " + period;
  }
  return (
    <section className="park">
      <canvas ref={canvas} width={400} height={96} aria-hidden />
      <div className="flag">
        <h1>{game.nickname?.trim() || teams[game.team]}</h1>
        <div className="sub">{subtitle()}</div>
      </div>
      {us && (
        <strong className="record">
          {us.w}–{us.l}
        </strong>
      )}
    </section>
  );
}
