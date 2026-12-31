import { usePlatoon } from "../usePlatoon";
import {
  rosterSize,
  affordable,
  draftBudget,
  draftPlayer,
  reroll,
  type Card,
  target,
  duplicate,
  type Slot,
  type Setup,
} from "@eras/game";
import type { GameSource } from "../../gameData";
import { useRatings } from "../useRatings";
import { RatingsStatus } from "../RatingsStatus";
import { useState, useRef, useEffect } from "react";
import { useExplorer } from "./useExplorer";
import { PlayerExplorer } from "./PlayerExplorer";
import { PlayerDialog } from "./PlayerDialog";
import { Lineup } from "./Lineup";
import { ManagerDraft } from "../ManagerPicker";
import { SeasonSettings } from "./SeasonSettings";

export type RosterAction =
  | { label: "Add" | "Swap" | "Draft"; position: string; apply: () => void }
  | {
      label: "On team" | "Selected" | "Full" | "Loading" | "Over budget";
      position?: never;
      apply?: never;
    };

function motionAllowed() {
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function Sandbox({
  source,
  game,
  setGame,
  start,
}: {
  source: GameSource;
  game: Setup;
  setGame: (game: Setup) => void;
  start: () => void;
}) {
  const { data } = source;
  const [rolling, setRolling] = useState(false);
  useEffect(() => {
    if (!rolling) return;
    const timer = window.setTimeout(() => setRolling(false), 1200);
    return () => window.clearTimeout(timer);
  }, [rolling]);
  const plan = usePlatoon(game, setGame);
  const rows = plan.rows,
    count = rows.filter((r) => r.c).length;
  const [pinned, setPinned] = useState<Card | null>(null);
  const [activeCard, setActiveCard] = useState<Card | null>(null);
  const offer = game.draftMode?.offer;
  const visible = [...rows.map((r) => r.c), activeCard, pinned];
  const ratings = useRatings(
    source,
    [
      ...visible.flatMap((c) => (c ? [c.source] : [])),
      ...(offer ? [offer.source] : []),
    ],
    !game.draftMode,
  );
  const { detailed } = ratings;
  const teamRated = rows.every(({ c }) => !c || detailed.has(c.source));
  const explorer = useExplorer(data, game.era, rows, detailed, game.draftMode);
  const { selectedSlot, selectSlot, setPage, clear } = explorer;
  const [showingTeam, showTeam] = useState(false),
    [message, setMessage] = useState("");
  const desk = useRef<HTMLDivElement>(null);

  function update(draft: Slot[], msg: string) {
    plan.update(draft);
    setMessage(msg);
  }

  function updateLineup(rows: Slot[], message: string) {
    update(rows, message);
    selectSlot(-1);
    setPage(0);
  }

  function focus(i: number) {
    clear();
    if (i >= 0)
      explorer.setPosition(
        ["SP", "RP"].includes(rows[i].pos) ? "pitchers" : "hitters",
      );
    if (i >= 0 && plan.ready && rows[i].c?.role === "bat")
      explorer.setSide(plan.side);
    selectSlot(i);
    showTeam(false);
    setMessage("");
    desk.current?.scrollIntoView({ block: "start" });
  }

  function nextDraw(next: Setup, feedback: string) {
    setRolling(!!next.draftMode?.offer && motionAllowed());
    setGame(next);
    clear();
    setPinned(null);
    setActiveCard(null);
    setMessage(feedback);
    showTeam(!next.draftMode?.offer);
    if (next.draftMode?.offer && desk.current)
      desk.current.scrollIntoView({ block: "start" });
    else window.scrollTo(0, 0);
  }

  function add(c: Card, i: number) {
    if (game.draftMode) {
      nextDraw(
        draftPlayer(data, game, c, i),
        c.name + " drafted at " + rows[i].pos,
      );
      return;
    }
    update(
      rows.map((r, j) => (j === i ? { ...r, c } : r)),
      c.name + " added at " + rows[i].pos,
    );
    setActiveCard(null);
    if (selectedSlot >= 0) {
      selectSlot(-1);
      setPage(0);
    }
  }

  function action(c: Card): RosterAction {
    if (game.draftMode && rows.some((row) => row.c === c))
      return { label: "On team" };
    if (rows[selectedSlot]?.c === c) return { label: "Selected" };
    const i = target(rows, c, selectedSlot);
    if (i < 0)
      return { label: duplicate(rows, c, selectedSlot) ? "On team" : "Full" };
    if (!affordable(game, c)) return { label: "Over budget" };
    // A swap can force the other batting order to be optimized from ratings.
    if (plan.ready && !(teamRated && detailed.has(c.source)))
      return { label: "Loading" };
    const label = rows[i].c ? "Swap" : "Add";
    return {
      label: game.draftMode ? "Draft" : label,
      position: rows[i].pos,
      apply: () => add(c, i),
    };
  }
  const finished = game.draftMode && plan.ready;
  const needsManager = !!game.draftMode?.candidates && !game.manager;
  if (needsManager)
    return (
      <div>
        <ManagerDraft
          game={game}
          setGame={(next) =>
            next.manager ? nextDraw(next, "") : setGame(next)
          }
        />
      </div>
    );

  const playerActions = {
    era: game.era,
    pinned,
    setPinned,
    action,
    setActiveCard,
  };
  return (
    <>
      <SeasonSettings
        game={game}
        data={data}
        setGame={setGame}
        start={start}
        count={count}
      />
      {ratings.failed && <RatingsStatus ratings={ratings} />}
      <div
        ref={desk}
        data-team={finished || showingTeam || undefined}
        className="grid grid-cols-[minmax(0,1.92fr)_minmax(345px,1fr)] gap-5 items-start mt-5 scroll-mt-2.5 max-[951px]:block max-[681px]:mt-[7px] group/desk has-[[data-draw]]:scroll-mt-24 max-[681px]:has-[[data-draw]]:scroll-mt-[140px]"
      >
        {finished ? (
          <section
            className="min-w-0 bg-white rounded-[9px] overflow-hidden p-5 max-[951px]:mb-3 @container"
            role="status"
          >
            <h2>Draft complete</h2>
            <p className="mt-2">{message}</p>
            <p className="mt-2">
              All {rosterSize} players are locked in. Set your batting orders,
              rotation and bullpen, then start the season.
            </p>
          </section>
        ) : (
          <>
            <div className="hidden max-[951px]:flex max-[951px]:sticky max-[951px]:top-0 max-[951px]:z-3 max-[951px]:bg-ice max-[951px]:gap-[5px] max-[951px]:px-0 max-[951px]:py-1.5 max-[951px]:[&_[aria-pressed='true']]:text-white max-[951px]:[&_[aria-pressed='true']]:bg-blue">
              <button
                className="max-[951px]:flex-1 max-[951px]:px-1 max-[951px]:py-2.5 max-[951px]:text-[14px]"
                aria-pressed={!showingTeam}
                onClick={() => showTeam(false)}
              >
                {game.draftMode ? "Draft" : "Player explorer"}
              </button>
              <button
                className="max-[951px]:flex-1 max-[951px]:px-1 max-[951px]:py-2.5 max-[951px]:text-[14px]"
                aria-pressed={showingTeam}
                onClick={() => showTeam(true)}
              >
                My team {count}/{rosterSize}
              </button>
            </div>
            <PlayerExplorer
              {...playerActions}
              data={data}
              rows={rows}
              explorer={explorer}
              focus={focus}
              message={message}
              loading={explorer.pending && !ratings.failed}
              budget={draftBudget(game)}
              rolling={rolling}
              skip={() => setRolling(false)}
              onReroll={() =>
                nextDraw(reroll(data, game), "Reroll used. Pick one player.")
              }
            />
          </>
        )}
        <Lineup
          inspect={setActiveCard}
          plan={plan}
          detailed={detailed}
          teamRated={teamRated}
          onOrderChange={() => {
            selectSlot(-1);
            setPage(0);
            setMessage("");
          }}
          game={game}
          count={count}
          selectedSlot={selectedSlot}
          focus={focus}
          update={updateLineup}
          clear={clear}
        />
      </div>
      <PlayerDialog
        side={explorer.side}
        ratings={ratings}
        {...playerActions}
        showCost={!!game.draftMode?.budget}
        activeCard={activeCard}
      />
    </>
  );
}
