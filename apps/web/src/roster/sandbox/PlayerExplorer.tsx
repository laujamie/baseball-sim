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
import { role, numbers } from "./format";
import type { Explorer } from "./useExplorer";

export function PlayerExplorer({
  data,
  era,
  rows,
  explorer,
  focus,
  message,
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
    <section className={rolling ? "explorer rolling" : "explorer"}>
      {mode?.offer ? (
        <DraftBoard
          data={data}
          offer={mode.offer}
          rerolls={mode.rerolls}
          pick={rows.filter((r) => r.c).length + 1}
          rolling={rolling}
          skip={skip}
          onReroll={onReroll}
        />
      ) : (
        <div className="bar">
          <h2>Player explorer</h2>
          <span>{numbers(list.length)} cards</span>
        </div>
      )}
      <ExplorerFilters data={data} era={era} explorer={explorer} />
      <div className="feedback" aria-live="polite">
        {slot ? (
          <button onClick={() => focus(-1)}>
            {slot.c ? "Replace " + slot.c.name : "Fill " + slot.pos}{" "}
            <X size={14} />
          </button>
        ) : (
          message || (mode && "Pick one player. Draft picks are final.")
        )}
      </div>
      {pinned && (
        <div className="pinned">
          Compare with {pinned.name} ({pinned.team}, {period(pinned.source)})
          <button aria-label="Stop comparing" onClick={() => setPinned(null)}>
            <X size={16} />
          </button>
        </div>
      )}
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {["Player", ...fields].map((f) => (
                <th key={f} aria-sort={f === sort.field ? direction : "none"}>
                  <button onClick={() => sortBy(f)}>
                    {f}
                    {sort.field === f ? arrow : ""}
                  </button>
                </th>
              ))}
              <th>{mode ? "Draft" : "Team"}</th>
            </tr>
          </thead>
          <tbody>
            {list.slice(page * size, (page + 1) * size).map(({ c, values }) => {
              const { label, position, apply } = action(c);
              const unavailable =
                label === "Full" ? "Full" : <Check size={17} />;
              return (
                <tr key={cardKey(c)}>
                  <td>
                    <button className="who" onClick={() => setActiveCard(c)}>
                      {c.name}
                      <small>
                        {c.team} / {period(c.source)} / {role(c)}
                      </small>
                    </button>
                  </td>
                  {fields.map((f) => (
                    <td key={f} className={f === sort.field ? "ranked" : ""}>
                      {formatStat(f, values[f])}
                    </td>
                  ))}
                  <td>
                    <button
                      className={mode ? "add draftPick" : "add"}
                      aria-label={
                        label + " " + c.name + (mode ? " at " + position : "")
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
        <p className="empty">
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
      <div className="pages">
        <button disabled={!page} onClick={() => setPage(page - 1)}>
          Previous
        </button>
        {page + 1} / {pages}
        <button disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>
          Next
        </button>
      </div>
      <details>
        <summary>How to read the numbers</summary>
        <ul>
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
