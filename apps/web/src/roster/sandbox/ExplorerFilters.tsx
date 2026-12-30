import { teams } from "@eras/data";
import { slots, type Era, period, type Data } from "@eras/game";
import { StatControls } from "../StatControls";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import type { Explorer } from "./useExplorer";

const positions = [...new Set(slots)];

export function ExplorerFilters({
  data,
  era,
  explorer,
}: {
  data: Data;
  era: Era;
  explorer: Explorer;
}) {
  const {
    bat,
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
    selectSlot,
    setPage,
    clear,
  } = explorer;
  return (
    <>
      <div className={explorer.draftMode ? "filters draftFilters" : "filters"}>
        <div className="searchBox">
          <Search size={17} />
          <Input
            type="search"
            aria-label="Search players"
            placeholder="Search by name or club"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
          />
        </div>
        {!explorer.draftMode && (
          <>
            {" "}
            <select
              aria-label="Player era"
              value={source}
              onChange={(e) => {
                setSource(e.target.value);
                setPage(0);
              }}
            >
              <option value="">All eras</option>
              {data.windows.map((w) => (
                <option key={w.d} value={w.d}>
                  {period(w.d)}
                </option>
              ))}
            </select>
            <select
              aria-label="Club filter"
              value={club}
              onChange={(e) => {
                setClub(e.target.value);
                setPage(0);
              }}
            >
              <option value="">All clubs</option>
              {Object.keys(teams)
                .sort()
                .map((t) => (
                  <option key={t}>{t}</option>
                ))}
            </select>
          </>
        )}{" "}
        <select
          aria-label="Position filter"
          value={filter}
          onChange={(e) => {
            selectSlot(-1);
            setPosition(e.target.value);
            setPage(0);
          }}
        >
          <option value={bat ? "hitters" : "pitchers"}>
            {bat ? "All positions" : "All pitchers"}
          </option>
          {positions
            .filter((pos) => ["SP", "RP"].includes(pos) !== bat)
            .map((t) => (
              <option key={t} value={t}>
                {t === "BN" ? "Bench" : t}
              </option>
            ))}
        </select>
      </div>
      <div className="switchrow">
        <div className="split" role="group" aria-label="Player type">
          {["Hitters", "Pitchers"].map((label, i) => (
            <button
              key={label}
              disabled={i === 0 ? !explorer.hitters : !explorer.pitchers}
              aria-pressed={bat === (i === 0)}
              onClick={() => {
                selectSlot(-1);
                setPosition(label.toLowerCase());
                setPage(0);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <StatControls
          period={period(era.d)}
          bat={bat}
          historical={historical}
          side={explorer.side}
          onHistorical={(value) => {
            setHistorical(value);
            setPage(0);
          }}
          onSide={(s) => {
            explorer.setSide(s);
            setPage(0);
          }}
        />
        {explorer.hasFilters && (
          <button className="link" onClick={clear}>
            Clear filters
          </button>
        )}
      </div>
    </>
  );
}
