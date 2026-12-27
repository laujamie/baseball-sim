import { useState } from "react";
import type { SeasonSnapshot } from "@eras/game";
import { Stats } from "./Stats";

export function Standings({ run }: { run: SeasonSnapshot }) {
  const home = run.races.findIndex((r) =>
    r.divisions.some((d) => d.rows.some((c) => c.name === run.team)),
  );
  const [league, setLeague] = useState(home);
  const [view, setView] = useState(run.classic ? "Overall" : "Divisions");
  const race = run.races[league];
  const tables =
    view === "Divisions"
      ? race.divisions
      : [{ label: race.league + " Wild Card", rows: race.wild }];
  return (
    <>
      {!run.classic && (
        <div className="row between">
          <div className="row stat-period">
            {["Divisions", "Wild Card", "Overall"].map((v) => (
              <button
                key={v}
                aria-pressed={view === v}
                onClick={() => setView(v)}
              >
                {v}
              </button>
            ))}
          </div>
          {view !== "Overall" && (
            <div className="row stat-period">
              {run.races.map((r, i) => (
                <button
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
      )}
      {view === "Overall" ? (
        <>
          <p>
            Overall rank uses wins, run differential and a draw.{" "}
            {run.classic
              ? "Top four qualify."
              : "Playoff seeds are decided within each league."}
          </p>
          <Stats
            team={run.team}
            cutoff={run.classic ? 4 : undefined}
            head={["Club", "Rank", "W", "L", "RS", "RA", "Diff"]}
            rows={run.standings.map((c, i) => [
              c.name,
              i + 1,
              c.w,
              c.l,
              c.rs,
              c.ra,
              c.rs - c.ra,
            ])}
          />
        </>
      ) : (
        <>
          <p>
            Division winners take seeds 1–3. The next three clubs earn Wild
            Cards.{" "}
            {view === "Wild Card"
              ? "GB is relative to the last Wild Card spot."
              : "GB is relative to the division leader."}{" "}
            E# estimates the combined losses and rival wins needed for
            elimination, assuming ties stay alive.
          </p>
          {tables.map((t) => (
            <section key={t.label}>
              <h3 className="wide">{t.label}</h3>
              <Stats
                team={run.team}
                cutoff={view === "Wild Card" ? 3 : undefined}
                head={["Club", "W", "L", "GB", "Seed", "E#", "Status"]}
                rows={t.rows.map((c) => [
                  c.name,
                  c.w,
                  c.l,
                  c.gb < 0 ? "+" + -c.gb : c.gb || "—",
                  c.seed || "—",
                  c.elimination ?? "—",
                  c.status,
                ])}
              />
            </section>
          ))}
          <p>
            Ties use head-to-head, division and other same-league records, then
            run differential and a draw.
          </p>
        </>
      )}
    </>
  );
}
