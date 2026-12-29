import { formatStat, direction, columns } from "@/lib/playerStats";
import {
  period as formatPeriod,
  fits,
  type Card,
  type Setup,
  cardStats,
  duplicate,
} from "@eras/game";
import { StatControls } from "../StatControls";
import { Hand } from "../Hand";
import { useState } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { normalizeSearch, playerSearchText } from "@eras/data";
export function Picker({
  side,
  picks,
  era,
  i,
  change,
}: {
  side: "L" | "R";
  picks: Setup["picks"];
  era: Setup["era"];
  i: number;
  change: (c: Card) => void;
}) {
  const [open, toggle] = useState(false);
  const [q, search] = useState("");
  const { pos, c } = picks[i],
    bat = c.role === "bat";
  const [split, setSplit] = useState<"L" | "R" | undefined>(
    bat ? side : undefined,
  );
  const pitching = split ? "K-BB%" : "FIP";
  const main = bat ? "OPS" : pitching;
  const [sort, rank] = useState(main);
  const [historical, setHistorical] = useState(false);
  const fields = columns(bat, historical, split);
  const term = normalizeSearch(q.trim());
  const list = open
    ? era.pool
        .filter(
          (p) =>
            fits(p, pos) &&
            playerSearchText(p).includes(term) &&
            !duplicate(picks, p),
        )
        .map((p) => ({ p, stats: cardStats(p, era, historical, split) }))
        .sort((a, b) =>
          sort === "Name"
            ? a.p.name.localeCompare(b.p.name)
            : direction(sort) * (a.stats[sort] - b.stats[sort]) ||
              b.p.pa - a.p.pa,
        )
    : [];
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        toggle(v);
        if (v) {
          search("");
          setSplit(bat ? side : undefined);
          rank(bat ? "OPS" : "FIP");
          setHistorical(false);
        }
      }}
    >
      <DialogTrigger
        className="name"
        data-pick={i}
        aria-label={"Replace " + c.name}
      >
        {c.name} <Hand card={c} />
        {pos === "BN" && c.role === "bat" && (
          <small>{c.positions.join(" / ") || "DH only"}</small>
        )}
      </DialogTrigger>
      <DialogContent
        id="picker"
        initialFocus={() => document.querySelector<HTMLInputElement>("#search")}
      >
        <DialogTitle>
          Choose {pos === "BN" ? "a bench hitter" : pos}
        </DialogTitle>
        <DialogDescription>
          Replacing {c.name} / {formatPeriod(era.d)}
        </DialogDescription>
        <StatControls
          period={formatPeriod(era.d)}
          bat={bat}
          historical={historical}
          side={split}
          onHistorical={(value) => {
            setHistorical(value);
            rank(main);
          }}
          onSide={(s) => {
            setSplit(s);
            const field = s ? "K-BB%" : "FIP";
            rank(bat ? "OPS" : field);
          }}
        />
        <div className="row">
          <Input
            id="search"
            aria-label="Player or club"
            placeholder="Player or club"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          <select
            id="sort"
            aria-label="Rank players"
            value={sort}
            onChange={(e) => rank(e.target.value)}
          >
            {[main, ...fields.filter((f) => f !== main), "Name"].map((f) => (
              <option key={f} value={f}>
                Sort by {f}
              </option>
            ))}
          </select>
        </div>
        <div id="list" key={q + sort}>
          {list.length
            ? list.map(({ p, stats }) => (
                <button
                  className="pick"
                  key={p.team + p.id}
                  onClick={() => {
                    change(p);
                    toggle(false);
                  }}
                >
                  <div>
                    {p.name} <Hand card={p} /> · {p.team}
                    {pos === "BN" &&
                      p.role === "bat" &&
                      " · " + (p.positions.join("/") || "DH")}
                    <span>
                      {formatStat(fields[0], stats[fields[0]])} {fields[0]} ·{" "}
                      {bat
                        ? ["AVG", "OBP", "SLG"]
                            .map((k) => formatStat(k, stats[k]))
                            .join(" / ")
                        : fields
                            .slice(1)
                            .filter((f) => f !== main)
                            .map((k) => formatStat(k, stats[k]) + " " + k)
                            .join(" · ")}
                      {bat &&
                        " · " +
                          formatStat(fields.at(-1)!, stats[fields.at(-1)!]) +
                          " " +
                          fields.at(-1)}
                    </span>
                  </div>
                  <div className="stat">
                    {formatStat(main, stats[main])}
                    <small>{main}</small>
                  </div>
                </button>
              ))
            : "No matches. Try another name or club."}
        </div>
      </DialogContent>
    </Dialog>
  );
}
