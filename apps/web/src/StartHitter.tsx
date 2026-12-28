import { fits, lineupSize, type Slot } from "@eras/game";

export function StartHitter<T extends Slot>({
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
      className="startHitter"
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
