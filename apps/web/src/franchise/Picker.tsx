import {
  lineupSize,
  period as formatPeriod,
  fits,
  type Card,
  type Setup,
  eventRate as rate,
  hitRate,
  duplicate,
} from "@eras/game";
import { useState } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogDescription,
  DialogTrigger,
} from "../components/ui/dialog";
import { Input } from "../components/ui/input";
import { normalizeSearch, playerSearchText } from "@eras/data";
export function Picker({
  game,
  i,
  change,
}: {
  game: Setup;
  i: number;
  change: (c: Card) => void;
}) {
  const [open, toggle] = useState(false);
  const [q, search] = useState("");
  const [sort, rank] = useState(0);
  const { era, picks } = game,
    { pos, c } = picks[i],
    bat = i < lineupSize;

  function score(p: Card) {
    if (sort === 0) return p.pa;
    if (sort === 1) return rate(era, p, bat ? "HR" : "K");
    return (bat ? 1 : -1) * hitRate(era, p);
  }
  const defaultLabel = bat ? "HR / 600" : "K rate";
  const statLabel = sort === 2 ? "H / 100" : defaultLabel;
  function statValue(p: Card) {
    if (sort === 2) return Math.abs(100 * score(p)).toFixed(1);
    if (bat) return (600 * rate(era, p, "HR")).toFixed(1);
    return (100 * rate(era, p, "K")).toFixed(1) + "%";
  }
  const list = open
    ? era.pool
        .filter(
          (p) =>
            fits(p, pos) &&
            playerSearchText(p).includes(normalizeSearch(q.trim())) &&
            !duplicate(picks, p),
        )
        .sort((a, b) =>
          sort === 3 ? a.name.localeCompare(b.name) : score(b) - score(a),
        )
    : [];
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        toggle(v);
        if (v) {
          search("");
          rank(0);
        }
      }}
    >
      <DialogTrigger
        className="name"
        data-pick={i}
        aria-label={"Replace " + c.name}
      >
        {c.name}
      </DialogTrigger>
      <DialogContent
        id="picker"
        initialFocus={() => document.querySelector<HTMLInputElement>("#search")}
      >
        <DialogTitle>Choose {pos}</DialogTitle>
        <DialogDescription>
          Replacing {c.name} / {formatPeriod(era.d)}
        </DialogDescription>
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
            onChange={(e) => rank(Number(e.target.value))}
          >
            {[
              "Workload",
              bat ? "Home runs" : "Strikeouts",
              bat ? "Hits" : "Fewest hits",
              "Name",
            ].map((t, j) => (
              <option key={t} value={j}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div id="list" key={q + sort}>
          {list.length
            ? list.map((p) => (
                <button
                  className="pick"
                  key={p.team + p.id}
                  onClick={() => {
                    change(p);
                    toggle(false);
                  }}
                >
                  <div>
                    {p.name}
                    <span>
                      {p.team} / {p.pa.toLocaleString("en-US")}{" "}
                      {bat ? "PA" : "BF"} / {bat ? "K" : "BB"}{" "}
                      {(100 * rate(era, p, bat ? "K" : "BB")).toFixed(1)}%
                    </span>
                  </div>
                  <div className="stat">
                    {statValue(p)}
                    <small>{statLabel}</small>
                  </div>
                </button>
              ))
            : "No matches. Try another name or club."}
        </div>
      </DialogContent>
    </Dialog>
  );
}
