export function Stats({
  head,
  rows,
  team,
}: {
  head: string[];
  rows: (string | number)[][];
  team?: string;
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
                (team === r[0] ? "mine " : "") + (team && i === 3 ? "cut" : "")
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
