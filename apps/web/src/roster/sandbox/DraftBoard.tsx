import { teams, cardTeam } from "@eras/data";
import { period, rosterSize, type Data, type DraftMode } from "@eras/game";
import { RotateCw } from "lucide-react";

const drawButton =
  "flex items-center justify-center gap-[5px] w-[134px] h-9.5 p-0 bg-gold text-ink border-0 shadow-[0_3px_#be820d] disabled:bg-[#203f6d] disabled:shadow-none disabled:text-[#d4e7ff] disabled:opacity-100 focus-visible:outline-white";

// Cosmetic reels always land on the offer already saved by the game.
function reel<T>(options: T[], result: T, stride: number) {
  const end = options.indexOf(result);
  return Array.from({ length: 9 }, (_, i) =>
    options.at((end + (i - 8) * stride) % options.length)!,
  );
}

function Pennant({ code }: { code: string }) {
  return (
    <svg
      className="w-full max-w-[108px] text-[#bf303d] [transform:rotate(-7deg)]"
      viewBox="0 0 102 98"
      aria-hidden="true"
    >
      <path fill="#9ebddd" d="M8 9h5v87H8z" />
      <circle cx="10.5" cy="7" r="5" fill="#ffd451" />
      <g className="origin-[13px_45px] motion-safe:group-data-rolling/explorer:animate-raise-flag">
        <path fill="#fffef4" d="M13 13h86L82 45l17 32H13z" />
        <path fill="currentColor" d="M18 17h74L77 45l15 28H18z" />
        <path
          fill="#ffd451"
          d="m47 21 2 4 5 1-4 3 1 5-4-3-4 3 1-5-4-3 5-1zM33 62h28v3H33z"
        />
        <text
          className="headline"
          x="47"
          y="57"
          textAnchor="middle"
          fill="white"
        >
          {code}
        </text>
      </g>
    </svg>
  );
}

export function DraftBoard({
  data,
  offer,
  pick,
  rerolls,
  budget,
  rolling,
  skip,
  onReroll,
}: {
  data: Data;
  offer: NonNullable<DraftMode["offer"]>;
  pick: number;
  rerolls: number;
  budget?: { left: number; max: number };
  rolling: boolean;
  skip: () => void;
  onReroll: () => void;
}) {
  const { team, source } = offer;
  const clubName = cardTeam({
    team,
    years: data.windows
      .find((w) => w.d === source)!
      .pool.find((c) => c.team === team)!
      .years.slice(-1),
  });
  const clubs = rolling ? reel(Object.keys(teams), team, 7) : [team];
  const eras = rolling
    ? reel(
        data.windows.map((w) => w.d),
        source,
        1,
      )
    : [source];
  return (
    <div
      data-draw=""
      className="relative grid grid-cols-[15%_minmax(0,1fr)_auto] items-center gap-[3%] overflow-hidden bg-[#102c57] text-[#fffef4] px-[4%] py-[15px] mb-3.5 [border-bottom:4px_solid_#071a38] before:absolute before:inset-[4px_0_auto] before:h-1.5 before:marquee-lights after:absolute after:inset-[auto_0_4px] after:h-1.5 after:marquee-lights @max-[566px]:grid-cols-[21%_minmax(0,1fr)] @max-[566px]:gap-x-[4%] @max-[566px]:gap-y-1.5 @max-[566px]:py-[16px_20px] group-data-rolling/explorer:[&~*]:invisible motion-safe:group-data-rolling/explorer:before:animate-chase-lights motion-safe:group-data-rolling/explorer:after:animate-chase-lights"
    >
      <Pennant code={team} />
      <div className="min-w-0 headline">
        <h2 className="sr-only" aria-live="polite">
          {rolling
            ? "Drawing a team and era…"
            : clubName + ", " + period(source)}
        </h2>
        <div
          className="h-[1.2em] overflow-hidden text-[length:clamp(22px,4.7cqw,40px)] @max-[566px]:text-[6.5cqw]"
          aria-hidden="true"
        >
          <div className="motion-safe:group-data-rolling/explorer:animate-roll-clubs">
            {clubs.map((code, i) => (
              <span
                className="flex items-center h-[1.2em] whitespace-nowrap"
                key={i}
              >
                {code === team ? clubName : teams[code]}
              </span>
            ))}
          </div>
        </div>
        <div
          className="h-[1.2em] overflow-hidden text-[length:clamp(20px,3.7cqw,32px)] text-gold"
          aria-hidden="true"
        >
          <div className="motion-safe:group-data-rolling/explorer:animate-roll-eras">
            {eras.map((era, i) => (
              <span
                className="flex items-center h-[1.2em] whitespace-nowrap"
                key={i}
              >
                {period(era)}
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="grid gap-[7px] justify-items-center text-[15px] @max-[566px]:col-span-full @max-[566px]:flex @max-[566px]:justify-between">
        <strong>
          Pick {pick} of {rosterSize}
        </strong>
        {budget && (
          <span className="text-center leading-tight">
            <strong className="text-gold">{budget.left} points left</strong>
            <small className="block text-[13px]">
              Spend up to {Math.min(5, budget.max)} on this pick
            </small>
          </span>
        )}
        {rolling ? (
          <button className={drawButton} key="skip" onClick={skip}>
            Skip roll
          </button>
        ) : (
          <button
            className={drawButton}
            key="reroll"
            disabled={!rerolls}
            onClick={onReroll}
          >
            {rerolls > 0 && <RotateCw size={15} aria-hidden />}
            {rerolls ? "Reroll (" + rerolls + " left)" : "No rerolls left"}
          </button>
        )}
      </div>
      {rolling && (
        <svg
          className="absolute w-[120px] left-0 bottom-[20%] pointer-events-none animate-fly-ball motion-reduce:hidden"
          viewBox="0 0 120 44"
          aria-hidden="true"
        >
          <path fill="#ffd451" d="M0 19h90v6H0zM26 9h64v4H26zm12 22h52v4H38z" />
          <g className="[transform-origin:97px_22px] animate-spin-ball">
            <circle
              cx="97"
              cy="22"
              r="20"
              fill="#fffef4"
              stroke="#102c57"
              strokeWidth="3"
            />
            <path
              d="M84 7q18 15 0 30M110 7q-18 15 0 30"
              fill="none"
              stroke="#c53943"
              strokeWidth="3"
              strokeDasharray="3 2"
            />
          </g>
        </svg>
      )}
    </div>
  );
}
