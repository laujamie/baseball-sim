import {
  managers,
  type Manager,
  benchStart,
  gamesPerSeason,
  playoffRounds,
} from "@eras/engine";
import { season } from "../season/run.ts";
import {
  autofill,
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
  nickname?: string;
};
export function blank(data: Data): Game {
  return { ...restore(data, null), picks: [], draft: empty(), nickname: "" };
}

export function begin(
  data: Data,
  g: Game,
  seed = g.seed,
  managerRules: Run["managerRules"] = 4,
) {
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
      managerRules,
    ),
  };
}

export function serialize(g: Game) {
  return JSON.stringify({
    decade: g.era.d,
    vsLeft: g.vsLeft,
    team: g.team,
    hard: g.hard,
    manager: g.manager,
    managerRules: g.run?.managerRules,
    seed: g.seed,
    nickname: g.nickname,
    sandbox: !!g.draft,
    roster: (g.draft ?? g.picks).map(({ pos, c }) => [
      pos,
      c ? cardKey(c) : null,
    ]),
    games: g.run?.boxes.length,
    rounds: g.run?.rounds.length,
    playoffDay: g.run?.playoffDay() || undefined,
  });
}

export function restore(data: Data, raw: string | null): Game {
  if (raw === null)
    return {
      era: data.windows[0],
      team: "LAD",
      hard: false,
      seed: 42,
      picks: fill(data.windows[0].pool, "LAD"),
    };
  const saved = JSON.parse(raw);
  if (!saved || typeof saved !== "object" || Array.isArray(saved))
    throw Error("Invalid save");
  const { team, seed, hard, games, rounds, sandbox, roster: rows } = saved;
  const era = data.windows.find((w) => w.d === saved.decade);
  if (
    !era ||
    !data.codes.includes(team) ||
    seed !== seed >>> 0 ||
    typeof hard !== "boolean"
  )
    throw Error("Invalid season");
  if (typeof sandbox !== "boolean" || !Array.isArray(rows))
    throw Error("Invalid roster");
  const pool = new Map(
    (sandbox ? data.windows : [era]).flatMap((e) =>
      e.pool.map((c) => [cardKey(c), c] as const),
    ),
  );
  let slots: Slot[] = rows.map((row: unknown) => {
    if (!Array.isArray(row) || row.length !== 2)
      throw Error("Invalid roster entry");
    const [pos, key] = row;
    if (key !== null && !pool.has(key)) throw Error("Unknown card");
    return { pos, c: key === null ? null : pool.get(key)! };
  });
  if (slots.length === benchStart) {
    slots.push(...empty().slice(benchStart));
    if (slots.slice(0, benchStart).every((r) => r.c)) {
      slots = autofill(slots, era, team);
    }
  }
  const g: Game = { era, team, seed, hard, picks: [] };
  if (saved.manager !== undefined) {
    if (
      typeof saved.manager !== "string" ||
      !Object.hasOwn(managers, saved.manager)
    )
      throw Error("Invalid manager");
    g.manager = saved.manager;
  }
  if (sandbox) {
    if (typeof saved.nickname !== "string") throw Error("Invalid nickname");
    validate(slots);
    g.draft = slots;
    g.nickname = saved.nickname;
  } else g.picks = complete(slots);
  if (saved.vsLeft !== undefined) {
    withOrder(complete(slots), saved.vsLeft);
    g.vsLeft = saved.vsLeft;
  }
  const day = saved.playoffDay;
  if (
    day !== undefined &&
    (!Number.isInteger(day) ||
      day < 1 ||
      games !== gamesPerSeason ||
      rounds >= playoffRounds)
  )
    throw Error("Invalid playoff day");
  if (games === undefined && rounds === undefined) return g;
  if (
    !Number.isInteger(games) ||
    games < 0 ||
    games > gamesPerSeason ||
    !Number.isInteger(rounds) ||
    rounds < 0 ||
    rounds > playoffRounds ||
    (rounds > 0 && games !== gamesPerSeason)
  )
    throw Error("Invalid progress");
  // Saves replay from the seed. Keep already-started seasons on their original rules.
  let managerRules = saved.managerRules;
  if (managerRules === undefined) {
    managerRules = saved.useTactics === true ? 1 : 0;
    if (saved.situationalBench === true) managerRules = 2;
  }
  if (![0, 1, 2, 3, 4].includes(managerRules))
    throw Error("Invalid manager rules");
  const next = begin(data, g, seed, managerRules);
  next.run.advance(games);
  for (let i = 0; i < rounds; i++) next.run.playoffs();
  for (let i = 0; i < day; i++) {
    next.run.playoffs(true);
    if (!next.run.playoffDay()) throw Error("Invalid playoff day");
  }
  return next;
}
