import { eraMembers, type Card } from "@eras/data";
import { cardKey } from "../roster/selection.ts";
import {
  blank,
  begin,
  restore,
  serialize,
  type Data,
  type Game,
  type SandboxGame,
  type Run,
} from "./save.ts";

export type Setup = Omit<SandboxGame, "run">;

type Immutable<T> = { readonly [K in keyof T]: Immutable<T[K]> };

const frozen = new WeakSet<object>();
function freezeTree<T>(value: T): T {
  if (value && typeof value === "object" && !frozen.has(value)) {
    frozen.add(value);
    for (const child of Object.values(value)) freezeTree(child);
    Object.freeze(value);
  }
  return value;
}

// Register these records before the controller walks its snapshot. Each getter
// freezes its own result on first access, preserving the same immutability.
export function lazyRecord<T extends object>(loaders: {
  [K in keyof T]: () => T[K];
}): T {
  const record = {} as T;
  for (const key in loaders) {
    let value: T[typeof key] | undefined;
    Object.defineProperty(record, key, {
      enumerable: true,
      get() {
        return (value ??= freezeTree(loaders[key]()));
      },
    });
  }
  frozen.add(record);
  return Object.freeze(record);
}

// Records can arrive before some of their fields. Until fill() runs, reading a
// missing field throws instead of passing undefined into a calculation. The
// getters sit on the prototype so walking a record never triggers them. Objects
// keep their identity, and freeze once they are complete.
export function deferFields<T extends object>(
  records: T[],
  fields: readonly string[],
) {
  const missing = Object.create(
    Object.prototype,
    Object.fromEntries(
      fields.map((field) => [
        field,
        {
          get() {
            throw Error("Card details were not prepared: " + field);
          },
        },
      ]),
    ),
  );
  for (const record of records) {
    Object.setPrototypeOf(record, missing);
    frozen.add(record);
  }
  return function fill(details: object[]) {
    if (details.length !== records.length)
      throw Error("Card details do not match their cards");
    for (const [i, record] of records.entries()) {
      Object.setPrototypeOf(record, Object.prototype);
      Object.assign(record, details[i]);
      for (const value of Object.values(record)) freezeTree(value);
      Object.freeze(record);
    }
  };
}

function seasonSnapshot(run: Run) {
  const standings = run
    .standings()
    .map(({ name, w, l, rs, ra }) => ({ name, w, l, rs, ra }));
  const place = standings.findIndex((club) => club.name === run.team);
  const regularSeason = run.boxes.length < run.length;
  const complete = !regularSeason && run.rounds.length === run.stages.length;
  const races = run.races();
  const seed = Math.max(...races.map((r) => r.seeds.indexOf(run.team) + 1));
  // Completed games and rounds never change. Running totals do.
  return {
    year: run.year,
    length: run.length,
    singleSeason: !run.hard,
    team: run.team,
    standings,
    place,
    record: standings[place],
    qualified: !regularSeason && seed > 0,
    seed,
    races,
    stages: run.stages,
    nextSeries: run.nextSeries(),
    regularSeason,
    complete,
    boxes: run.boxes.slice(),
    rounds: run.rounds.slice(),
    activeRound: run.activeRound(),
    playoffDay: run.playoffDay(),
    postseason: run.postseasonStats(),
    fipConstant: run.fipConstant(),
    pitcherBatting: Object.fromEntries(
      [...run.pitcherBatting].map(([id, line]) => [id, { ...line }]),
    ),
    batting: run.batting.map((line) => ({ ...line })),
    pitching: Object.fromEntries(
      [...run.pitching].map(([id, line]) => [id, { ...line }]),
    ),
  };
}
export type SeasonSnapshot = Immutable<ReturnType<typeof seasonSnapshot>>;

function snapshot({ run, draft, nickname, ...rest }: Game) {
  if (!draft || typeof nickname !== "string") throw Error("Invalid roster");
  const game: Setup = { ...rest, draft, nickname };
  const season: SeasonSnapshot | undefined = run && seasonSnapshot(run);
  let phase = rest.draftMode ? "Draft" : "Clubhouse";
  if (season) phase = season.regularSeason ? "Regular season" : "Postseason";
  if (season?.complete) phase = "Season complete";
  return freezeTree({ game, run: season, phase } as const);
}

export function createController(
  data: Data,

  save: string | null = null,
) {
  freezeTree(data);
  let session = save === null ? blank(data) : restore(data, save);
  let cards: Map<string, Card> | undefined;
  function canonicalCard(card: Card) {
    cards ??= new Map(
      data.windows.flatMap((era) => era.pool).map((c) => [cardKey(c), c]),
    );
    const found = cards.get(cardKey(card));
    if (!found) throw Error("Unknown card");
    return found;
  }
  let current = snapshot(session);
  const listeners = new Set<() => void>();
  function publish(next: Game) {
    current = snapshot(next);
    session = next;
    for (const notify of listeners) notify();
  }
  let simulating = false;
  function activeSeason() {
    if (simulating) throw Error("Simulation in progress");
    if (!session.run) throw Error("Start a season first");
    return session.run;
  }
  function regularRun(games: number) {
    const run = activeSeason();
    if (!Number.isSafeInteger(games) || games < 1)
      throw Error("Invalid game count");
    if (!current.run?.regularSeason) throw Error("Regular season complete");
    return run;
  }
  return {
    getSnapshot: () => current,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    save: () => serialize(session),
    updateSetup(setup: Setup) {
      if (session.run) throw Error("Roster locked during season");
      const era = data.windows.find((window) => window.d === setup.era.d);
      if (!era || !setup.draft) throw Error("Invalid setup");
      const picks = setup.picks.map(({ pos, c }) => ({
        pos,
        c: canonicalCard(c),
      }));
      const draft = setup.draft.map(({ pos, c }) => ({
        pos,
        c: c && canonicalCard(c),
      }));
      const team = eraMembers(era).includes(setup.team) ? setup.team : "LAD";
      publish({ ...setup, team, era, picks, draft, run: undefined });
    },
    start(seed = session.seed) {
      if (session.run) throw Error("Season already started");
      publish(begin(data, session, seed));
    },
    advance(games: number) {
      const run = regularRun(games);
      run.advance(games);
      publish(session);
      return run.boxes.length;
    },
    async simulateAsync(
      action: { games: number } | { singleGame: boolean },
      pause: (played: number) => Promise<void>,
    ) {
      const run = "games" in action ? regularRun(action.games) : activeSeason();
      const steps =
        "games" in action
          ? run.advanceSteps(action.games)
          : run.playoffSteps(action.singleGame);
      simulating = true;
      try {
        let deadline = performance.now() + 8;
        while (!steps.next().done) {
          if (performance.now() < deadline) continue;
          await pause(run.boxes.length);
          deadline = performance.now() + 8;
        }
      } finally {
        simulating = false;
      }
      publish(session);
      return run.boxes.length;
    },
    playoffs(singleGame = false) {
      activeSeason().playoffs(singleGame);
      publish(session);
    },
    replay() {
      activeSeason();
      publish(begin(data, session, (session.seed + 1) >>> 0));
    },
    edit() {
      if (simulating) throw Error("Simulation in progress");
      publish({ ...session, run: undefined });
    },
  };
}
export type GameController = ReturnType<typeof createController>;
