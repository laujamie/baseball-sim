import { formatStat } from "@/lib/playerStats";
import {
  type Card,
  target,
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
  pinned,
  setPinned,
  action,
  setActiveCard,
  add,
}: {
  data: Data;
  era: Setup["era"];
  rows: Slot[];
  explorer: Explorer;
  focus: (i: number) => void;
  message: string;
  pinned: Card | null;
  setPinned: (c: Card | null) => void;
  action: (c: Card) => string;
  setActiveCard: (c: Card) => void;
  add: (c: Card) => void;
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
  const slot = rows[selectedSlot];
  const direction = sort.dir === 1 ? "ascending" : "descending";
  const arrow = sort.dir === 1 ? " ↑" : " ↓";
  return (
    <section className="explorer">
      <div className="bar">
        <h2>Player explorer</h2>
        <span>{numbers(list.length)} cards</span>
      </div>
      <ExplorerFilters data={data} era={era} explorer={explorer} />
      <div className="feedback" aria-live="polite">
        {slot ? (
          <button onClick={() => focus(-1)}>
            {slot.c ? "Replace " + slot.c.name : "Fill " + slot.pos}{" "}
            <X size={14} />
          </button>
        ) : (
          message ||
          "Select a name to inspect a card, or add it to an open slot."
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
              <th>Roster</th>
            </tr>
          </thead>
          <tbody>
            {list.slice(page * size, (page + 1) * size).map(({ c, values }) => {
              const a = action(c),
                can = a === "Add" || a === "Swap";
              const unavailable = a === "Full" ? "Full" : <Check size={17} />;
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
                      className="add"
                      aria-label={a + " " + c.name}
                      title={
                        can
                          ? a + " at " + rows[target(rows, c, selectedSlot)].pos
                          : a
                      }
                      disabled={!can}
                      onClick={() => add(c)}
                    >
                      {can ? <Plus size={17} /> : unavailable}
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
          No matches. Try another player, club or position.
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
        <p>
          AVG, OBP and SLG are batting average, on-base percentage and slugging.
          OPS adds OBP and SLG. Lower ERA, FIP and WHIP are better. FIP measures
          pitching based on home runs, walks, hit batters and strikeouts. WHIP
          counts walks and hits per inning. K/9, BB/9 and HR/9 are per nine
          innings.
        </p>
        <p>
          PA and BF show the actual sample against the selected side. Pitcher
          split rates use batters faced (BF). K-BB% is strikeout rate minus walk
          rate. S means switch hitter. Projections estimate rates against an
          average opponent in your league. HR/600 is home runs per 600 plate
          appearances.
        </p>
      </details>
    </section>
  );
}
