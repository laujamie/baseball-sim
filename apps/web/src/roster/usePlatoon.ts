import { useState } from "react";
import {
  complete,
  optimize,
  syncLineups,
  withOrder,
  type Setup,
  type Slot,
} from "@eras/game";

export function usePlatoon(game: Setup, setGame: (game: Setup) => void) {
  const [selected, select] = useState<"L" | "R">("R");
  const rows = game.draft ?? game.picks;
  const ready = rows.every((row) => row.c);
  const side = ready ? selected : "R";
  const right = ready ? complete(rows) : [];
  const left = game.vsLeft && ready ? withOrder(right, game.vsLeft) : right;
  const [active, other] = side === "L" ? [left, right] : [right, left];

  function update(next: Slot[]) {
    if (game.draft && (!ready || next.some((row) => !row.c))) {
      setGame({ ...game, draft: next, vsLeft: undefined });
      return;
    }
    const { right, vsLeft } = syncLineups(active, other, next, side, game.era);
    setGame({
      ...game,
      vsLeft,
      ...(game.draft ? { draft: right } : { picks: right }),
    });
  }
  return {
    ready,
    side,
    select,
    rows: ready ? active : rows,
    picks: active,
    update,
    optimize: () => update(optimize(active, game.era, side)),
    copy: () => update(other),
  };
}
export type Platoon = ReturnType<typeof usePlatoon>;
