import { cn } from "@/lib/utils";
import { clubLabel } from "@eras/data";
import { RowActions } from "../RowActions";
import { LineupControls } from "../LineupControls";
import { Hand } from "../Hand";
import type { Platoon } from "../usePlatoon";
import { formatStat } from "@/lib/playerStats";
import {
  cardStats,
  catchingRuns,
  rangeRuns,
  lacksBackupCatcher,
  slotLabel,
  lineupSize,
  benchStart,
  bullpenStart,
  rosterSize,
  period,
  empty,
  autofill,
  order,
  type Slot,
  type Card,
  type Setup,
} from "@eras/game";
import { signed } from "./format";
import { X } from "lucide-react";
const groups = [
  ["Batting order", 0, lineupSize],
  ["Bench", benchStart, rosterSize],
  ["Rotation", lineupSize, bullpenStart],
  ["Bullpen", bullpenStart, benchStart],
] as const;

export function Lineup({
  plan,
  detailed,
  teamRated,
  inspect,
  onOrderChange,
  game,
  count,
  selectedSlot,
  focus,
  update,
  clear,
}: {
  plan: Platoon;
  detailed: ReadonlySet<number>;
  teamRated: boolean;
  inspect: (c: Card) => void;
  onOrderChange: () => void;
  game: Setup;
  count: number;
  selectedSlot: number;
  focus: (i: number) => void;
  update: (rows: Slot[], message: string) => void;
  clear: () => void;
}) {
  const { rows } = plan;
  const side = plan.ready ? plan.side : undefined;
  const needsBackup = lacksBackupCatcher(rows);
  return (
    <section className="min-w-0 bg-white rounded-[9px] overflow-hidden [&_h3_button]:ml-auto @container max-[951px]:group-not-data-team/desk:hidden">
      <div className="flex items-center justify-start px-4 py-3 min-h-16 gap-2.5 max-[951px]:[&:not(:has(button))]:hidden max-[951px]:[&_h2]:hidden max-[951px]:[&_span]:hidden max-[951px]:[&_button]:m-0 max-[951px]:[&_button]:w-full">
        <h2>My team</h2>
        <span className="text-muted text-[14px]">
          {count} / {rosterSize}
        </span>
        {!game.draftMode && !plan.ready && (
          <button
            className="ml-auto text-blue bg-[#edf4ff] enabled:hover:bg-highlight enabled:hover:text-blue border-0 text-[14px] px-3 py-2"
            onClick={() => {
              update(
                autofill(rows, game.era, game.team),
                "Open spots filled from your league era.",
              );
            }}
          >
            Fill open slots
          </button>
        )}
      </div>
      {groups.map(([title, start, end]) => (
        <div key={title}>
          <h3 className="flex items-center justify-start bg-ice px-3.5 py-[7px] gap-[9px] text-[16px] min-h-[43px]">
            {title}{" "}
            <small>
              {rows.slice(start, end).filter((r) => r.c).length}/{end - start}
            </small>
            {!start && rows.slice(0, lineupSize).some((r) => r.c) && (
              <button
                className="border-0 text-[14px] text-blue p-[5px] bg-transparent"
                disabled={!teamRated}
                title="Order by hits, walks and total bases per 100 plate appearances"
                onClick={() => {
                  update(
                    order(rows, game.era, side),
                    "Ordered by hitting rates",
                  );
                }}
              >
                Auto-order
              </button>
            )}
          </h3>
          {!start && (
            <LineupControls
              plan={plan}
              rated={teamRated}
              onChange={onOrderChange}
            />
          )}
          {title === "Bench" && needsBackup && (
            <p
              className="bg-[#fff3bf] text-[14px] px-3.5 py-2 m-0"
              role="status"
            >
              No backup catcher. Your catcher will start every regular-season
              game, and their hitting and throwing will wear down.
            </p>
          )}
          {rows.slice(start, end).map(({ pos, c }, j) => {
            const i = j + start;
            const metric = c?.role === "bat" ? "OPS" : "FIP";
            const rated = c && detailed.has(c.source);
            const glove =
              rated && pos === "C" ? catchingRuns(c, game.era) : undefined;
            const range = rated && pos === "OF" ? rangeRuns(c) : undefined;
            return (
              <div
                key={i}
                className={cn(
                  "flex items-center justify-between [border-bottom:1px_solid_var(--color-rule)] px-2.5 py-1 gap-[3px] min-h-[49px]",
                  selectedSlot === i && "bg-[#fff4c8]",
                )}
              >
                <span className="w-5 text-center text-muted text-[13px]">
                  {j + 1}
                </span>
                <b className="text-center w-8 text-[13px] text-ink">
                  {slotLabel(i, pos)}
                </b>
                <button
                  className="border-0 bg-transparent enabled:hover:bg-highlight enabled:hover:text-blue px-1.5 py-[5px] text-left flex-1 text-[#45618a] text-[15px] font-medium has-[small]:font-bold has-[small]:text-ink min-w-0 wrap-anywhere"
                  aria-label={c ? undefined : "Add " + slotLabel(i, pos)}
                  data-slot-index={i}
                  onClick={() => (game.draftMode && c ? inspect(c) : focus(i))}
                >
                  {c ? (
                    <>
                      {c.name} <Hand card={c} />
                      <small className="block text-[12px] font-medium mt-[1px]">
                        {pos === "BN" &&
                          c.role === "bat" &&
                          (c.positions.join("/") || "DH") + " · "}
                        {c.team} / {period(c.source)} ·{" "}
                        {formatStat(
                          metric,
                          detailed.has(c.source)
                            ? cardStats(
                                c,
                                game.era,
                                false,
                                c.role === "bat" ? side : undefined,
                              )[metric]
                            : NaN,
                        )}{" "}
                        {metric}
                        {glove !== undefined &&
                          " · Catching " + signed(glove) + " runs"}
                        {range !== undefined &&
                          " · Range " + signed(range) + " runs"}
                        {game.draftMode?.budget &&
                          " · Cost " + c.costs[game.era.d]}
                      </small>
                    </>
                  ) : (
                    <>+ Add player</>
                  )}
                </button>
                {c && (
                  <>
                    <RowActions
                      rows={rows}
                      index={i}
                      start={start}
                      end={end}
                      update={(next) => update(next, "")}
                    />
                    {!game.draftMode && (
                      <button
                        className="grid h-8.5 w-[29px] place-items-center border-0 bg-transparent enabled:hover:bg-highlight enabled:hover:text-blue px-0 py-1 text-[#45618a]"
                        aria-label={"Remove " + c.name}
                        onClick={() => {
                          update(
                            rows.map((r, k) =>
                              i === k ? { pos, c: null } : r,
                            ),
                            c.name + " removed",
                          );
                        }}
                      >
                        <X size={15} />
                      </button>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      ))}
      <details className="p-[15px] text-[14px] m-0">
        <summary>How lineups work</summary>
        <p>
          When the home team’s rules call for pitchers to bat, your pitcher hits
          ninth. Your DH joins the bench and can pinch-hit.
        </p>
        <p>
          Catchers need about one day off in four during the regular season. A
          backup starts those games. In the playoffs your catcher plays every
          day.
        </p>
        {game.draftMode ? (
          <p>
            Drafted players stay on your team. Select an open slot to filter the
            draw, or select a player to review their stats. You can change the
            order and promote eligible bench players.
          </p>
        ) : (
          <>
            <p>
              Fill open slots keeps your picks and prefers players from the{" "}
              {clubLabel(game.team, game.era)} franchise.
            </p>
            <p>
              Fill all 26 slots to set separate batting orders. Removing a
              player resets both orders. Swap players to keep eligible lineups.
            </p>
          </>
        )}
      </details>
      {!game.draftMode && count > 0 && (
        <button
          className="mx-[15px] my-0 mb-3.5 text-muted border-0 px-0 py-1 text-[14px]"

          onClick={() => {
            if (confirm("Clear your roster?")) {
              update(empty(), "Roster cleared");
              clear();
            }
          }}
        >
          Clear roster
        </button>
      )}
    </section>
  );
}
