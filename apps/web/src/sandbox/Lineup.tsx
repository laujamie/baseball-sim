import { StartHitter } from "../StartHitter";
import { formatStat } from "../playerStats";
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
import { ChevronUp, ChevronDown, X } from "lucide-react";
const groups = [
  ["Batting order", 0, lineupSize],
  ["Bench", benchStart, rosterSize],
  ["Rotation", lineupSize, bullpenStart],
  ["Bullpen", bullpenStart, benchStart],
] as const;

export function Lineup({
  game,
  rows,
  count,
  selectedSlot,
  focus,
  update,
  clear,
}: {
  game: Setup;
  rows: Slot[];
  count: number;
  selectedSlot: number;
  focus: (i: number) => void;
  update: (rows: Slot[], message: string) => void;
  clear: () => void;
}) {
  function move(i: number, j: number) {
    const next = rows.slice();
    [next[i], next[j]] = [next[j], next[i]];

    update(next, "");
  }
  return (
    <section className="lineup">
      <div className="bar">
        <h2>My team</h2>
        <span>
          {count} / {rosterSize}
        </span>
      </div>
      <div className="rosterActions">
        <button
          disabled={count === rosterSize}
          onClick={() => {
            update(
              autofill(rows, game.era, game.team),
              "Open spots filled from your league era.",
            );
          }}
        >
          Fill open slots
        </button>
        <button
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
      </div>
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
                  update(order(rows, game.era), "Ordered by hitting rates");
                }}
              >
                Auto-order
              </button>
            )}
          </h3>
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
                      {c.name}
                      <small>
                        {pos === "BN" &&
                          c.role === "bat" &&
                          (c.positions.join("/") || "DH") + " · "}
                        {c.team} / {period(c.source)} ·{" "}
                        {formatStat(metric, cardStats(c, game.era)[metric])}{" "}
                        {metric}
                      </small>
                    </>
                  ) : (
                    <>+ Add {pos === "BN" ? "bench hitter" : pos}</>
                  )}
                </button>
                {c && (
                  <>
                    {pos === "BN" ? (
                      <StartHitter
                        rows={rows}
                        index={i}
                        update={(next) => update(next, "")}
                      />
                    ) : (
                      [ChevronUp, ChevronDown].map((Icon, k) => (
                        <button
                          key={k}
                          disabled={k ? i === end - 1 : i === start}
                          aria-label={"Move " + c.name + (k ? " down" : " up")}
                          onClick={() => move(i, i + (k ? 1 : -1))}
                        >
                          <Icon size={16} />
                        </button>
                      ))
                    )}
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
        team uses {game.team} in the standings.
      </p>
    </section>
  );
}
