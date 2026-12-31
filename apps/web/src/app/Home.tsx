import { primaryButton } from "@/components/ui/button";
import { segmentButton, segmentGroup } from "@/components/ui/segments";
import { useEffect, useRef, useState } from "react";
import { smallMarketBudget, period, type Data, type Setup } from "@eras/game";
import { Star, Play } from "lucide-react";
import { Guide } from "./Header";
import { ballpark } from "./park";

const modes = {
  draft: {
    label: "Draft",
    description:
      "Draft a manager, then 26 players. Three rerolls total, including one optional manager reroll.",
  },
  smallMarket: {
    label: "Small Market",
    description: `Players cost 1–5 points. Build all 26 spots with ${smallMarketBudget} points and three rerolls.`,
  },
  sandbox: {
    label: "Sandbox",
    description: "Build your roster freely across all eras.",
  },
};
export type RosterMode = keyof typeof modes;

export function Home({
  data,
  era: savedEra,
  teamName,
  saved,
  recovery,
  resume,
  choose,
}: {
  data: Data;
  era: Setup["era"];
  teamName: string;
  saved?: "season" | "draft" | "roster";
  recovery: boolean;
  resume: () => void;
  choose: (era: Setup["era"], mode: RosterMode) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => ballpark(canvas.current!), []);
  const [mode, setMode] = useState<RosterMode>("draft");
  return (
    <main className="relative w-full h-[max(740px,100svh)] overflow-hidden bg-[#4694dd] text-center [container-type:size] [&_#help]:absolute [&_#help]:z-1 [&_#help]:right-[3%] [&_#help]:top-5.5 [&_#help]:border-[#ffffff99] [&_#help]:bg-[#103c87] [&_#help:hover]:bg-white [&_#help:hover]:text-blue [&_:focus-visible]:outline-white max-[681px]:[&_#help]:top-3">
      <canvas
        className="absolute h-full w-[max(100%,145cqh)] left-1/2 top-0 [transform:translateX(-50%)] [image-rendering:pixelated]"
        ref={canvas}
        width="400"
        height="200"
        aria-hidden
      />
      <Guide />
      <div className="absolute inset-[0_0_23%] flex flex-col items-center justify-center px-3 py-7 pb-0 gap-[1.2cqh] max-[681px]:pt-12.5 max-[681px]:bottom-[10%]">
        <h1 className="max-w-none text-[#fffef4] text-[length:min(15cqh,14vw)] tracking-[0.005em] leading-none uppercase [-webkit-text-stroke:0.07em_#0c285b] [paint-order:stroke_fill] [text-shadow:0_0.055em_#0c285b,0_0.085em_#ffd451] [transform:rotate(-4deg)] mb-[2cqh] max-[681px]:text-[15vw]">
          Baseball Eras
        </h1>

        {recovery ? (
          <button className={primaryButton} onClick={resume}>
            Recover saved game
          </button>
        ) : (
          <>
            {saved && (
              <button
                className="flex items-center gap-2 bg-ink text-white px-4.5 py-[9px] [border:2px_solid_white] wrap-anywhere hover:text-ink hover:bg-gold"
                onClick={resume}
              >
                <Play size={16} fill="currentColor" />
                Continue {saved} · {teamName} ({period(savedEra.d)})
              </button>
            )}
            <div className={segmentGroup} role="group" aria-label="Roster mode">
              {(Object.keys(modes) as RosterMode[]).map((id) => (
                <button
                  className={segmentButton}
                  key={id}
                  aria-pressed={mode === id}
                  onClick={() => setMode(id)}
                >
                  {modes[id].label}
                </button>
              ))}
            </div>
            <p className="text-[#082754] text-[length:clamp(17px,2.35cqh,23px)] max-w-[39ch] leading-[1.25] text-balance font-bold max-[681px]:max-w-[32ch]">
              {modes[mode].description}
            </p>
            <h2
              className="text-[#0c285b] text-[length:clamp(24px,3.5cqh,36px)] mt-[1cqh]"
              id="choose"
            >
              {saved === "season"
                ? "New season? Choose an era"
                : "Choose your opponents’ era"}
            </h2>
            <div
              className="grid grid-cols-[repeat(7,1fr)] gap-[min(1.5vw,14px)] [filter:drop-shadow(0_4px_0_#102c57)] [&_button:focus-visible_span]:shadow-[inset_0_0_0_4px_var(--color-gold)] max-[681px]:grid-cols-[repeat(3,1fr)] max-[681px]:gap-[9px]"
              role="group"
              aria-labelledby="choose"
            >
              {data.windows.toReversed().map((era) => (
                <button
                  className="[--cloth:#164ab3] [--cut:polygon(0_0,100%_0,100%_100%,50%_85%,0_100%)] [clip-path:var(--cut)] w-[min(12vw,15cqh,144px)] h-[min(10cqh,95px)] p-[3px] border-0 bg-[#fffef4] rounded-[3px] nth-[3n+2]:[--cloth:#bc303c] hover:-translate-y-[5px] focus-visible:-translate-y-[5px] hover:bg-gold focus-visible:bg-gold nth-[3n]:[--cloth:#07665f] max-[681px]:h-[6.5cqh] max-[681px]:w-[min(28vw,125px)]"
                  key={era.d}
                  onClick={() => choose(era, mode)}
                >
                  <span className="flex flex-col items-center justify-center gap-[0.45cqh] h-full pb-[10%] bg-[var(--cloth)] [clip-path:var(--cut)] text-white headline text-[length:min(2.75vw,3.3cqh,32px)] max-[681px]:text-[length:min(6vw,24px)] max-[681px]:pb-[6%]">
                    <Star
                      className="text-gold max-[681px]:hidden"
                      size={18}
                      fill="currentColor"
                      aria-hidden
                    />
                    {period(era.d)}
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
