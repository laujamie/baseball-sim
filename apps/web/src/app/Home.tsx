import { useEffect, useRef } from "react";
import { period, type Data, type Setup, type SeasonSnapshot } from "@eras/game";
import { teams } from "@eras/data";
import { Star, Play } from "lucide-react";
import { Guide } from "./Header";
import { ballpark } from "./park";
import "./home.css";

export function Home({
  data,
  game,
  run,
  recovery,
  resume,
  choose,
}: {
  data: Data;
  game: Setup;
  run?: SeasonSnapshot;
  recovery: boolean;
  resume: () => void;
  choose: (era: Setup["era"]) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => ballpark(canvas.current!), []);
  const saved =
    run || game.draft?.some((row) => row.c) || game.nickname?.trim();
  return (
    <main className="opening">
      <canvas ref={canvas} width="400" height="200" aria-hidden />
      <Guide />
      <div className="intro">
        <h1>Baseball Eras</h1>
        {!saved && (
          <p>
            Draft players from any decade and take your team through a 162-game
            season.
          </p>
        )}
        {recovery ? (
          <button className="primary" onClick={resume}>
            Recover saved game
          </button>
        ) : (
          <>
            {saved && (
              <button className="resume" onClick={resume}>
                <Play size={16} fill="currentColor" />
                Continue {run ? "season" : "roster"} ·{" "}
                {game.nickname?.trim() || teams[game.team]} (
                {period(game.era.d)})
              </button>
            )}
            <h2 id="choose">
              {run ? "New season? Choose an era" : "Choose your league era"}
            </h2>
            <div className="eras" role="group" aria-labelledby="choose">
              {data.windows.toReversed().map((era) => (
                <button key={era.d} onClick={() => choose(era)}>
                  <span>
                    <Star size={18} fill="currentColor" aria-hidden />
                    {period(era.d)}
                  </span>
                </button>
              ))}
            </div>
            <small>
              {run
                ? "Starting over replaces your saved season."
                : "Your era sets who you face and how they play."}
            </small>
          </>
        )}
      </div>
    </main>
  );
}
