import { useEffect, useRef, useState } from "react";
import { period, type Data, type Setup, type SeasonSnapshot } from "@eras/game";
import { Star, Play } from "lucide-react";
import { Guide } from "./Header";
import { ballpark } from "./park";
import "./home.css";

export function Home({
  data,
  game,
  teamName,
  run,
  recovery,
  resume,
  choose,
}: {
  data: Data;
  game: Setup;
  teamName: string;
  run?: SeasonSnapshot;
  recovery: boolean;
  resume: () => void;
  choose: (era: Setup["era"], drafting: boolean) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => ballpark(canvas.current!), []);
  const [drafting, setDrafting] = useState(true);
  const rosterLabel = game.draftMode ? "draft" : "roster";
  const saved =
    !!game.draftMode ||
    !!run ||
    game.draft.some((row) => row.c) ||
    !!game.nickname.trim();
  return (
    <main className="opening">
      <canvas ref={canvas} width="400" height="200" aria-hidden />
      <Guide />
      <div className="intro">
        <h1>Baseball Eras</h1>

        {recovery ? (
          <button className="primary" onClick={resume}>
            Recover saved game
          </button>
        ) : (
          <>
            {saved && (
              <button className="resume" onClick={resume}>
                <Play size={16} fill="currentColor" />
                Continue {run ? "season" : rosterLabel} · {teamName} (
                {period(game.era.d)})
              </button>
            )}
            <div className="split" role="group" aria-label="Roster mode">
              <button aria-pressed={drafting} onClick={() => setDrafting(true)}>
                Draft
              </button>
              <button
                aria-pressed={!drafting}
                onClick={() => setDrafting(false)}
              >
                Sandbox
              </button>
            </div>
            <p>
              {drafting
                ? "Draft a manager, then 26 players. Three rerolls total, including one optional manager reroll."
                : "Build your roster freely across all eras."}
            </p>
            <h2 id="choose">
              {run ? "New season? Choose an era" : "Choose your opponents’ era"}
            </h2>
            <div className="eras" role="group" aria-labelledby="choose">
              {data.windows.toReversed().map((era) => (
                <button key={era.d} onClick={() => choose(era, drafting)}>
                  <span>
                    <Star size={18} fill="currentColor" aria-hidden />
                    {period(era.d)}
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
