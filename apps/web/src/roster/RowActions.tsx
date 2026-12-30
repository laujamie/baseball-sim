import { ChevronUp, ChevronDown } from "lucide-react";
import { fits, lineupSize, type Slot } from "@eras/game";

function StartHitter<T extends Slot>({
  rows,
  index,
  update,
}: {
  rows: T[];
  index: number;
  update: (rows: T[]) => void;
}) {
  const hitter = rows[index].c;
  if (!hitter) return null;
  return (
    <select
      className="flex-none w-15 px-0.5 py-1.5 text-[13px] text-blue"
      aria-label={"Start " + hitter.name + " in place of"}
      value=""
      onChange={(event) => {
        const slot = Number(event.target.value);
        const next = rows.slice();
        next[slot] = { ...rows[slot], c: hitter };
        next[index] = { ...rows[index], c: rows[slot].c };
        update(next);
      }}
    >
      <option value="" disabled>
        Start
      </option>
      {rows.slice(0, lineupSize).map(
        ({ pos, c }, i) =>
          fits(hitter, pos) && (
            <option key={i} value={i}>
              {pos} · {c?.name ?? "Open slot"}
            </option>
          ),
      )}
    </select>
  );
}

export function RowActions<T extends Slot>({
  rows,
  index,
  start,
  end,
  update,
}: {
  rows: T[];
  index: number;
  start: number;
  end: number;
  update: (next: T[]) => void;
}) {
  const { pos, c } = rows[index];
  if (!c) return null;
  if (pos === "BN")
    return <StartHitter rows={rows} index={index} update={update} />;
  function move(dest: number) {
    const next = rows.slice();
    [next[index], next[dest]] = [next[dest], next[index]];
    update(next);
  }
  return (
    <div className="flex flex-none">
      {[ChevronUp, ChevronDown].map((Icon, k) => {
        const dest = index + (k ? 1 : -1);
        return (
          <button
            key={k}
            className="border-0 bg-transparent enabled:hover:bg-highlight enabled:hover:text-blue grid place-items-center w-[29px] h-8.5 px-0 py-1 text-[#45618a]"
            disabled={dest < start || dest >= end}
            aria-label={"Move " + c.name + (k ? " down" : " up")}
            data-move={index + "," + dest}
            onClick={() => move(dest)}
          >
            <Icon size={16} />
          </button>
        );
      })}
    </div>
  );
}
