import { useState } from "react";
import type { SeasonSnapshot } from "@eras/game";
import { Lines } from "./BoxScore";
import { qualification } from "./Standings";
import { Stats } from "./Stats";

type Series = SeasonSnapshot["rounds"][number][number];
type Game = Series["results"][number];

function stakes(s: Series, length: number) {
  const brink = Math.floor(length / 2);
  if (s.winner) return s.winner + " advances";
  if (s.wins === brink && s.losses === brink)
    return "Game " + length + " · Winner takes all";
  if (s.wins === brink || s.losses === brink)
    return (s.wins === brink ? s.low : s.high) + " faces elimination";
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
      {view !== "Box score" && (
        <p className="muted">
          B ball · C called strike · S swinging strike · F foul · X in play · H
          hit batter
        </p>
      )}
      {view === "Box score" ? (
        <Lines b={game.boxes} />
      ) : (
        <Stats
          head={[
            "Inning",
            "Outs before",
            "Matchup",
            "Pitches",
            "Play",
            "Scored",
            game.away + "–" + game.home,
          ]}
          rows={plays.map((p) => [
            p.half,
            p.outs,
            p.matchup,
            p.pitches ?? "—",
            p.event,
            p.scorers.join(", ") || "—",
            p.score,
          ])}
        />
      )}
    </section>
  );
}

function bracket(run: SeasonSnapshot) {
  const rounds = run.activeRound
    ? [...run.rounds, run.activeRound]
    : run.rounds;
  function matchup(round: number, index: number) {
    const played = rounds[round]?.[index];
    if (played) return { high: played.high, low: played.low, played };
    if (round === run.rounds.length) {
      const [high, low] = run.nextSeries[index];
      return { high, low };
    }

    // Future rounds can have a known winner on just one side.
    const previous = rounds[round - 1];
    function winner(i: number, pending: string) {
      return previous?.[i]?.winner || pending;
    }
    const stage = run.stages[round];
    if (stage.name === "Division Series" && run.year !== 2020) {
      const { seeds } = run.races[Math.floor(index / 2)];
      if (run.year < 2022)
        return index % 2
          ? { high: seeds[1], low: seeds[2] }
          : { high: seeds[0], low: winner(index / 2, "Wild Card winner") };
      return {
        high: seeds[index % 2],
        low: winner(index, index % 2 ? "3 / 6 winner" : "4 / 5 winner"),
      };
    }
    if (stage.count > 1) {
      const pending = run.stages[round - 1].name + " winner";
      return {
        high: winner(index * 2, pending),
        low: winner(index * 2 + 1, pending),
      };
    }
    return { high: winner(0, "AL champion"), low: winner(1, "NL champion") };
  }

  return run.stages.map((stage, i) => {
    const { count } = stage;
    const series = Array.from({ length: count }, (_, j) => {
      let label = "";
      if (count > 1)
        label = run.races[Math.floor((j * run.races.length) / count)].league;
      return {
        ...matchup(i, j),
        label,
        key: i + "-" + j,
        length: stage.hosts.length,
      };
    });
    return { ...stage, series };
  });
}

function featuredSeries(run: SeasonSnapshot) {
  const latest = run.activeRound ?? run.rounds.at(-1);
  if (!latest) return undefined;
  const round = run.activeRound ? run.rounds.length : run.rounds.length - 1;
  const lastDay = Math.max(...latest.map((s) => s.results.length));
  const current = latest.filter((s) => s.results.length === lastDay);
  const featured =
    current.find((s) => [s.high, s.low].includes(run.team)) ?? current[0];
  return round + "-" + latest.indexOf(featured);
}

function format(hosts: string) {
  return hosts.length === 1 ? "Single game" : "Best of " + hosts.length;
}
export function Playoffs({ run }: { run: SeasonSnapshot }) {
  const [choice, choose] = useState(() => featuredSeries(run));
  const [index, select] = useState(-1);
  if (!run.stages.length) return <p>{qualification(run)}</p>;
  if (run.regularSeason)
    return (
      <>
        <p>{qualification(run)}</p>
        <p>
          {run.stages.map((s) => s.name + " · " + format(s.hosts)).join(" → ")}
        </p>
      </>
    );
  const columns = bracket(run);
  const focus = columns.flatMap((c) => c.series).find((s) => s.key === choice);
  const series = focus?.played;
  const selected = series?.results.at(index);
  const stage = run.stages[run.rounds.length];
  function title(name: string) {
    const seed = run.races
      .find((r) => r.seeds.includes(name))
      ?.seeds.indexOf(name);
    return seed === undefined ? name : seed + 1 + " · " + name;
  }
  return (
    <>
      {run.complete ? (
        <h2 className="champ">
          {run.rounds.at(-1)![0].winner} wins the {run.stages.at(-1)!.name}
        </h2>
      ) : (
        <h2>
          {stage.name} · {format(stage.hosts)}
        </h2>
      )}
      <p>{qualification(run)} Select a played series to review its games.</p>
      <div className="bracket">
        {columns.map((col, i) => (
          <section
            key={col.name}
            className={
              col.series.length === columns[i + 1]?.series.length
                ? "direct"
                : "merge"
            }
          >
            <h3>
              {col.name} ·{" "}
              {col.hosts.length === 1 ? "Single game" : "BO" + col.hosts.length}
            </h3>
            <div className="paths">
              {col.series.map(({ key, high, low, label, played }) => (
                <button
                  key={key}
                  disabled={!played}
                  aria-pressed={choice === key}
                  className={[high, low].includes(run.team) ? "own" : ""}
                  onClick={() => {
                    choose(key);
                    select(-1);
                  }}
                >
                  <small>
                    {label} {played?.winner ? "Final" : ""}
                  </small>
                  <span>
                    {title(high)} <b>{played?.wins}</b>
                  </span>
                  <span>
                    {title(low)} <b>{played?.losses}</b>
                  </span>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
      {focus && series && (
        <div className="series">
          <div className="row">
            <strong>
              {series.high} {series.wins} – {series.losses} {series.low}
            </strong>
            <b>
              {run.complete && series === run.rounds.at(-1)![0]
                ? series.winner + " wins the title"
                : stakes(series, focus.length)}
            </b>
          </div>
          <div className="series-games">
            {series.results.map((g, j) => (
              <button
                className="score"
                key={j}
                aria-pressed={g === selected}
                onClick={() => select(j)}
              >
                <small>Game {j + 1}</small>
                <span>
                  {g.away} {g.a}–{g.h} {g.home}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
      {selected && <GameReport game={selected} />}
    </>
  );
}
