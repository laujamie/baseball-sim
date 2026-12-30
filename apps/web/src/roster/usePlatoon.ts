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
  const { draft, era } = game;

  function editDraft(rows: Slot[]) {
    setGame({ ...game, draft: rows, vsLeft: undefined });
  }
  if (draft.some((row) => !row.c)) {
    return { ready: false, rows: draft, update: editDraft } as const;
  }

  const right = complete(draft);
  const left = game.vsLeft ? withOrder(right, game.vsLeft) : right;
  const [active, other] = selected === "L" ? [left, right] : [right, left];

  function update(next: Slot[]) {
    if (next.some((row) => !row.c)) return editDraft(next);
    const { right, vsLeft } = syncLineups(active, other, next, selected, era);
    setGame({ ...game, draft: right, vsLeft });
  }

  return {
    ready: true,
    side: selected,
    select,
    rows: active,
    update,
    optimize: () => update(optimize(active, era, selected)),
    copy: () => update(other),
  } as const;
}
export type Platoon = ReturnType<typeof usePlatoon>;
