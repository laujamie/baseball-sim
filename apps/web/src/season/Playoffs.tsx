import { useState } from "react";
import type { SeasonSnapshot } from "@eras/game";
import { Lines } from "./BoxScore";
import { Stats } from "./Stats";

type Series = SeasonSnapshot["rounds"][number][number];
type Game = Series["results"][number];

function stakes(s: Series) {
  if (s.winner) return s.winner + " advances";
  if (s.wins === 3 && s.losses === 3) return "Game 7 · Winner takes all";
  if (s.wins === 3 || s.losses === 3)
    return (s.wins === 3 ? s.low : s.high) + " faces elimination";
  if (s.wins === s.losses) return "Series tied";
  return (s.wins > s.losses ? s.high : s.low) + " leads";
}

function GameReport({ game }: { game: Game }) {
  const [view, setView] = useState("Scoring");
  const innings = game.boxes[0].innings.length;
  const walkoff = game.win === game.home && game.log.at(-1)?.scorers.length;
  const decisive = game.log.findLast((p) => p.tookLead);
  const plays =
    view === "Scoring" ? game.log.filter((p) => p.scorers.length) : game.log;
  return (
    <section className="game-report">
      <div className="row between">
        <h2>
          {game.away} {game.a} – {game.h} {game.home}
        </h2>
        <b>
          {walkoff ? "Walk-off" : "Final"}
          {innings > 9 && " / " + innings + " innings"}
        </b>
      </div>
      {decisive && (
        <aside className="turning-point" aria-live="polite">
          <strong>
            {decisive.half} · {game.win} takes the lead for good
          </strong>
          <span>
            {decisive.event} · {decisive.matchup}
          </span>
          <span>Scored · {decisive.scorers.join(", ")}</span>
        </aside>
      )}
      <div className="row">
        {["Scoring", "Play by play", "Box score"].map((label) => (
          <button
            key={label}
            aria-pressed={view === label}
            onClick={() => setView(label)}
          >
            {label}
          </button>
        ))}
      </div>
      {view === "Box score" ? (
        <Lines b={game.boxes} />
      ) : (
        <Stats
          head={[
            "Inning",
            "Outs before",
            "Matchup",
            "Play",
            "Scored",
            game.away + "–" + game.home,
          ]}
          rows={plays.map((p) => [
            p.half,
            p.outs,
            p.matchup,
            p.event,
            p.scorers.join(", ") || "—",
            p.score,
          ])}
        />
      )}
    </section>
  );
}

export function Playoffs({ run }: { run: SeasonSnapshot }) {
  const r = run.standings;
  const rounds = run.activeRound
    ? [...run.rounds, run.activeRound]
    : run.rounds;
  const latest = rounds.at(-1) ?? [];
  const lastDay = Math.max(...latest.map((s) => s.results.length));
  const featured =
    latest.find(
      (s) => s.results.length === lastDay && [s.high, s.low].includes(run.team),
    ) ?? latest.find((s) => s.results.length === lastDay);
  const [selected, select] = useState(featured?.results.at(-1));
  if (run.regularSeason) return <p>Finish the season to set the bracket.</p>;
  return (
    <>
      {run.complete && (
        <h2 className="champ">
          {run.rounds[1][0].winner} wins the championship
        </h2>
      )}
      {!run.complete && (
        <h2>
          {run.rounds.length ? "Championship" : "Semifinals"} · Best of seven
        </h2>
      )}
      <p>First to four wins. The higher seed hosts games 1, 2, 6 and 7.</p>
      {!rounds.length && (
        <h3>
          1 {r[0].name} vs 4 {r[3].name} · 2 {r[1].name} vs 3 {r[2].name}
        </h3>
      )}
      {run.rounds.length === 1 && !run.activeRound && (
        <h3>
          {run.rounds[0].map((s) => s.winner).join(" vs ")} · Championship up
          next
        </h3>
      )}
      {rounds.map((series, i) => (
        <section key={i}>
          <h3 className="wide">{i ? "Championship" : "Semifinals"}</h3>
          {series.map((s) => (
            <div key={s.high} className="series">
              <div className="row">
                <strong>
                  {s.high} {s.wins} – {s.losses} {s.low}
                </strong>
                <b>
                  {i && s.winner ? s.winner + " wins the title" : stakes(s)}
                </b>
              </div>
              <div className="series-games">
                {s.results.map((g, j) => (
                  <button
                    className="score"
                    key={j}
                    aria-pressed={g === selected}
                    onClick={() => select(g)}
                  >
                    <small>Game {j + 1}</small>
                    <span>
                      {g.away} {g.a}–{g.h} {g.home}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </section>
      ))}
      {selected && <GameReport game={selected} />}
    </>
  );
}
