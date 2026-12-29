import type { Platoon } from "./usePlatoon";
import { Copy, WandSparkles } from "lucide-react";

export function LineupControls({
  plan,
  onChange,
}: {
  plan: Platoon;
  onChange?: () => void;
}) {
  if (!plan.ready) return null;
  const { side } = plan;
  const other = side === "R" ? "L" : "R";
  return (
    <div className="lineupControls">
      <div className="split" role="group" aria-label="Opposing starter">
        {(["R", "L"] as const).map((h) => (
          <button
            key={h}
            aria-pressed={side === h}
            onClick={() => {
              plan.select(h);
              onChange?.();
            }}
          >
            vs {h}HP
          </button>
        ))}
      </div>
      <div className="lineupActions">
        <button
          title="Choose nine eligible starters by projected OPS"
          aria-label={"Optimize vs " + side + "HP"}
          onClick={() => {
            plan.optimize();
            onChange?.();
          }}
        >
          <WandSparkles size={14} />
          Optimize
        </button>
        <button
          title={"Replace this order with the one vs " + other + "HP"}
          onClick={() => {
            plan.copy();
            onChange?.();
          }}
        >
          <Copy size={14} />
          Copy from {other}HP
        </button>
      </div>
    </div>
  );
}
