import { clubLabel } from "@eras/data";
import { RowActions } from "../RowActions";
import { LineupControls } from "../LineupControls";
import { Hand } from "../Hand";
import type { Platoon } from "../usePlatoon";
import { formatStat } from "@/lib/playerStats";
import {
  cardStats,
  slotLabel,
  lineupSize,
  benchStart,
  bullpenStart,
  rosterSize,
  period,
  empty,
  autofill,
  order,
  type Slot,
  type Card,
  type Setup,
} from "@eras/game";
import { X } from "lucide-react";
const groups = [
  ["Batting order", 0, lineupSize],
  ["Bench", benchStart, rosterSize],
  ["Rotation", lineupSize, bullpenStart],
  ["Bullpen", bullpenStart, benchStart],
] as const;

export function Lineup({
  plan,
  inspect,
  onOrderChange,
  game,
  count,
  selectedSlot,
  focus,
  update,
  clear,
}: {
  plan: Platoon;
  inspect: (c: Card) => void;
  onOrderChange: () => void;
  game: Setup;
  count: number;
  selectedSlot: number;
  focus: (i: number) => void;
  update: (rows: Slot[], message: string) => void;
  clear: () => void;
}) {
  const { rows } = plan;
  const side = plan.ready ? plan.side : undefined;
  return (
    <section className="lineup">
      <div className="bar">
        <h2>My team</h2>
        <span>
          {count} / {rosterSize}
        </span>
        {!game.draftMode && !plan.ready && (
          <button
            onClick={() => {
              update(
                autofill(rows, game.era, game.team),
                "Open spots filled from your league era.",
              );
            }}
          >
            Fill open slots
          </button>
        )}
      </div>
      {groups.map(([title, start, end]) => (
        <div key={title}>
          <h3>
            {title}{" "}
            <small>
              {rows.slice(start, end).filter((r) => r.c).length}/{end - start}
            </small>
            {!start && rows.slice(0, lineupSize).some((r) => r.c) && (
              <button
                className="link"

                title="Order by hits, walks and total bases per 100 plate appearances"
                onClick={() => {
                  update(
                    order(rows, game.era, side),
                    "Ordered by hitting rates",
                  );
                }}
              >
                Auto-order
              </button>
            )}
          </h3>
          {!start && <LineupControls plan={plan} onChange={onOrderChange} />}
          {rows.slice(start, end).map(({ pos, c }, j) => {
            const i = j + start;
            const metric = c?.role === "bat" ? "OPS" : "FIP";
            return (
              <div
                key={i}
                className={"slot " + (selectedSlot === i ? "chosen" : "")}
              >
                <span>{j + 1}</span>
                <b>{slotLabel(i, pos)}</b>
                <button
                  className="who"
                  aria-label={c ? undefined : "Add " + slotLabel(i, pos)}
                  data-slot-index={i}
                  onClick={() => (game.draftMode && c ? inspect(c) : focus(i))}
                >
                  {c ? (
                    <>
                      {c.name} <Hand card={c} />
                      <small>
                        {pos === "BN" &&
                          c.role === "bat" &&
                          (c.positions.join("/") || "DH") + " · "}
                        {c.team} / {period(c.source)} ·{" "}
                        {formatStat(
                          metric,
                          cardStats(
                            c,
                            game.era,
                            false,
                            c.role === "bat" ? side : undefined,
                          )[metric],
                        )}{" "}
                        {metric}
                      </small>
                    </>
                  ) : (
                    <>+ Add player</>
                  )}
                </button>
                {c && (
                  <>
                    <RowActions
                      rows={rows}
                      index={i}
                      start={start}
                      end={end}
                      update={(next) => update(next, "")}
                    />
                    {!game.draftMode && (
                      <button
                        aria-label={"Remove " + c.name}
                        onClick={() => {
                          update(
                            rows.map((r, k) =>
                              i === k ? { pos, c: null } : r,
                            ),
                            c.name + " removed",
                          );
                        }}
                      >
                        <X size={15} />
                      </button>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      ))}
      <details>
        <summary>How lineups work</summary>
        <p>
          When the home team’s rules call for pitchers to bat, your pitcher hits
          ninth. Your DH joins the bench and can pinch-hit.
        </p>
        {game.draftMode ? (
          <p>
            Drafted players stay on your team. Select an open slot to filter the
            draw, or select a player to review their stats. You can change the
            order and promote eligible bench players.
          </p>
        ) : (
          <>
            <p>
              Fill open slots keeps your picks and prefers players from the{" "}
              {clubLabel(game.team, game.era)} franchise.
            </p>
            <p>
              Fill all 26 slots to set separate batting orders. Removing a
              player resets both orders. Swap players to keep eligible lineups.
            </p>
          </>
        )}
      </details>
      {!game.draftMode && count > 0 && (
        <button
          className="clearRoster"

          onClick={() => {
            if (confirm("Clear your roster?")) {
              update(empty(), "Roster cleared");
              clear();
            }
          }}
        >
          Clear roster
        </button>
      )}
    </section>
  );
}
