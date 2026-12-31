import { managerChoices, rosterSize, type Manager } from "@eras/engine";
import type { Data } from "../session/save.ts";
import type { Setup } from "../session/controller.ts";
import type { Card } from "./rules.ts";
import { target, type Slot } from "./selection.ts";

type Offer = { team: string; source: number };
type DraftManager = Exclude<Manager, "balanced">;
export type DraftMode = {
  offer: Offer | null;
  rerolls: number;
  candidates?: DraftManager[];
  managerRerolled?: true;
  // Points for the whole roster in a Small Market draft.
  budget?: number;
};

const managerIds = managerChoices.map(([id]) => id as DraftManager);

function drawManagers(exclude: DraftManager[] = []) {
  const pool = managerIds.filter((id) => !exclude.includes(id));
  return Array.from({ length: 3 }, () => {
    const index = Math.floor(Math.random() * pool.length);
    return pool.splice(index, 1)[0];
  });
}

export function draftManager(game: Setup, id: Manager): Setup {
  const candidates = game.draftMode?.candidates;
  if (game.manager || id === "balanced" || !candidates?.includes(id))
    throw Error("Invalid manager pick");
  return { ...game, manager: id };
}

export const draftRerolls = 3;
export const smallMarketBudget = 65;

// Hold back a point for every other open slot so the roster can be finished.
export function draftBudget({
  era,
  draft,
  draftMode,
}: Pick<Setup, "era" | "draft" | "draftMode">) {
  if (!draftMode?.budget) return;
  let left = draftMode.budget;
  let open = 0;
  for (const { c } of draft) {
    if (c) left -= c.costs[era.d];
    else open++;
  }
  return { left, max: Math.max(1, left - (open - 1)) };
}

export function affordable(game: Setup, c: Card) {
  const budget = draftBudget(game);
  return !budget || c.costs[game.era.d] <= budget.max;
}

export function rerollManagers(game: Setup): Setup {
  const mode = game.draftMode;
  if (
    game.manager ||
    !mode?.candidates ||
    mode.managerRerolled ||
    !mode.rerolls
  )
    throw Error("No manager reroll available");
  return {
    ...game,
    draftMode: {
      ...mode,
      candidates: drawManagers(mode.candidates),
      managerRerolled: true,
      rerolls: mode.rerolls - 1,
    },
  };
}

export function draftPool(data: Data, rows: Slot[], offer: Offer) {
  return (
    data.windows
      .find((w) => w.d === offer.source)
      ?.pool.filter((c) => c.team === offer.team && target(rows, c) >= 0) ?? []
  );
}

// Sample combinations uniformly, regardless of how many cards each has. Every
// draw includes at least one player the budget allows.
function draw(data: Data, game: Setup, exclude?: Offer) {
  const max = draftBudget(game)?.max ?? Infinity;
  const choices: Offer[] = [];
  for (const { d: source, pool } of data.windows) {
    const seen = new Set<string>();
    if (exclude?.source === source) seen.add(exclude.team);
    for (const c of pool) {
      if (
        seen.has(c.team) ||
        c.costs[game.era.d] > max ||
        target(game.draft, c) < 0
      )
        continue;
      seen.add(c.team);
      choices.push({ team: c.team, source });
    }
  }
  if (!choices.length) throw Error("No eligible draft combination");
  return choices[Math.floor(Math.random() * choices.length)];
}

export function startDraft(data: Data, game: Setup, budget?: number): Setup {
  const draftMode: DraftMode = {
    offer: null,
    rerolls: draftRerolls,
    candidates: drawManagers(),
    ...(budget && { budget }),
  };
  const next = { ...game, manager: undefined, draftMode };
  return { ...next, draftMode: { ...draftMode, offer: draw(data, next) } };
}

// Older drafts rolled the manager after the last player. Keep their current draw.
export function resumeDraft(game: Setup): Setup {
  const mode = game.draftMode;
  if (!mode?.offer || mode.candidates || game.manager) return game;
  return { ...game, draftMode: { ...mode, candidates: drawManagers() } };
}

export function reroll(data: Data, game: Setup): Setup {
  const mode = game.draftMode;
  if (!game.manager || !mode?.offer || !mode.rerolls)
    throw Error("No reroll available");
  return {
    ...game,
    draftMode: {
      ...mode,
      offer: draw(data, game, mode.offer),
      rerolls: mode.rerolls - 1,
    },
  };
}

export function draftPlayer(
  data: Data,
  game: Setup,
  c: Card,
  index: number,
): Setup {
  const mode = game.draftMode;
  if (
    !game.manager ||
    !mode?.offer ||
    !game.draft[index] ||
    game.draft[index].c ||
    !draftPool(data, game.draft, mode.offer).includes(c) ||
    !affordable(game, c) ||
    target(game.draft, c, index) !== index
  )
    throw Error("Invalid draft pick");
  const draft = game.draft.with(index, { ...game.draft[index], c });
  const next = { ...game, draft };
  const offer = draft.some((row) => !row.c) ? draw(data, next) : null;
  return { ...next, draftMode: { ...mode, offer } };
}

export function restoreDraft(
  data: Data,
  rows: Slot[],
  value: unknown,
): DraftMode {
  if (
    !value ||
    typeof value !== "object" ||
    !("rerolls" in value) ||
    !("offer" in value)
  )
    throw Error("Invalid draft");
  const { rerolls, offer } = value;
  if (
    typeof rerolls !== "number" ||
    !Number.isInteger(rerolls) ||
    rerolls < 0 ||
    rerolls > draftRerolls
  )
    throw Error("Invalid rerolls");
  const mode: DraftMode = { offer: null, rerolls };
  if ("candidates" in value) {
    const { candidates } = value;
    if (
      !Array.isArray(candidates) ||
      candidates.length !== 3 ||
      new Set(candidates).size !== 3 ||
      !candidates.every((id) => managerIds.includes(id))
    )
      throw Error("Invalid manager draw");
    mode.candidates = candidates;
  }
  if ("managerRerolled" in value) {
    if (
      value.managerRerolled !== true ||
      !mode.candidates ||
      rerolls === draftRerolls
    )
      throw Error("Invalid manager reroll");
    mode.managerRerolled = true;
  }
  if ("budget" in value) {
    const { budget } = value;
    if (
      typeof budget !== "number" ||
      !Number.isInteger(budget) ||
      budget < rosterSize
    )
      throw Error("Invalid draft budget");
    mode.budget = budget;
  }
  if (offer === null && rows.every((row) => row.c)) return mode;
  if (
    !offer ||
    typeof offer !== "object" ||
    !("team" in offer) ||
    typeof offer.team !== "string" ||
    !("source" in offer) ||
    typeof offer.source !== "number"
  )
    throw Error("Invalid draw");
  const pair = { team: offer.team, source: offer.source };
  if (!draftPool(data, rows, pair).length) throw Error("Unplayable draw");
  return { ...mode, offer: pair };
}
