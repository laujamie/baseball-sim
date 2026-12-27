import type { Card } from "@eras/data";
import { cardKey } from "./selection.ts";
import { gamesPerSeason } from "@eras/engine";
import {
  blank,
  begin,
  restore,
  serialize,
  type Data,
  type Game,
  type Run,
} from "./session.ts";

export type Mode = "sandbox" | "franchise";
export type Setup = Omit<Game, "run">;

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

function seasonSnapshot(run: Run) {
  const standings = run
    .standings()
    .map(({ name, w, l, rs, ra }) => ({ name, w, l, rs, ra }));
  const place = standings.findIndex((club) => club.name === run.team);
  const regularSeason = run.boxes.length < gamesPerSeason;
  const complete = run.rounds.length === run.stages.length;
  const races = run.races();
  const seed = run.classic
    ? place + 1
    : Math.max(...races.map((r) => r.seeds.indexOf(run.team) + 1));
  // Completed games and rounds never change. Running totals do.
  return {
    year: run.year,
    team: run.team,
    standings,
    place,
    record: standings[place],
    qualified: !regularSeason && (run.classic ? seed <= 4 : seed > 0),
    seed,
    races,
    classic: run.classic,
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
    batting: run.batting.map((line) => ({ ...line })),
    pitching: Object.fromEntries(
      [...run.pitching].map(([id, line]) => [id, { ...line }]),
    ),
  };
}
export type SeasonSnapshot = Immutable<ReturnType<typeof seasonSnapshot>>;

function snapshot({ run, ...game }: Game) {
  const season: SeasonSnapshot | undefined = run && seasonSnapshot(run);
  let phase = "Clubhouse";
  if (season) phase = season.regularSeason ? "Regular season" : "Postseason";
  if (season?.complete) phase = "Season complete";
  return freezeTree({ game, run: season, phase } as const);
}

export function createController(
  data: Data,
  mode: Mode,
  save: string | null = null,
) {
  freezeTree(data);
  let session =
    save !== null || mode === "franchise" ? restore(data, save) : blank(data);
  if (Boolean(session.draft) !== (mode === "sandbox"))
    throw Error("Wrong game mode");
  const cards = new Map(
    data.windows.flatMap((era) => era.pool).map((c) => [cardKey(c), c]),
  );
  function canonicalCard(card: Card) {
    const found = cards.get(cardKey(card));
    if (!found) throw Error("Unknown card");
    return found;
  }
  let current = snapshot(session);
  const listeners = new Set<() => void>();
  function publish(next: Game) {
    session = next;
    current = snapshot(session);
    for (const notify of listeners) notify();
  }
  function activeSeason() {
    if (!session.run) throw Error("Start a season first");
    return session.run;
  }
  return {
    getSnapshot: () => current,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    save: () => serialize(data, session),
    updateSetup(setup: Setup) {
      if (session.run) throw Error("Roster locked during season");
      const era = data.windows.find((window) => window.d === setup.era.d);
      if (!era || Boolean(setup.draft) !== (mode === "sandbox"))
        throw Error("Invalid setup");
      const picks = setup.picks.map(({ pos, c }) => ({
        pos,
        c: canonicalCard(c),
      }));
      const draft = setup.draft?.map(({ pos, c }) => ({
        pos,
        c: c && canonicalCard(c),
      }));
      publish({ ...setup, era, picks, draft, run: undefined });
    },
    start(seed = session.seed) {
      if (session.run) throw Error("Season already started");
      publish(begin(data, session, seed));
    },
    advance(games: number) {
      const run = activeSeason();
      if (!Number.isSafeInteger(games) || games < 1)
        throw Error("Invalid game count");
      if (!current.run?.regularSeason) throw Error("Regular season complete");
      run.advance(games);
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
      publish({ ...session, run: undefined });
    },
  };
}
export type GameController = ReturnType<typeof createController>;
