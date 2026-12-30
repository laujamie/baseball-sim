import { useState } from "react";
import type { SeasonSnapshot } from "@eras/game";
import { Stats } from "./Stats";

function percentage(c: { w: number; l: number }) {
  return c.w + c.l ? (c.w / (c.w + c.l)).toFixed(3).replace(/^0/, "") : "—";
}

export function Standings({ run }: { run: SeasonSnapshot }) {
  const home = run.races.findIndex((r) =>
    r.divisions.some((d) => d.rows.some((c) => c.name === run.team)),
  );
  const [league, setLeague] = useState(home);
  const [view, setView] = useState("Divisions");
  const race = run.races[league];
  const divided = race.divisions.length > 1;
  const tables =
    view === "Divisions"
      ? race.divisions
      : [{ label: race.league + " Wild Card", rows: race.wild }];
  return (
    <>
      <div className="flex items-center gap-3 flex-wrap justify-between max-[601px]:gap-[7px]">
        <div className="flex items-center gap-[3px] flex-wrap [&_[aria-pressed='true']]:bg-[#e5eeff] [&_[aria-pressed='true']]:text-blue max-[601px]:gap-[7px]">
          {[
            "Divisions",
            ...(race.wildCount ? ["Wild Card"] : []),
            "Overall",
          ].map((v) => (
            <button
              className="bg-transparent border-0 enabled:hover:bg-highlight enabled:hover:text-blue text-muted px-3 py-[7px]"
              key={v}
              aria-pressed={view === v}
              onClick={() => setView(v)}
            >
              {v === "Divisions" && !divided ? "League" : v}
            </button>
          ))}
        </div>
        {view !== "Overall" && (
          <div className="flex items-center gap-[3px] flex-wrap [&_[aria-pressed='true']]:bg-[#e5eeff] [&_[aria-pressed='true']]:text-blue max-[601px]:gap-[7px]">
            {run.races.map((r, i) => (
              <button
                className="bg-transparent border-0 enabled:hover:bg-highlight enabled:hover:text-blue text-muted px-3 py-[7px]"
                key={r.league}
                aria-pressed={league === i}
                onClick={() => setLeague(i)}
              >
                {r.league}
              </button>
            ))}
          </div>
        )}
      </div>
      {view === "Overall" ? (
        <>
          <p>
            Overall rank uses winning percentage, run differential and a draw.
            Playoff seeds are decided within each league.
          </p>
          <Stats
            team={run.team}
            head={["Club", "Rank", "W", "L", "PCT", "RS", "RA", "Diff"]}
            rows={run.standings.map((c, i) => [
              c.name,
              i + 1,
              c.w,
              c.l,
              percentage(c),
              c.rs,
              c.ra,
              c.rs - c.ra,
            ])}
          />
        </>
      ) : (
        <>
          {tables.map((t) => (
            <section key={t.label}>
              <h3 className="mt-4.5">{t.label}</h3>
              <Stats
                team={run.team}
                cutoff={view === "Wild Card" ? race.wildCount : undefined}
                head={[
                  "Club",
                  "W",
                  "L",
                  "PCT",
                  "GB",
                  ...(run.year === 1981 ? ["1st half", "2nd half"] : []),
                  ...(run.stages.length ? ["Seed"] : []),
                  ...(t.rows.some((c) => c.elimination !== null) ? ["E#"] : []),
                  "Status",
                ]}
                rows={t.rows.map((c) => [
                  c.name,
                  c.w,
                  c.l,
                  percentage(c),
                  c.gb < 0 ? "+" + -c.gb : c.gb || "—",
                  ...(run.year === 1981 ? [c.first, c.second] : []),
                  ...(run.stages.length ? [c.seed || "—"] : []),
                  ...(t.rows.some((r) => r.elimination !== null)
                    ? [c.elimination ?? "—"]
                    : []),
                  c.status,
                ])}
              />
            </section>
          ))}
          <details>
            <summary>Playoff seeds and tiebreakers</summary>
            <p>
              {qualification(run)}{" "}
              {view === "Wild Card"
                ? "GB is relative to the last Wild Card spot."
                : "GB is relative to the leader."}{" "}
              When shown, E# estimates the combined losses and rival wins needed
              for elimination, assuming ties stay alive.
            </p>
            <p>
              Ties use head-to-head, division and other same-league records,
              then run differential and a draw.
            </p>
          </details>
        </>
      )}
    </>
  );
}

export function qualification(run: SeasonSnapshot) {
  if (!run.stages.length)
    return run.year === 1994
      ? "The strike ended the season without playoffs."
      : "Each league awards a pennant. There is no postseason series.";
  if (run.year <= 1900)
    return "The top two NL clubs play for the cup. First place earns the pennant.";
  if (run.year < 1969)
    return "The two league champions meet in the World Series.";
  if (run.year === 1981)
    return "Each division’s first-half and second-half winners meet. If one club wins both halves, the second-half runner-up qualifies.";
  if (run.year === 2020)
    return "Each league sends its three division winners, three runners-up and two Wild Cards.";
  const count = run.races[0].wildCount;
  if (!count)
    return "The two division winners in each league play for the pennant.";
  const rule =
    "Division winners qualify along with " +
    count +
    (count === 1 ? " Wild Card" : " Wild Cards") +
    " per league.";
  if (run.year >= 2022) return rule + " The top two seeds get byes.";
  if (run.year >= 2012)
    return rule + " The Wild Cards play one elimination game.";
  return rule + " Wild Cards avoid their own division in the first round.";
}
