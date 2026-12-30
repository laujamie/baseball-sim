import {
  ChevronUp,
  ChevronsUp,
  ChevronsDown,
  Check,
  ChevronDown,
  Minus,
  RotateCw,
} from "lucide-react";
import { useState } from "react";
import "./managerDraft.css";
import { normalizeSearch } from "@eras/data";
import {
  draftManager,
  rerollManagers,
  managers,
  managerChoices,
  type Manager,
  type Setup,
} from "@eras/game";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

type Career = (typeof managerChoices)[number][1];
const columns = [
  { label: "Bullpen", low: "Long leash", high: "Quick hook" },
  { label: "Steals", low: "Steals less", high: "Likes to steal" },
  { label: "Bunts", low: "Bunts less", high: "Favors bunts" },
  { label: "Bench", low: "Pinch hits less", high: "Pinch hits often" },
] as const;

function tendency(ratio: number) {
  if (ratio <= 0.8) return "veryLow";
  if (ratio >= 1.2) return "veryHigh";
  if (ratio <= 0.9) return "low";
  if (ratio >= 1.1) return "high";
  return "average";
}

function bullpen({ style, starterAdjustment }: Career) {
  if (starterAdjustment <= -1) return "veryHigh";
  if (starterAdjustment >= 1) return "veryLow";
  if (style === "Quick hook") return "high";
  if (style === "Long leash") return "low";
  return "average";
}

function profile(m: Career) {
  return [
    bullpen(m),
    tendency(m.stealRatio),
    tendency(m.buntRatio),
    tendency(m.benchRatio),
  ] as const;
}
type Profile = ReturnType<typeof profile>;

const scouting = managerChoices
  .map(
    ([id, manager]) =>
      ({
        id,
        name: manager.name,
        grade: manager.grade,
        ratings: profile(manager),
      }) as const,
  )
  .sort(
    (a, b) => a.grade.localeCompare(b.grade) || a.name.localeCompare(b.name),
  );

function Grade({ grade }: { grade: Career["grade"] }) {
  return (
    <span className="managerGrade" data-grade={grade}>
      <span className="sr-only">Career grade </span>
      {grade}
    </span>
  );
}

function matches(ratings: Profile, style: string) {
  if (!style) return true;
  if (style === "Balanced")
    return ratings.every((value) => value === "average");
  return ratings.some((value, i) => {
    const { direction } = levels[value];
    return direction !== "average" && columns[i][direction] === style;
  });
}

const levels = {
  veryLow: { direction: "low", Icon: ChevronsDown, label: "Much less" },
  low: { direction: "low", Icon: ChevronDown, label: "Less" },
  average: { direction: "average", Icon: Minus, label: "League average" },
  high: { direction: "high", Icon: ChevronUp, label: "More" },
  veryHigh: { direction: "high", Icon: ChevronsUp, label: "Much more" },
} as const;

function Arrows({
  ratings,
  compact = false,
}: {
  ratings: Profile;
  compact?: boolean;
}) {
  return ratings.map((value, i) => {
    if (compact && value === "average") return null;
    const { Icon, direction, label } = levels[value];
    const column = columns[i];
    const description = column.label + ", " + label.toLowerCase();
    return (
      <span
        key={column.label}
        className="managerArrow"
        data-level={direction}
        role="img"
        aria-label={description}
        title={description}
      >
        {compact && column.label}
        <Icon
          size={value === "average" ? 13 : 18}
          strokeWidth={2.5}
          aria-hidden
        />
      </span>
    );
  });
}

function Tendencies({ manager }: { manager: (typeof managers)[Manager] }) {
  if (!("games" in manager)) return null;
  return (
    <p className="managerLegend" aria-live="polite">
      {matches(profile(manager), "Balanced") ? (
        "Balanced"
      ) : (
        <Arrows ratings={profile(manager)} compact />
      )}
    </p>
  );
}

function ManagerCap({ name }: { name: string }) {
  const parts = name.split(" ");
  const initials = parts[0][0] + parts[parts.length - 1][0];
  return (
    <svg className="managerCap" viewBox="0 0 120 80" aria-hidden="true">
      <ellipse cx="60" cy="71" rx="49" ry="5" fill="#071a38" opacity=".25" />
      <g
        transform="rotate(-8 60 40)"
        stroke="#0c2145"
        strokeWidth="3"
        strokeLinejoin="round"
      >
        <path d="M16 50Q17 8 54 8Q93 8 96 49L63 59Z" fill="currentColor" />
        <path
          d="M54 9Q29 11 31 53M55 9Q82 12 81 52"
          fill="none"
          opacity=".5"
          strokeWidth="2"
        />
        <path
          d="M16 49Q52 43 94 49L111 62Q113 69 95 69Q71 69 52 59L16 54Z"
          fill="#102c57"
        />
        <path d="M16 49Q57 39 95 49L111 62Q88 66 57 55Z" fill="currentColor" />
        <path
          d="M51 55Q85 65 108 62"
          fill="none"
          stroke="#ffd451"
          strokeWidth="2"
        />
        <rect
          x="48"
          y="5"
          width="12"
          height="5"
          rx="2"
          fill="#ffd451"
          strokeWidth="2"
        />
        <text x="56" y="40" textAnchor="middle" stroke="none" fill="white">
          {initials}
        </text>
      </g>
    </svg>
  );
}

function ManagerCard({
  manager,
  selected,
  onSelect,
}: {
  manager: Career;
  selected: boolean;
  onSelect: () => void;
}) {
  const ratings = profile(manager);
  return (
    <button className="managerCard" aria-pressed={selected} onClick={onSelect}>
      <span className="managerFace">
        <span className="capField">
          <ManagerCap name={manager.name} />
          <Grade grade={manager.grade} />
          {selected && <Check className="pickCheck" size={24} aria-hidden />}
        </span>
        <span className="cardIdentity">
          <strong>{manager.name}</strong>
          <small>
            {manager.wins.toLocaleString()} W ·{" "}
            {manager.losses.toLocaleString()} L
          </small>
        </span>
        <span className="cardScouting">
          {ratings.map((rating, i) => {
            const { Icon, direction, label } = levels[rating];
            return (
              <span key={columns[i].label} className="cardTrait">
                {columns[i].label}
                <span className="managerArrow" data-level={direction}>
                  {rating === "average" ? "Average" : label}
                  <Icon size={17} aria-hidden />
                </span>
              </span>
            );
          })}
        </span>
      </span>
      <span className="managerBack" aria-hidden="true">
        <span>Baseball Eras</span>
      </span>
    </button>
  );
}

export function ManagerDraft({
  game,
  setGame,
}: {
  game: Setup;
  setGame: (game: Setup) => void;
}) {
  const [selection, select] = useState<Manager>();
  const mode = game.draftMode;
  if (!mode?.candidates) return null;
  const { candidates, managerRerolled, rerolls } = mode;
  return (
    <section className="managerDraft" aria-labelledby="managerTitle">
      <h2 id="managerTitle">Draft your manager</h2>
      <p>
        Choose your manager. Arrows show how their tactics compare with the
        league average.
      </p>
      <div className="managerHand">
        {candidates.map((id) => (
          <ManagerCard
            key={id}
            manager={managers[id]}
            selected={selection === id}
            onSelect={() => select(id)}
          />
        ))}
      </div>
      <div className="managerActions">
        <button
          className="managerReroll"
          disabled={managerRerolled || !rerolls}
          onClick={() => {
            select(undefined);
            setGame(rerollManagers(game));
          }}
        >
          <RotateCw size={16} aria-hidden />
          {managerRerolled ? "Manager reroll used" : "Reroll managers"}
        </button>
        <button
          className="primary"
          disabled={!selection}
          onClick={() => {
            if (selection) setGame(draftManager(game, selection));
          }}
        >
          {selection ? "Draft " + managers[selection].name : "Select a manager"}
        </button>
      </div>
      <p role="status">
        {rerolls} {rerolls === 1 ? "reroll" : "rerolls"} left for the draft.
        {!managerRerolled &&
          rerolls > 0 &&
          " You can spend one here for three new managers."}
      </p>
    </section>
  );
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
  const [style, setStyle] = useState("");

  const selected = game.manager ?? "balanced";
  const manager = managers[selected];
  const grade = "games" in manager ? manager.grade : "C";
  if (game.draftMode)
    return (
      <div className="managerPicker">
        <Grade grade={grade} /> <strong>{manager.name}</strong>
        <Tendencies manager={manager} />
      </div>
    );
  const term = normalizeSearch(query.trim());
  const list = open
    ? scouting.filter(
        ({ name, ratings }) =>
          matches(ratings, style) && normalizeSearch(name).includes(term),
      )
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
          setStyle("");
        }}
      >
        <DialogTrigger
          aria-label={`Choose manager, ${manager.name}, career grade ${grade}`}
          className="managerTrigger"
        >
          <Grade grade={grade} /> {manager.name}{" "}
          <ChevronDown size={16} aria-hidden />
        </DialogTrigger>
        <DialogContent
          className="managerDialog"
          initialFocus={() =>
            document.querySelector<HTMLInputElement>("#managerSearch")
          }
        >
          <DialogTitle>Choose a manager</DialogTitle>
          <DialogDescription>
            Career grades weigh roster strength, team improvement, playoff runs,
            peak seasons and longevity. Arrows show tactical tendencies.
          </DialogDescription>
          <div className="managerLegend">
            <span>Less</span>
            {Object.values(levels).map(({ Icon, direction, label }) => (
              <span
                key={label}
                className="managerArrow"
                data-level={direction}
                title={label}
                role="img"
                aria-label={label}
              >
                <Icon size={18} strokeWidth={2.5} aria-hidden />
              </span>
            ))}
            <span>More</span>
          </div>
          <div className="managerFilters">
            <Input
              id="managerSearch"
              type="search"
              aria-label="Search managers"
              placeholder="Find a name"
              value={query}
              onChange={(e) => {
                search(e.target.value);
              }}
            />
            <select
              aria-label="Filter by managing style"
              value={style}
              onChange={(e) => {
                setStyle(e.target.value);
              }}
            >
              <option value="">All styles</option>
              <option>Balanced</option>
              {columns
                .flatMap(({ high, low }) => [high, low])
                .map((note) => (
                  <option key={note}>{note}</option>
                ))}
            </select>
          </div>
          <div className="managerList" key={query + style}>
            <div className="managerHead" aria-hidden="true">
              <span>Manager</span>
              {columns.map(({ label }) => (
                <span key={label}>{label}</span>
              ))}
            </div>
            {!term && !style && (
              <button
                className="managerChoice"
                aria-pressed={selected === "balanced"}
                onClick={() => choose()}
              >
                <span className="managerName">
                  <Grade grade="C" />
                  League average{" "}
                  {selected === "balanced" && <Check size={15} aria-hidden />}
                </span>
                <Arrows
                  ratings={["average", "average", "average", "average"]}
                />
              </button>
            )}
            {list.map(({ id, name, grade, ratings }) => (
              <button
                key={id}
                className="managerChoice"
                aria-pressed={selected === id}
                onClick={() => choose(id as Manager)}
              >
                <span className="managerName">
                  <Grade grade={grade} />
                  {name} {selected === id && <Check size={15} aria-hidden />}
                </span>
                <Arrows ratings={ratings} />
              </button>
            ))}
            {!list.length && (
              <p role="status">No matches. Try another name or style.</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
      <Tendencies manager={manager} />
    </div>
  );
}
