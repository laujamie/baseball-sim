import { eraMembers } from "@eras/data";
import {
  seasonYear,
  deferFields,
  lazyRecord,
  type Data,
  type Era,
  type Setup,
} from "@eras/game";
import { gunzipSync } from "fflate";
import { detailFields, unpackRows, type CardFile } from "./cardFiles.ts";

type PackedEra = Omit<
  Era,
  "pool" | "legends" | "running" | "pitcherBats" | "calendars" | "seasons"
> & {
  pool: string;
  details: string;
  simulation: string;
  seasons: Record<number, string>;
};

export type SavePreview = Pick<Setup, "era" | "team" | "nickname"> & {
  drafting: boolean;
  // Set once a season is under way.
  year?: number;
};

async function fetchBytes(path: string): Promise<Uint8Array> {
  const response = await fetch(path);
  if (!response.ok) throw Error("Could not load " + path);
  return new Uint8Array(await response.arrayBuffer());
}

function inflate(bytes: Uint8Array): unknown {
  return JSON.parse(new TextDecoder().decode(gunzipSync(bytes)));
}

export function gameSource(raw: string, read = fetchBytes) {
  const manifest: { codes: string[]; games: string; windows: PackedEra[] } =
    JSON.parse(raw);
  const loaded = new Map<string, unknown>();
  const requests = new Map<string, Promise<void>>();
  // Share requests in progress, and let failed ones retry.
  function once(path: string, load: () => Promise<void>) {
    let request = requests.get(path);
    if (!request) {
      request = load().catch((error) => {
        requests.delete(path);
        throw error;
      });
      requests.set(path, request);
    }
    return request;
  }
  const prepare = (path: string) =>
    once(path, async () => {
      loaded.set(path, inflate(await read(path)));
    });
  function unpack<T>(path: string): T {
    if (!loaded.has(path)) throw Error("Game data was not prepared: " + path);
    return loaded.get(path) as T;
  }

  const fillers = new Map<number, ReturnType<typeof deferFields>>();
  const prepareCards = (era: PackedEra) =>
    once(era.pool, async () => {
      const cards = unpackRows(
        inflate(await read(era.pool)) as CardFile,
      ) as Era["pool"];
      fillers.set(era.d, deferFields(cards, detailFields));
      loaded.set(era.pool, cards);
    });

  // Eras whose cards have every rating. Replaced on each load so React sees it.
  let detailed: ReadonlySet<number> = new Set();
  const listeners = new Set<() => void>();
  const prepareDetails = (era: PackedEra) =>
    once(era.details, async () => {
      const [bytes] = await Promise.all([read(era.details), prepareCards(era)]);
      fillers.get(era.d)!(unpackRows(inflate(bytes) as CardFile) as object[]);
      detailed = new Set([...detailed, era.d]);
      for (const notify of listeners) notify();
    });

  function unpackEra(era: PackedEra): Era {
    const simulation = () =>
      unpack<Pick<Era, "legends" | "running" | "pitcherBats" | "calendars">>(
        era.simulation,
      );
    return lazyRecord<Era>({
      d: () => era.d,
      average: () => era.average,
      pitcherBats: () => simulation().pitcherBats,
      calendars: () => simulation().calendars,
      running: () => simulation().running,
      draws: () => era.draws,
      scorebook: () => era.scorebook,
      era: () => era.era,
      pool: () => unpack(era.pool),
      legends: () => simulation().legends,
      seasons: () =>
        lazyRecord<Era["seasons"]>(
          Object.fromEntries(
            Object.entries(era.seasons).map(([year, clubs]) => [
              year,
              () => unpack<Era["seasons"][number]>(clubs),
            ]),
          ),
        ),
    });
  }

  const data = lazyRecord<Data>({
    codes: () => manifest.codes,
    games: () => unpack(manifest.games),
    windows: () => manifest.windows.map(unpackEra),
  });
  // Names, positions and recorded totals. Enough to browse, draft and restore.
  async function roster() {
    await Promise.all(manifest.windows.map(prepareCards));
  }
  // Ratings for projections, splits and simulation.
  async function details(eras: Iterable<number>) {
    const wanted = new Set(eras);
    await Promise.all(
      manifest.windows.filter((w) => wanted.has(w.d)).map(prepareDetails),
    );
  }
  async function opponents(
    era: Era,
    seed: number,
    hard: boolean,
    team?: string,
  ) {
    const w = manifest.windows.find((w) => w.d === era.d)!;
    const files = [manifest.games, w.simulation];
    if (!hard) files.push(w.seasons[seasonYear(era, seed, team)]);
    await Promise.all(files.map(prepare));
  }
  async function season(
    { era, hard, team, draft }: Pick<Setup, "era" | "hard" | "team" | "draft">,
    seed: number,
  ) {
    await Promise.all([
      opponents(era, seed, hard, team),
      details(draft.flatMap(({ c }) => (c ? [c.source] : []))),
    ]);
  }
  // Read only what decides which files a save needs. The save validator handles
  // everything else, including malformed input.
  function inspect(raw: string | null) {
    if (!raw) return;
    let save;
    try {
      save = JSON.parse(raw);
    } catch {
      return;
    }
    const era = data.windows.find((w) => w.d === save?.decade);
    if (!era || !Array.isArray(save.roster)) return;
    const keys: string[] = save.roster.flatMap((row: unknown) =>
      Array.isArray(row) && typeof row[1] === "string" ? [row[1]] : [],
    );
    const drafting = save.draftMode !== undefined;
    const playing =
      save.games !== undefined &&
      typeof save.seed === "number" &&
      save.seed === save.seed >>> 0;
    if (!drafting && !keys.length && !playing) return;
    const team: string = eraMembers(era).includes(save.team)
      ? save.team
      : "LAD";
    return { save, era, team, keys, drafting, playing };
  }
  // Enough to describe a save before its files arrive. Saves that can open
  // without any downloads have no preview.
  function preview(raw: string | null): SavePreview | undefined {
    const found = inspect(raw);
    if (!found) return;
    const { save, era, team, drafting, playing } = found;
    return {
      era,
      team,
      nickname: typeof save.nickname === "string" ? save.nickname : "",
      drafting,
      year: playing ? seasonYear(era, save.seed, team) : undefined,
    };
  }
  async function saved(raw: string | null) {
    const found = inspect(raw);
    if (!found) return;
    const { save, era, team, keys, drafting, playing } = found;
    const tasks = [];
    if (drafting || keys.length) tasks.push(roster());
    if (playing)
      tasks.push(
        opponents(era, save.seed, save.hard, team),
        // Replaying a season needs ratings. Card keys start with their era.
        details(keys.map((key) => parseInt(key, 10))),
      );
    await Promise.all(tasks);
  }
  return {
    data,
    roster,
    details,
    season,
    preview,
    saved,
    detailed: () => detailed,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export type GameSource = ReturnType<typeof gameSource>;
