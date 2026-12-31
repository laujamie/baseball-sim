import { cn } from "@/lib/utils";
import { segmentButton, segmentGroup } from "@/components/ui/segments";
import type { Platoon } from "./usePlatoon";
import { Copy, WandSparkles } from "lucide-react";

const actionButton =
  "text-[14px] py-1.5 min-h-8 whitespace-nowrap text-blue border-0 bg-transparent inline-flex gap-[5px] items-center px-1.5 hover:bg-[#dce7f7] hover:text-ink";

export function LineupControls({
  plan,
  rated,
  onChange,
}: {
  plan: Platoon;
  rated: boolean;
  onChange?: () => void;
}) {
  if (!plan.ready) return null;
  const { side } = plan;
  const other = side === "R" ? "L" : "R";
  return (
    <div className="flex items-center gap-2 flex-wrap justify-between px-3 py-[9px] [border-bottom:1px_solid_var(--color-rule)] @max-[411px]:px-2.5 @max-[411px]:py-2 @max-[411px]:gap-[3px]">
      <div
        className={cn(
          segmentGroup,
          "@max-[411px]:w-full @max-[411px]:[&_button]:flex-1",
        )}
        role="group"
        aria-label="Opposing starter"
      >
        {(["R", "L"] as const).map((h) => (
          <button
            className={segmentButton}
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
      <div className="flex items-center gap-1 @max-[411px]:w-full @max-[411px]:justify-between">
        <button
          className={actionButton}
          disabled={!rated}
          title="Choose nine eligible starters by projected OPS, speed, and catcher and outfield defense"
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
          className={actionButton}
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
