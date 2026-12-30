import { cn } from "@/lib/utils";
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
    <section className="[border-top:4px_solid_var(--color-gold)] mt-4.5 pt-4">
      <div className="flex items-center gap-3 flex-wrap justify-between max-[601px]:gap-[7px] mb-3">
        <h2>
          {game.away} {game.a} – {game.h} {game.home}
        </h2>
        <b>
          {walkoff ? "Walk-off" : "Final"}
          {innings > 9 && " / " + innings + " innings"}
        </b>
      </div>
      {decisive && (
        <aside
          className="grid gap-1 px-5 py-4 mb-4 bg-ink text-white"
          aria-live="polite"
        >
          <strong className="headline text-gold">
            {decisive.half} · {game.win} takes the lead for good
          </strong>
          <span>
            {decisive.event} · {decisive.matchup}
          </span>
          <span>Scored · {decisive.scorers.join(", ")}</span>
        </aside>
      )}
      <div className="flex items-center gap-3 flex-wrap max-[601px]:gap-[7px] mb-3">
        {["Scoring", "Play by play", "Box score"].map((label) => (
          <button
            className="aria-pressed:bg-ink aria-pressed:text-white"
            key={label}
            aria-pressed={view === label}
            onClick={() => setView(label)}
          >
            {label}
          </button>
        ))}
      </div>
      {view !== "Box score" && (
        <p>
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
  function connectors(i: number) {
    const current = columns[i].series.length;
    const next = columns[i + 1]?.series.length;
    const merge = current !== next;
    return cn(
      i > 0 &&
        columns[i - 1].series.length !== current &&
        "before:absolute before:top-1/2 before:-left-[9px] before:w-2 before:[border-top:2px_solid_#a4b9d8]",
      next !== undefined &&
        "after:absolute after:top-1/2 after:[border-top:2px_solid_#a4b9d8]",
      next !== undefined &&
        (merge
          ? "after:-right-[9px] after:w-2 after:[border-right:2px_solid_#a4b9d8] even:after:top-auto even:after:bottom-1/2 even:after:border-t-0 even:after:[border-bottom:2px_solid_#a4b9d8]"
          : "after:-right-[17px] after:w-4"),
      next !== undefined &&
        merge &&
        (i === columns.length - 2 && (i > 0 || current < 2)
          ? "after:h-[98px]"
          : "after:h-[49px]"),
    );
  }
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
        <h2 className="bg-ink text-gold p-4.5">
          {run.rounds.at(-1)![0].winner} wins the {run.stages.at(-1)!.name}
        </h2>
      ) : (
        <h2>
          {stage.name} · {format(stage.hosts)}
        </h2>
      )}
      <p>{qualification(run)} Select a played series to review its games.</p>
      <div className="flex gap-4 overflow-x-auto px-[3px] py-1.5 pb-4">
        {columns.map((col, i) => (
          <section key={col.name} className="flex flex-[1_0_190px] flex-col">
            <h3 className="text-[17px] min-h-[2.6em]">
              {col.name} ·{" "}
              {col.hosts.length === 1 ? "Single game" : "BO" + col.hosts.length}
            </h3>
            <div className="flex flex-col justify-around flex-1 gap-2.5">
              {col.series.map(({ key, high, low, label, played }) => (
                <button
                  key={key}
                  disabled={!played}
                  aria-pressed={choice === key}
                  className={cn(
                    "bg-ice text-left h-22 enabled:hover:bg-highlight enabled:hover:text-blue px-3.5 py-2 relative disabled:opacity-100 disabled:text-muted aria-pressed:bg-ink aria-pressed:text-white",
                    connectors(i),
                    [high, low].includes(run.team) &&
                      "shadow-[inset_4px_0_var(--color-gold)]",
                  )}
                  onClick={() => {
                    choose(key);
                    select(-1);
                  }}
                >
                  <small className="text-[11px] uppercase tracking-[0.09em]">
                    {label} {played?.winner ? "Final" : ""}
                  </small>
                  <span className="flex justify-between">
                    {title(high)} <b>{played?.wins}</b>
                  </span>
                  <span className="flex justify-between">
                    {title(low)} <b>{played?.losses}</b>
                  </span>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
      {focus && series && (
        <div className="px-0 py-3">
          <div className="flex items-center gap-3 flex-wrap max-[601px]:gap-[7px]">
            <strong className="headline">
              {series.high} {series.wins} – {series.losses} {series.low}
            </strong>
            <b>
              {run.complete && series === run.rounds.at(-1)![0]
                ? series.winner + " wins the title"
                : stakes(series, focus.length)}
            </b>
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(128px,1fr))] gap-1.5 [&_button[aria-pressed='true']_small]:text-gold">
            {series.results.map((g, j) => (
              <button
                className="grid bg-ice p-[7px] enabled:hover:bg-highlight enabled:hover:text-blue mx-0 my-2 mb-0 gap-[3px] justify-center aria-pressed:bg-ink aria-pressed:text-white"
                key={j}
                aria-pressed={g === selected}
                onClick={() => select(j)}
              >
                <small className="uppercase tracking-[0.1em]">
                  Game {j + 1}
                </small>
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
