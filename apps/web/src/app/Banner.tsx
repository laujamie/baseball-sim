import {
  period as formatPeriod,
  type Setup,
  type SeasonSnapshot,
} from "@eras/game";
import { useEffect, useRef } from "react";
import { ballpark } from "./park.ts";

export function Banner({
  game,
  run,
  teamName,
}: {
  teamName: string;
  game: Setup;
  run?: SeasonSnapshot;
}) {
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
    return (
      period + (game.hard ? " · All-decade opponents" : " · Single season")
    );
  }
  return (
    <section className="park">
      <canvas ref={canvas} width={400} height={96} aria-hidden />
      <div className="flag">
        <h1>{teamName}</h1>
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
