import { columns, direction } from "@/lib/playerStats";
import {
  fits,
  draftPool,
  type DraftMode,
  type Card,
  cardStats,
  catchingRuns,
  type Slot,
  type Setup,
  type Data,
} from "@eras/game";
import { useState } from "react";

import { normalizeSearch, playerSearchText } from "@eras/data";

function matchesPosition(card: Card, filter: string) {
  switch (filter) {
    case "":
      return true;
    case "hitters":
      return card.role === "bat";
    case "pitchers":
      return card.role !== "bat";
    default:
      return fits(card, filter);
  }
}

// Keep stat calculations independent of search, sorting and pagination.
function usePlayerPool(
  data: Data,
  rows: Slot[],
  draftMode: DraftMode | undefined,
  era: Setup["era"],
  historical: boolean,
  side: "L" | "R" | undefined,
  pending: boolean,
  detailed: ReadonlySet<number>,
) {
  "use memo";
  let cards: Card[] = [];
  if (!draftMode) cards = data.windows.flatMap((e) => e.pool);
  else if (draftMode.offer) cards = draftPool(data, rows, draftMode.offer);
  return cards.map((c) => ({
    c,
    values: {
      ...(pending ? {} : cardStats(c, era, historical, side)),
      Cost: c.costs[era.d],
    } as Record<string, number>,
    glove: detailed.has(c.source) ? catchingRuns(c, era) : undefined,
    text: playerSearchText(c),
  }));
}

export function useExplorer(
  data: Data,
  era: Setup["era"],
  rows: Slot[],
  detailed: ReadonlySet<number>,
  draftMode?: DraftMode,
) {
  const [selectedSlot, selectSlot] = useState(-1),
    [query, setQuery] = useState(""),
    [club, setClub] = useState(""),
    [source, setSource] = useState(""),
    [pos, setPosition] = useState("hitters");
  const [side, setSide] = useState<"L" | "R">();
  const [historical, setHistorical] = useState(true),
    [selectedSort, setSort] = useState({ field: "OPS", dir: -1 }),
    [page, setPage] = useState(0);
  // Recorded totals arrive with the cards. Projections and splits need ratings,
  // and ranking a partly loaded list would keep reshuffling it.
  const sources = draftMode
    ? [draftMode.offer].flatMap((offer) => (offer ? [offer.source] : []))
    : data.windows.map((w) => w.d);
  const pending =
    (!historical || !!side) && !sources.every((d) => detailed.has(d));
  const pool = usePlayerPool(
    data,
    rows,
    draftMode,
    era,
    historical,
    side,
    pending,
    detailed,
  );
  const hitters = pool.some(({ c }) => c.role === "bat");
  const pitchers = pool.some(({ c }) => c.role !== "bat");
  let type = pos;
  if (pos === "hitters" && !hitters) type = "pitchers";
  if (pos === "pitchers" && !pitchers) type = "hitters";
  const filter = selectedSlot < 0 ? type : rows[selectedSlot].pos;
  const bat = !["SP", "RP", "pitchers"].includes(filter);

  const hasFilters = Boolean(
    query ||
    source ||
    club ||
    side ||
    !["hitters", "pitchers"].includes(filter),
  );
  const pitching = side ? "K-BB%" : "FIP";
  const defaultField = bat ? "OPS" : pitching;
  // Keep cost and the default ranking visible beside the player on narrow screens.
  const fields = [
    ...(draftMode?.budget ? ["Cost"] : []),
    defaultField,
    ...columns(bat, historical, side).filter((f) => f !== defaultField),
  ];
  const { field, dir } =
    fields.includes(selectedSort.field) || selectedSort.field === "Player"
      ? selectedSort
      : { field: defaultField, dir: direction(defaultField) };
  const term = normalizeSearch(query.trim());
  const match = pool.filter(
    ({ c, text }) =>
      (!source || +source === c.source) &&
      (!club || club === c.team) &&
      matchesPosition(c, filter) &&
      text.includes(term),
  );
  const list = match.sort((a, b) => {
    if (field === "Player") return dir * a.c.name.localeCompare(b.c.name);
    if (!Number.isFinite(a.values[field]) || !Number.isFinite(b.values[field]))
      return (
        Number(Number.isFinite(b.values[field])) -
        Number(Number.isFinite(a.values[field]))
      );
    return dir * (a.values[field] - b.values[field]) || b.c.pa - a.c.pa;
  });

  const sort = { field, dir };
  function sortBy(field: string) {
    const defaultDirection = direction(field);
    setSort({
      field,
      dir: field === sort.field ? -sort.dir : defaultDirection,
    });
    setPage(0);
  }

  function clear() {
    setQuery("");
    setSide(undefined);
    setClub("");
    setSource("");
    setPosition(bat ? "hitters" : "pitchers");
    selectSlot(-1);
    setPage(0);
  }
  const size = 12,
    pages = Math.max(1, Math.ceil(list.length / size));

  return {
    draftMode,
    pending,
    hitters,
    pitchers,
    side,
    setSide,
    selectedSlot,
    selectSlot,
    query,
    setQuery,
    club,
    setClub,
    source,
    setSource,
    filter,
    hasFilters,
    setPosition,
    historical,
    setHistorical,
    bat,
    fields,
    sort,
    sortBy,
    page,
    setPage,
    list,
    clear,
    size,
    pages,
  };
}

export type Explorer = ReturnType<typeof useExplorer>;
