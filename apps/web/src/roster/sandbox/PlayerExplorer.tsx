import { cn } from "@/lib/utils";
import { DraftBoard } from "./DraftBoard";
import type { RosterAction } from "./Sandbox";
import { formatStat } from "@/lib/playerStats";
import {
  type Card,
  period,
  cardKey,
  type Slot,
  type Setup,
  type Data,
} from "@eras/game";
import { Plus, X, Check } from "lucide-react";
import { ExplorerFilters } from "./ExplorerFilters";
import { role, numbers, signed } from "./format";
import type { Explorer } from "./useExplorer";

const unavailableLabels: Record<string, string> = {
  Full: "Full",
  Loading: "…",
  "Over budget": "Over",
};

const cell =
  "px-2 py-[5px] first:pl-4 last:text-center last:pr-3.5 min-[951px]:max-[1121px]:px-[5px] max-[681px]:px-1.5 max-[681px]:first:pl-2.5 max-[681px]:last:sticky max-[681px]:last:right-0 max-[681px]:last:p-[5px] max-[681px]:last:shadow-[-2px_0_4px_#0c214512]";
const headerCell = cn(
  cell,
  "aria-[sort=ascending]:text-blue aria-[sort=descending]:text-blue max-[681px]:last:bg-ice",
);
const bodyCell = cn(cell, "max-[681px]:last:bg-white");

export function PlayerExplorer({
  data,
  era,
  rows,
  explorer,
  focus,
  message,
  loading,
  budget,
  rolling,
  skip,
  onReroll,
  pinned,
  setPinned,
  action,
  setActiveCard,
}: {
  data: Data;
  era: Setup["era"];
  rows: Slot[];
  explorer: Explorer;
  focus: (i: number) => void;
  message: string;
  loading: boolean;
  budget?: { left: number; max: number };
  rolling: boolean;
  skip: () => void;
  onReroll: () => void;
  pinned: Card | null;
  setPinned: (c: Card | null) => void;
  action: (c: Card) => RosterAction;
  setActiveCard: (c: Card) => void;
}) {
  const {
    fields,
    selectedSlot,
    sort,
    sortBy,
    page,
    setPage,
    list,
    size,
    pages,
  } = explorer;
  const mode = explorer.draftMode;
  const slot = rows[selectedSlot];
  const direction = sort.dir === 1 ? "ascending" : "descending";
  const arrow = sort.dir === 1 ? " ↑" : " ↓";
  return (
    <section
      data-rolling={rolling || undefined}
      className="min-w-0 bg-white rounded-[9px] overflow-hidden [&_tr:hover_td]:bg-[#f2f7ff] @container group/explorer max-[951px]:group-data-team/desk:hidden"
    >
      {mode?.offer ? (
        <DraftBoard
          data={data}
          offer={mode.offer}
          rerolls={mode.rerolls}
          pick={rows.filter((r) => r.c).length + 1}
          budget={budget}
          rolling={rolling}
          skip={skip}
          onReroll={onReroll}
        />
      ) : (
        <div className="flex items-center justify-start px-4 py-3 min-h-16 gap-2.5 max-[951px]:hidden">
          <h2>Player explorer</h2>
          <span className="text-muted text-[14px]">
            {numbers(list.length)} cards
          </span>
        </div>
      )}
      <ExplorerFilters data={data} era={era} explorer={explorer} />
      <div
        className="empty:hidden px-4 py-0 pb-2.5 text-muted text-[14px] min-h-10"
        aria-live="polite"
      >
        {slot ? (
          <button
            className="flex items-center gap-1.5 text-blue border-0 bg-[#e6efff] enabled:hover:bg-highlight enabled:hover:text-blue px-2 py-[1px] text-[14px]"
            onClick={() => focus(-1)}
          >
            {slot.c ? "Replace " + slot.c.name : "Fill " + slot.pos}{" "}
            <X size={14} />
          </button>
        ) : (
          message || (mode && "Pick one player. Draft picks are final.")
        )}
      </div>
      {pinned && (
        <div className="flex items-center justify-between bg-[#fff3bf] text-[14px] px-3.5 py-[5px]">
          Compare with {pinned.name} ({pinned.team}, {period(pinned.source)})
          <button
            className="bg-transparent border-0 enabled:hover:bg-highlight enabled:hover:text-blue grid p-[5px]"
            aria-label="Stop comparing"
            onClick={() => setPinned(null)}
          >
            <X size={16} />
          </button>
        </div>
      )}
      {loading && (
        <p className="px-4 pb-2.5 text-[14px] text-muted" role="status">
          Loading player ratings…
        </p>
      )}
      <div className="overflow-auto">
        <table className="text-[14px]">
          <thead>
            <tr>
              {["Player", ...fields].map((f) => (
                <th
                  className={headerCell}
                  key={f}
                  aria-sort={f === sort.field ? direction : "none"}
                >
                  <button
                    className="border-0 bg-transparent enabled:hover:bg-highlight enabled:hover:text-blue py-1 px-0 text-left text-[13px] whitespace-nowrap"
                    onClick={() => sortBy(f)}
                  >
                    {f}
                    {sort.field === f ? arrow : ""}
                  </button>
                </th>
              ))}
              <th className={headerCell}>{mode ? "Draft" : "Team"}</th>
            </tr>
          </thead>
          <tbody>
            {list
              .slice(page * size, (page + 1) * size)
              .map(({ c, values, glove }) => {
                const { label, position, apply } = action(c);
                const unavailable = unavailableLabels[label] ?? (
                  <Check size={17} />
                );
                return (
                  <tr key={cardKey(c)}>
                    <td className={bodyCell}>
                      <button
                        className="border-0 bg-transparent enabled:hover:bg-highlight enabled:hover:text-blue px-0 py-1 text-left text-[16px] min-[951px]:max-[1121px]:text-[14px] max-[681px]:text-[14px]"
                        onClick={() => setActiveCard(c)}
                      >
                        {c.name}
                        <small className="block text-[12px] font-medium mt-[1px]">
                          {c.team} / {period(c.source)} / {role(c)}
                          {glove !== undefined && (
                            <span className="block text-muted">
                              Catching {signed(glove)} runs
                            </span>
                          )}
                        </small>
                      </button>
                    </td>
                    {fields.map((f) => (
                      <td
                        key={f}
                        className={cn(
                          bodyCell,
                          f === sort.field && "font-bold text-blue",
                        )}
                      >
                        {f === "Cost" ? (
                          <span className="inline-block min-w-6.5 px-1.5 py-0.5 rounded-[5px] bg-gold text-ink text-center text-[15px] font-bold">
                            {values[f]}
                          </span>
                        ) : (
                          formatStat(f, values[f])
                        )}
                      </td>
                    ))}
                    <td className={bodyCell}>
                      <button
                        className={cn(
                          "border-0 bg-[#e5eeff] enabled:hover:bg-highlight enabled:hover:text-blue text-blue inline-grid place-content-center w-8.5 h-8.5 p-0 text-[12px] disabled:opacity-80 disabled:bg-[#eff4f6] disabled:text-[#536d75]",
                          mode && "inline-flex items-center w-13.5 gap-0.5",
                        )}
                        aria-label={
                          label +
                          " " +
                          c.name +
                          (mode && position ? " at " + position : "")
                        }
                        title={apply ? label + " at " + position : label}
                        disabled={!apply}
                        onClick={apply}
                      >
                        {apply ? (
                          <>
                            <Plus size={17} />
                            {mode && position}
                          </>
                        ) : (
                          unavailable
                        )}
                      </button>
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
      {!list.length && (
        <p className="p-[15px] text-[14px] m-0">
          {mode ? (
            <>
              No eligible players match.{" "}
              <button onClick={explorer.clear}>Show available players</button>
            </>
          ) : (
            "No matches. Try another player, club or position."
          )}
        </p>
      )}
      <div className="flex items-center justify-between px-[15px] py-3 text-[14px]">
        <button
          className="px-[11px] py-[7px]"
          disabled={!page}
          onClick={() => setPage(page - 1)}
        >
          Previous
        </button>
        {page + 1} / {pages}
        <button
          className="px-[11px] py-[7px]"
          disabled={page + 1 >= pages}
          onClick={() => setPage(page + 1)}
        >
          Next
        </button>
      </div>
      <details className="p-[15px] text-[14px] m-0">
        <summary>How to read the numbers</summary>
        <ul className="mt-2 pl-[1.25em] list-disc leading-[1.5]">
          {budget && (
            <li>
              <strong>Cost</strong> — Budget points, from 1 to 5. Ranks each
              player’s projection in your league against every hitter, starter
              or reliever in the game.
            </li>
          )}
          <li>
            <strong>AVG</strong> — Batting average
          </li>
          <li>
            <strong>OBP</strong> — On-base percentage
          </li>
          <li>
            <strong>SLG</strong> — Slugging percentage
          </li>
          <li>
            <strong>OPS</strong> — OBP + SLG
          </li>
          <li>
            <strong>HR/600</strong> — Home runs per 600 plate appearances
          </li>
          <li>
            <strong>S</strong> — Switch hitter
          </li>
          <li>
            <strong>Catching</strong> — Runs saved over 130 starts compared with
            an average catcher
          </li>
          <li>
            <strong>ERA</strong> — Earned runs per nine innings. Lower is
            better.
          </li>
          <li>
            <strong>FIP</strong> — Estimates ERA from home runs, walks, hit
            batters and strikeouts. Lower is better.
          </li>
          <li>
            <strong>WHIP</strong> — Walks and hits per inning. Lower is better.
          </li>
          <li>
            <strong>K/9, BB/9, HR/9</strong> — Strikeouts, walks and home runs
            per nine innings
          </li>
          <li>
            <strong>K-BB%</strong> — Strikeout rate minus walk rate
          </li>
          <li>
            <strong>PA, BF</strong> — Actual plate appearances and batters faced
            against the selected side. Pitcher split rates use BF.
          </li>
          <li>
            <strong>Projections</strong> — Expected rates against an average
            opponent in your league
          </li>
        </ul>
      </details>
    </section>
  );
}
