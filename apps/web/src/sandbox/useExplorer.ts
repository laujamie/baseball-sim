import {
  fits,
  type Card,
  rates,
  fields,
  type Slot,
  type Setup,
  type Data,
} from "@eras/game";
import { useState, useMemo } from "react";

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

export function useExplorer(data: Data, era: Setup["era"], rows: Slot[]) {
  const [selectedSlot, selectSlot] = useState(-1),
    [query, setQuery] = useState(""),
    [club, setClub] = useState(""),
    [source, setSource] = useState(""),
    [pos, setPosition] = useState("");
  const [historical, setHistorical] = useState(true),
    [sort, setSort] = useState({ field: "PA/BF", dir: -1 }),
    [page, setPage] = useState(0);
  const pool = useMemo(
    () =>
      data.windows
        .flatMap((e) => e.pool)
        .map((c) => ({
          c,
          values: rates(c, era, historical),
          text: playerSearchText(c),
        })),
    [data, era, historical],
  );
  const filter = selectedSlot < 0 ? pos : rows[selectedSlot].pos;
  const list = useMemo(() => {
    const term = normalizeSearch(query.trim());
    const match = pool.filter(
      ({ c, text }) =>
        (!source || +source === c.source) &&
        (!club || club === c.team) &&
        matchesPosition(c, filter) &&
        text.includes(term),
    );
    const index = fields.findIndex((f) => f === sort.field);
    return match.sort((a, b) => {
      if (sort.field === "Player")
        return sort.dir * a.c.name.localeCompare(b.c.name);
      if (index < 0) return sort.dir * (a.c.pa - b.c.pa);
      return sort.dir * (a.values[index] - b.values[index]);
    });
  }, [pool, club, query, filter, source, sort]);

  function sortBy(field: string) {
    const defaultDirection = field === "Player" ? 1 : -1;
    setSort({
      field,
      dir: field === sort.field ? -sort.dir : defaultDirection,
    });
    setPage(0);
  }

  function clear() {
    setQuery("");
    setClub("");
    setSource("");
    setPosition("");
    selectSlot(-1);
    setPage(0);
  }
  const size = 12,
    pages = Math.max(1, Math.ceil(list.length / size));

  return {
    selectedSlot,
    selectSlot,
    query,
    setQuery,
    club,
    setClub,
    source,
    setSource,
    filter,
    setPosition,
    historical,
    setHistorical,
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
