import { segmentButton, segmentGroup } from "@/components/ui/segments";
import { cn } from "@/lib/utils";
import { teams } from "@eras/data";
import { slots, type Era, period, type Data } from "@eras/game";
import { StatControls } from "../StatControls";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import type { Explorer } from "./useExplorer";

const filterSelect =
  "h-[39px] text-[14px] px-2 py-1.5 max-[681px]:p-1 max-[681px]:text-[13px] max-[681px]:w-full";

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
      <div
        className={cn(
          "grid gap-2 px-4 pb-2.5 max-[681px]:px-2.5 max-[681px]:pb-2 max-[681px]:gap-1",
          explorer.draftMode
            ? "grid-cols-[minmax(0,1fr)_auto]"
            : "grid-cols-[minmax(150px,1fr)_repeat(3,auto)] min-[951px]:max-[1121px]:grid-cols-[repeat(3,1fr)] max-[951px]:pt-3.5 max-[681px]:grid-cols-3 max-[681px]:pt-3",
        )}
      >
        <div
          className={cn(
            "relative",
            !explorer.draftMode &&
              "min-[951px]:max-[1121px]:col-span-full max-[681px]:col-span-full",
          )}
        >
          <Search
            className="absolute left-2.5 top-[11px] text-muted"
            size={17}
          />
          <Input
            className="h-[39px] text-[14px] px-2 py-1.5 w-full pl-[33px]"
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
              className={filterSelect}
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
              className={filterSelect}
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
          className={filterSelect}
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
      <div className="flex items-center justify-start px-[15px] py-0 pb-3.5 max-[681px]:px-[9px] max-[681px]:py-0 max-[681px]:pb-3 flex-wrap gap-2">
        <div
          className={cn(
            segmentGroup,
            "@max-[621px]:[&_button]:px-[7px] @max-[621px]:[&_button]:text-[13px]",
          )}
          role="group"
          aria-label="Player type"
        >
          {["Hitters", "Pitchers"].map((label, i) => (
            <button
              className={segmentButton}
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
          <button
            className="border-0 text-[14px] text-blue p-[5px] bg-transparent ml-auto"
            onClick={clear}
          >
            Clear filters
          </button>
        )}
      </div>
    </>
  );
}
