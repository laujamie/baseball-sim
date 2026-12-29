import { useState } from "react";
import { normalizeSearch } from "@eras/data";
import { managers, managerChoices, type Manager, type Setup } from "@eras/game";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

type Career = (typeof managerChoices)[number][1];
function benchUse(ratio: number) {
  return `Pinch-hitter use ${Math.round(ratio * 100)}% of league average`;
}

function tendencies(m: Career) {
  return `Steal attempts ${Math.round(m.stealRatio * 100)}% · Sacrifice bunts ${Math.round(m.buntRatio * 100)}% of league average`;
}

function record(m: Career) {
  const ties = m.games - m.wins - m.losses;
  return [m.wins, m.losses, ...(ties ? [ties] : [])].join("–");
}

export function ManagerPicker({
  game,
  setGame,
}: {
  game: Setup;
  setGame: (game: Setup) => void;
}) {
  const [open, toggle] = useState(false);
  const [query, search] = useState("");
  const [sort, rank] = useState("name");
  const selected = game.manager ?? "balanced";
  const manager = managers[selected];
  const fallback =
    selected === "balanced"
      ? "Standard starter workload · "
      : "Saved strategy · ";
  const term = normalizeSearch(query.trim());
  const list = open
    ? managerChoices
        .filter(([, m]) => normalizeSearch(m.name).includes(term))
        .sort(([, a], [, b]) => {
          if (sort === "games") return b.games - a.games;
          if (sort === "wins") return b.wins - a.wins;
          if (sort === "hook") return a.starterAdjustment - b.starterAdjustment;
          if (sort === "steals") return b.stealRatio - a.stealRatio;
          if (sort === "bunts") return b.buntRatio - a.buntRatio;
          if (sort === "bench") return b.benchRatio - a.benchRatio;
          return 0;
        })
    : [];
  function choose(id?: Manager) {
    setGame({ ...game, manager: id });
    toggle(false);
  }
  return (
    <div className="managerPicker">
      <Dialog
        open={open}
        onOpenChange={(value) => {
          toggle(value);
          search("");
        }}
      >
        <DialogTrigger
          aria-label={"Choose manager, " + manager.name}
          className="managerTrigger"
        >
          {manager.name} ▾
        </DialogTrigger>
        <DialogContent
          initialFocus={() =>
            document.querySelector<HTMLInputElement>("#managerSearch")
          }
        >
          <DialogTitle>Choose a manager</DialogTitle>
          <DialogDescription>
            Full regular-season careers · 162 games minimum
          </DialogDescription>
          <div className="row managerFilters">
            <Input
              id="managerSearch"
              aria-label="Search managers"
              placeholder="Search managers"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <select
              aria-label="Sort managers"
              value={sort}
              onChange={(e) => rank(e.target.value)}
            >
              <option value="name">Last name</option>
              <option value="games">Most games</option>
              <option value="wins">Most wins</option>
              <option value="hook">Quickest hook</option>
              <option value="steals">Most steal attempts vs. league</option>
              <option value="bunts">Most bunts vs. league</option>
              <option value="bench">Most bench use vs. league</option>
            </select>
          </div>
          <div className="managerList" key={query + sort}>
            {!term && (
              <button
                aria-pressed={selected === "balanced"}
                onClick={() => choose()}
              >
                League average
              </button>
            )}
            {list.map(([id, m]) => (
              <button
                key={id}
                aria-pressed={selected === id}
                onClick={() => choose(id as Manager)}
              >
                <strong>{m.name}</strong> · {record(m)}
                <small>
                  {m.games.toLocaleString()} games · {m.style} ·{" "}
                  {benchUse(m.benchRatio)}
                </small>
                <small>{tendencies(m)}</small>
              </button>
            ))}
            {!list.length && <p>No managers found.</p>}
          </div>
        </DialogContent>
      </Dialog>
      <p aria-live="polite">
        {"games" in manager ? (
          <>
            <strong>{record(manager)}</strong> in{" "}
            {manager.games.toLocaleString()} games · {manager.battersPerStart}{" "}
            batters per start · {manager.pinchHittersPerGame} pinch hitters per
            game
            <br />
            {tendencies(manager)}
            <br />
            {manager.style} ·{" "}
          </>
        ) : (
          fallback
        )}
        {benchUse(manager.benchRatio)}
      </p>
    </div>
  );
}
