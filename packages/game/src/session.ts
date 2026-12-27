import { gamesPerSeason, playoffRounds } from "@eras/engine";
import { originalInputs, type PreviousRatings } from "./previous.ts";
import { season } from "./season.ts";
import { cardKey, complete, empty, validate, type Slot } from "./selection.ts";
import { fill, roster, type Era, type Fixture, type Pick } from "./roster.ts";

export type Data = {
  datasetVersion: string;
  previous?: PreviousRatings[];
  windows: Era[];
  games: Fixture[];
  codes: string[];
};

export type Run = ReturnType<typeof season>;

export type Game = {
  era: Era;
  team: string;
  hard: boolean;
  seed: number;
  picks: Pick[];
  run?: Run;
  draft?: Slot[];
  nickname?: string;
};
// Bump when simulation changes can alter replay for the same inputs and seed.
export const modelVersion = 2;
const originalDataset =
  "2144fcc013e63dc284a4136024c7e575f027178804b1be461405760e63cb2ebe";
export class IncompatibleSave extends Error {}

export const storageKey = "eras.season.v2";

export function blank(data: Data): Game {
  return { ...restore(data, null), picks: [], draft: empty(), nickname: "" };
}

export function begin(
  data: Data,
  g: Game,
  seed = g.seed,
  useEraRules = true,
  classic = false,
  previous?: PreviousRatings,
) {
  const picks = g.draft ? complete(g.draft) : g.picks;
  const inputs = previous
    ? originalInputs(g.era, picks, previous, g.hard)
    : { era: g.era, picks };
  return {
    ...g,
    picks,
    seed,
    run: season(
      inputs.era,
      data.games,
      g.team,
      inputs.picks,
      seed,
      g.hard,
      useEraRules,
      classic,
      previous?.datasetVersion,
    ),
  };
}

export function serialize(data: Data, g: Game) {
  return JSON.stringify({
    datasetVersion: g.run?.previousDataset ?? data.datasetVersion,
    modelVersion: g.run?.classic ? 1 : modelVersion,
    era: data.windows.indexOf(g.era),
    decade: g.era.d,
    team: g.team,
    hard: g.hard,
    seed: g.seed,
    nickname: g.nickname,
    draft: g.draft?.map(({ pos, c }) => [pos, c ? cardKey(c) : null]),
    picks: g.draft
      ? undefined
      : g.picks.map(({ pos, c }) => [pos, c.id, c.team, c.role]),
    useEraRules: g.run?.useEraRules,
    games: g.run?.boxes.length,
    rounds: g.run?.rounds.length,
    playoffDay: g.run?.playoffDay() || undefined,
  });
}

function checkRows(rows: unknown, width: number) {
  if (
    !Array.isArray(rows) ||
    rows.some((row) => !Array.isArray(row) || row.length !== width)
  )
    throw Error("Invalid roster entries");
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
  const unversioned =
    !("modelVersion" in saved) && !("datasetVersion" in saved);
  const model = unversioned ? 1 : saved.modelVersion;
  const dataset = unversioned ? originalDataset : saved.datasetVersion;
  const previous = data.previous?.find(
    (p) =>
      p.datasetVersion === dataset && p.compatibleWith === data.datasetVersion,
  );
  if (
    (model !== 1 && model !== modelVersion) ||
    (!previous && dataset !== data.datasetVersion)
  ) {
    throw new IncompatibleSave(
      "This save belongs to a different version of Baseball Eras. Open it in the version you played before.",
    );
  }
  const { team, seed, hard, games, rounds } = saved;
  if ("nickname" in saved && typeof saved.nickname !== "string")
    throw Error("Invalid nickname");
  if ("useEraRules" in saved && typeof saved.useEraRules !== "boolean")
    throw Error("Invalid era rules");
  if ("draft" in saved === "picks" in saved) throw Error("Expected one roster");
  const legacyEraIndex = Number.isInteger(saved.era) ? saved.era : -1;
  const era =
    saved.decade === undefined
      ? data.windows[legacyEraIndex]
      : data.windows.find((w) => w.d === saved.decade);
  if (
    !era ||
    !data.codes.includes(team) ||
    seed !== seed >>> 0 ||
    typeof hard !== "boolean"
  )
    throw Error("Invalid season");
  const g: Game = { era, team, seed, hard, picks: [] };
  if ("draft" in saved) {
    checkRows(saved.draft, 2);
    const pool = new Map(
      data.windows.flatMap((e) => e.pool).map((c) => [cardKey(c), c]),
    );
    const draft: Slot[] = saved.draft.map(
      ([pos, k]: [string, string | null]) => {
        if (k !== null && !pool.has(k)) throw Error("Unknown card");
        return { pos, c: k === null ? null : pool.get(k)! };
      },
    );
    validate(draft);
    g.draft = draft;
    g.nickname = saved.nickname ?? "";
  } else {
    checkRows(saved.picks, 4);
    const picks = saved.picks.map(
      ([pos, id, club, role]: [string, number, string, string]) => ({
        pos,
        c: era.pool.find(
          (c) => c.id === id && c.team === club && c.role === role,
        )!,
      }),
    );
    if (picks.some((pick: Pick) => !pick.c)) throw Error("Unknown card");
    roster(picks);
    g.picks = picks;
  }
  const day = saved.playoffDay;
  const classic = model === 1 && (rounds > 0 || day !== undefined);
  const maxRounds = classic ? 2 : playoffRounds;
  if (
    day !== undefined &&
    (!Number.isInteger(day) ||
      day < 1 ||
      games !== gamesPerSeason ||
      rounds >= maxRounds)
  )
    throw Error("Invalid playoff day");
  if (games === undefined && rounds === undefined) return g;
  if (
    !Number.isInteger(games) ||
    games < 0 ||
    games > gamesPerSeason ||
    !Number.isInteger(rounds) ||
    rounds < 0 ||
    rounds > maxRounds ||
    (rounds > 0 && games !== gamesPerSeason)
  )
    throw Error("Invalid progress");
  // Replay keeps box scores out of browser storage. Missing rule flags must reproduce the original 2025 model.
  const next = begin(
    data,
    g,
    seed,
    saved.useEraRules === true,
    classic,
    previous,
  );
  next.run.advance(games);
  for (let i = 0; i < rounds; i++) next.run.playoffs();
  for (let i = 0; i < day; i++) {
    next.run.playoffs(true);
    if (!next.run.playoffDay()) throw Error("Invalid playoff day");
  }
  return next;
}
