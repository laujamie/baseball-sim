import { eraMembers } from "@eras/data";
import { managers, rosterSize, type Manager } from "@eras/engine";
import { restoreDraft, type DraftMode } from "../roster/draft.ts";
import { season } from "../season/run.ts";
import {
  cardKey,
  complete,
  empty,
  validate,
  type Slot,
} from "../roster/selection.ts";
import { withOrder, type Order } from "../roster/lineups.ts";
import { fill, type Era, type Fixture, type Pick } from "../roster/rules.ts";

export type Data = {
  windows: Era[];
  games: Fixture[];
  codes: string[];
};

export type Run = ReturnType<typeof season>;

export type Game = {
  era: Era;
  team: string;
  hard: boolean;
  manager?: Manager;
  seed: number;
  picks: Pick[];
  vsLeft?: Order;
  run?: Run;
  draft?: Slot[];
  draftMode?: DraftMode;
  nickname?: string;
};

export type SandboxGame = Game & { draft: Slot[]; nickname: string };

function defaults(data: Data) {
  return { era: data.windows[0], team: "LAD", hard: false, seed: 42 };
}

export function blank(data: Data): SandboxGame {
  return { ...defaults(data), picks: [], draft: empty(), nickname: "" };
}

export function begin(data: Data, g: Game, seed = g.seed) {
  if (
    g.draftMode?.candidates &&
    !g.draftMode.candidates.some((id) => id === g.manager)
  )
    throw Error("Draft a manager before starting the season");
  const picks = g.draft ? complete(g.draft) : g.picks;
  return {
    ...g,
    picks,
    seed,
    run: season(
      g.era,
      data.games,
      g.team,
      picks,
      seed,
      g.hard,
      g.vsLeft,
      g.manager,
    ),
  };
}

function saveState(g: Game) {
  return {
    decade: g.era.d,
    vsLeft: g.vsLeft,
    team: g.team,
    hard: g.hard,
    manager: g.manager,
    seed: g.seed,
    nickname: g.nickname,
    sandbox: !!g.draft,
    draftMode: g.draftMode,
    roster: (g.draft ?? g.picks).map(({ pos, c }) => [
      pos,
      c ? cardKey(c) : null,
    ]),
    games: g.run?.boxes.length,
    rounds: g.run?.rounds.length,
    playoffDay: g.run?.playoffDay() || undefined,
  };
}

export function serialize(g: Game) {
  return JSON.stringify(saveState(g));
}

// Only fields written by saveState are visible. Validate their values before use.
type SaveInput = {
  readonly [K in keyof ReturnType<typeof saveState>]?: unknown;
};

export function restore(data: Data, raw: string | null): Game {
  if (raw === null)
    return {
      ...defaults(data),
      picks: fill(data.windows[0].pool, "LAD"),
    };
  const saved: SaveInput = JSON.parse(raw);
  if (!saved || typeof saved !== "object" || Array.isArray(saved))
    throw Error("Invalid save");
  const {
    team: savedTeam,
    seed,
    hard,
    games,
    rounds,
    sandbox,
    roster: rows,
  } = saved;
  const era = data.windows.find((w) => w.d === saved.decade);
  if (
    !era ||
    typeof savedTeam !== "string" ||
    (!data.codes.includes(savedTeam) && !eraMembers(era).includes(savedTeam)) ||
    typeof seed !== "number" ||
    seed !== seed >>> 0 ||
    typeof hard !== "boolean"
  )
    throw Error("Invalid season");
  if (
    typeof sandbox !== "boolean" ||
    !Array.isArray(rows) ||
    rows.length !== rosterSize
  )
    throw Error("Invalid roster");
  let pool: Map<string, Era["pool"][number]> | undefined;
  const slots: Slot[] = rows.map((row: unknown) => {
    if (!Array.isArray(row) || row.length !== 2)
      throw Error("Invalid roster entry");
    const [pos, key] = row;
    if (key === null) return { pos, c: null };
    pool ??= new Map(
      (sandbox ? data.windows : [era]).flatMap((e) =>
        e.pool.map((c) => [cardKey(c), c] as const),
      ),
    );
    const c = pool.get(key);
    if (!c) throw Error("Unknown card");
    return { pos, c };
  });
  // Saves from the fixed 30-club league may occupy a future expansion slot.
  const team = eraMembers(era).includes(savedTeam) ? savedTeam : "LAD";
  const g: Game = { era, team, seed, hard, picks: [] };
  if (saved.manager !== undefined) {
    if (
      typeof saved.manager !== "string" ||
      !Object.hasOwn(managers, saved.manager)
    )
      throw Error("Invalid manager");
    g.manager = saved.manager as Manager;
  }
  if (sandbox) {
    if (typeof saved.nickname !== "string") throw Error("Invalid nickname");
    validate(slots);
    if (saved.draftMode !== undefined)
      g.draftMode = restoreDraft(data, slots, saved.draftMode);
    if (
      g.manager &&
      g.draftMode?.candidates &&
      !g.draftMode.candidates.some((id) => id === g.manager)
    )
      throw Error("Manager outside draft");
    g.draft = slots;
    g.nickname = saved.nickname;
  } else g.picks = complete(slots);
  if (saved.vsLeft !== undefined) {
    if (!Array.isArray(saved.vsLeft)) throw Error("Invalid alternate lineup");
    withOrder(complete(slots), saved.vsLeft);
    g.vsLeft = saved.vsLeft;
  }
  const day = saved.playoffDay;
  if (games === undefined && rounds === undefined && day === undefined)
    return g;
  const next = begin(data, g);
  const { length, stages } = next.run;
  if (
    typeof games !== "number" ||
    !Number.isInteger(games) ||
    games < 0 ||
    games > length ||
    typeof rounds !== "number" ||
    !Number.isInteger(rounds) ||
    rounds < 0 ||
    rounds > stages.length ||
    (rounds > 0 && games !== length)
  )
    throw Error("Invalid progress");
  if (
    day !== undefined &&
    (typeof day !== "number" ||
      !Number.isInteger(day) ||
      day < 1 ||
      games !== length ||
      rounds >= stages.length)
  )
    throw Error("Invalid playoff day");
  next.run.advance(games);
  for (let i = 0; i < rounds; i++) next.run.playoffs();
  for (let i = 0; i < (day ?? 0); i++) {
    next.run.playoffs(true);
    if (!next.run.playoffDay()) throw Error("Invalid playoff day");
  }
  return next;
}
