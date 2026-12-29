import type { Split } from "@eras/game";

export function StatControls({
  bat,
  side,
  period,
  historical,
  onSide,
  onHistorical,
}: {
  period: string;
  bat: boolean;
  side: Split;
  historical: boolean;
  onSide: (side: Split) => void;
  onHistorical: (historical: boolean) => void;
}) {
  return (
    <div className="statControls">
      <div className="split" role="group" aria-label="Stats view">
        {["Historical", "Projected " + period].map((label, i) => (
          <button
            key={label}
            aria-pressed={historical === (i === 0)}
            onClick={() => onHistorical(i === 0)}
          >
            {label}
          </button>
        ))}
      </div>
      <select
        aria-label="Opponent handedness"
        value={side ?? ""}
        onChange={(event) => onSide((event.target.value || undefined) as Split)}
      >
        <option value="">Overall</option>
        <option value="R">vs {bat ? "RHP" : "RHB"}</option>
        <option value="L">vs {bat ? "LHP" : "LHB"}</option>
      </select>
    </div>
  );
}
