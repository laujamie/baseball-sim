import { cn } from "@/lib/utils";
import { seasonCode } from "@eras/data";
import {
  period as formatPeriod,
  type Setup,
  type SeasonSnapshot,
} from "@eras/game";
import { useEffect, useRef } from "react";
import { ballpark } from "./park.ts";

export function Banner({
  game,
  run,
  teamName,
}: {
  teamName: string;
  game: Setup;
  run?: SeasonSnapshot;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const code = run?.team ?? seasonCode(game.team, game.era.draws.at(-1)!);
  useEffect(() => ballpark(canvas.current!, code), [code]);
  const us = run?.record;
  const period = formatPeriod(game.era.d);
  function subtitle() {
    if (run) {
      const opponents = game.hard
        ? run.year + " league · All-decade opponents"
        : run.year + " opponents";
      return period + " / " + opponents;
    }
    return (
      period + (game.hard ? " · All-decade opponents" : " · Single season")
    );
  }
  return (
    <section
      className={cn(
        "relative overflow-hidden bg-[#144298] rounded-t-[10px] text-white",
        run
          ? "mt-5.5 h-[clamp(166px,17vw,208px)] max-[601px]:mt-3 max-[601px]:h-[142px]"
          : "min-h-[145px] mt-[15px] h-auto max-[681px]:min-h-[110px] max-[681px]:mt-[9px]",
      )}
    >
      <canvas
        className="absolute right-0 w-[78%] h-full [image-rendering:pixelated] max-[601px]:w-[108%] max-[601px]:right-[-15%]"
        ref={canvas}
        width={400}
        height={96}
        aria-hidden
      />
      <div
        className={cn(
          "absolute inset-[0_auto_0_0] w-[53%] px-[8%] pl-[3.3%] flex flex-col justify-center gap-3 [clip-path:polygon(0_0,100%_0,83%_100%,0_100%)] [background:linear-gradient(115deg,#0b3488,#1655c8)] after:absolute after:inset-0 after:[clip-path:polygon(94%_0,100%_0,83%_100%,77%_100%,77%_97%,93%_3%)] after:bg-[#ffffff26] max-[901px]:w-[59%] max-[601px]:w-[58%] max-[601px]:gap-[7px] max-[601px]:pr-[8%]",
          !run && "relative min-h-[inherit] py-4",
        )}
      >
        <h1
          className={cn(
            "tracking-[-0.015em] wrap-anywhere [text-shadow:2px_3px_#092e7c]",
            run
              ? "text-[length:clamp(38px,5.2vw,68px)] max-w-[12ch] max-[601px]:text-[length:clamp(24px,7.6vw,39px)] min-[480px]:max-[601px]:text-[34px]"
              : "text-[48px] max-w-[17ch] max-[951px]:text-[36px] max-[681px]:text-[length:clamp(21px,6vw,32px)]",
            "leading-[0.93]",
          )}
        >
          {teamName}
        </h1>
        <div className="text-[16px] font-bold text-[#dcecff] max-[901px]:text-[14px] max-[601px]:text-[12px]">
          {subtitle()}
        </div>
      </div>
      {us && (
        <strong className="absolute right-[3%] bottom-[10%] bg-ink text-gold headline text-[40px] px-4 py-[5px] max-[601px]:text-[24px] max-[601px]:px-2 max-[601px]:py-1">
          {us.w}–{us.l}
        </strong>
      )}
    </section>
  );
}
