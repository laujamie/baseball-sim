import { cn } from "@/lib/utils";
import { segmentButton, segmentGroup } from "@/components/ui/segments";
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
    <div className="flex items-center gap-2 flex-wrap justify-between @max-[621px]:order-3 @max-[621px]:w-full">
      <div
        className={cn(
          segmentGroup,
          "@max-[621px]:[&_button]:px-[7px] @max-[621px]:[&_button]:text-[13px] max-[481px]:[&_button]:text-[13px] max-[481px]:[&_button]:px-1.5",
        )}
        role="group"
        aria-label="Stats view"
      >
        {["Historical", "Projected " + period].map((label, i) => (
          <button
            className={segmentButton}
            key={label}
            aria-pressed={historical === (i === 0)}
            onClick={() => onHistorical(i === 0)}
          >
            {label}
          </button>
        ))}
      </div>
      <select
        className="text-[14px] px-2.5 py-1.5 min-h-8 whitespace-nowrap h-9.5 @max-[621px]:px-[7px] @max-[621px]:text-[13px] max-[481px]:text-[13px] max-[481px]:px-1.5"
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
