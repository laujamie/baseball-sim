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
  onOrderChange,
  game,
  count,
  selectedSlot,
  focus,
  update,
  clear,
}: {
  plan: Platoon;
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
        <button
          className="clearRoster"
          disabled={!count}
          onClick={() => {
            if (confirm("Clear your sandbox roster?")) {
              update(empty(), "Roster cleared");
              clear();
            }
          }}
        >
          Clear
        </button>
        <span>
          {count} / {rosterSize}
        </span>
      </div>
      {!plan.ready && (
        <div className="rosterActions">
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
          <small>Fill all slots for separate lineups</small>
        </div>
      )}
      {groups.map(([title, start, end]) => (
        <div key={title}>
          <h3>
            {title}{" "}
            <small>
              {rows.slice(start, end).filter((r) => r.c).length}/{end - start}
            </small>
            {!start && (
              <button
                className="link"
                disabled={!rows.slice(0, lineupSize).some((r) => r.c)}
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
                  data-slot-index={i}
                  onClick={() => focus(i)}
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
                    <>+ Add {pos === "BN" ? "bench hitter" : pos}</>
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
                    <button
                      aria-label={"Remove " + c.name}
                      onClick={() => {
                        update(
                          rows.map((r, k) => (i === k ? { pos, c: null } : r)),
                          c.name + " removed",
                        );
                      }}
                    >
                      <X size={15} />
                    </button>
                  </>
                )}
              </div>
            );
          })}
        </div>
      ))}
      <p>
        Fill open slots keeps your picks and prefers {game.team} players. Your
        team uses {game.team} in the standings. Removing a card resets separate
        batting orders. Use Replace to keep both when eligible.
      </p>
    </section>
  );
}
