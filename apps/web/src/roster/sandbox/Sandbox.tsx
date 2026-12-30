import { usePlatoon } from "../usePlatoon";
import {
  rosterSize,
  type Card,
  target,
  duplicate,
  type Slot,
  type Setup,
  type Data,
} from "@eras/game";
import { useState, useRef } from "react";
import { useExplorer } from "./useExplorer";
import { PlayerExplorer } from "./PlayerExplorer";
import { PlayerDialog } from "./PlayerDialog";
import { Lineup } from "./Lineup";
import { SeasonSettings } from "./SeasonSettings";

export type RosterAction =
  | { label: "Add" | "Swap"; position: string; apply: () => void }
  | { label: "On team" | "Selected" | "Full"; position?: never; apply?: never };

export function Sandbox({
  data,
  game,
  setGame,
  start,
}: {
  data: Data;
  game: Setup;
  setGame: (game: Setup) => void;
  start: () => void;
}) {
  const plan = usePlatoon(game, setGame);
  const rows = plan.rows,
    count = rows.filter((r) => r.c).length;
  const [pinned, setPinned] = useState<Card | null>(null);
  const explorer = useExplorer(data, game.era, rows);
  const { selectedSlot, selectSlot, setPage, clear } = explorer;
  const [activeCard, setActiveCard] = useState<Card | null>(null),
    [showingTeam, showTeam] = useState(false),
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

  function add(c: Card, i: number) {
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
    if (rows[selectedSlot]?.c === c) return { label: "Selected" };
    const i = target(rows, c, selectedSlot);
    if (i < 0)
      return { label: duplicate(rows, c, selectedSlot) ? "On team" : "Full" };
    return {
      label: rows[i].c ? "Swap" : "Add",
      position: rows[i].pos,
      apply: () => add(c, i),
    };
  }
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
      <div ref={desk} className={"desk " + (showingTeam ? "showTeam" : "")}>
        <div className="mobileTabs">
          <button aria-pressed={!showingTeam} onClick={() => showTeam(false)}>
            Player explorer
          </button>
          <button aria-pressed={showingTeam} onClick={() => showTeam(true)}>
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
        />
        <Lineup
          plan={plan}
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
        {...playerActions}
        activeCard={activeCard}
      />
    </>
  );
}
