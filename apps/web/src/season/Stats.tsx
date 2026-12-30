import { cn } from "@/lib/utils";
export function Stats({
  head,
  rows,
  team,
  cutoff,
}: {
  head: string[];
  rows: (string | number)[][];
  team?: string;
  cutoff?: number;
}) {
  return (
    <div className="overflow-auto mt-3">
      <table>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr
              key={i}
              className={cn(
                team === r[0] && "bg-[#fff1bb] font-bold",
                i + 1 === cutoff &&
                  "[&_td]:[border-bottom:2px_dashed_var(--color-blue)]",
              )}
            >
              {r.map((x, j) => (
                <td key={j}>{x}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
