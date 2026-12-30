import { eraMembers } from "@eras/data";
import { seasonYear, lazyRecord, type Data, type Era } from "@eras/game";
import { gunzipSync } from "fflate";

type PackedEra = Omit<
  Era,
  "pool" | "legends" | "running" | "pitcherBats" | "calendars" | "seasons"
> & {
  pool: string;
  simulation: string;
  seasons: Record<number, string>;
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
  async function prepare(path: string) {
    if (loaded.has(path)) return;
    loaded.set(path, inflate(await read(path)));
  }
  function unpack<T>(path: string): T {
    if (!loaded.has(path)) throw Error("Game data was not prepared: " + path);
    return loaded.get(path) as T;
  }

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
  async function roster() {
    await Promise.all(manifest.windows.map((w) => prepare(w.pool)));
  }
  async function season(era: Era, seed: number, hard: boolean, team?: string) {
    const w = manifest.windows.find((w) => w.d === era.d)!;
    const files = [manifest.games, w.simulation];
    if (!hard) files.push(w.seasons[seasonYear(era, seed, team)]);
    await Promise.all(files.map(prepare));
  }
  async function saved(raw: string | null) {
    if (!raw) return;
    let save;
    try {
      save = JSON.parse(raw);
    } catch {
      return; // The save validator handles malformed input.
    }
    const era = data.windows.find((w) => w.d === save?.decade);
    if (!era || !Array.isArray(save.roster)) return;
    const tasks = [];
    if (
      save.draftMode !== undefined ||
      save.roster.some(
        (row: unknown) => Array.isArray(row) && typeof row[1] === "string",
      )
    )
      tasks.push(roster());
    if (
      save.games !== undefined &&
      typeof save.seed === "number" &&
      save.seed === save.seed >>> 0
    )
      tasks.push(
        season(
          era,
          save.seed,
          save.hard,
          eraMembers(era).includes(save.team) ? save.team : "LAD",
        ),
      );
    await Promise.all(tasks);
  }
  return { data, roster, season, saved };
}

export type GameSource = ReturnType<typeof gameSource>;
