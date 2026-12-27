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
    <div className="scroll">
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
              className={
                (team === r[0] ? "mine " : "") + (i + 1 === cutoff ? "cut" : "")
              }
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
