import { primaryButton } from "@/components/ui/button";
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

const managerChoice =
  "grid grid-cols-[minmax(0,1fr)_16%_repeat(3,14%)] items-center w-full px-1.5 py-[7px] text-left border-0 [border-bottom:1px_solid_var(--color-rule)] rounded-none min-h-11 leading-[1.2] text-[length:clamp(14px,4vw,16px)] scroll-mt-9.5 focus-visible:outline-offset-[-3px] aria-pressed:text-blue aria-pressed:bg-ice aria-pressed:shadow-[inset_3px_0_var(--color-blue)]";
const managerArrow =
  "flex items-center justify-center gap-[3px] data-[level=high]:text-blue data-[level=low]:text-[#9e431c] data-[level=average]:text-muted";
const managerPicker =
  "max-[681px]:order-3 max-[681px]:w-full flex items-center flex-wrap gap-x-2 gap-y-1 before:content-['Manager'] before:text-[14px] before:font-bold before:text-muted";
const managerName =
  "[&_svg]:inline [&_svg]:align-middle flex items-center gap-1.5 wrap-anywhere [&_svg]:shrink-0";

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
    <span
      className="flex-none inline-grid place-items-center w-[1.5em] h-[1.5em] rounded-[4px] text-[14px] font-bold bg-[#edf0f3] text-[#465361] data-[grade=A]:bg-[#176242] data-[grade=A]:text-white data-[grade=B]:bg-[#def3e7] data-[grade=B]:text-[#176242] data-[grade=D]:bg-[#fff0d8] data-[grade=D]:text-[#864215] data-[grade=F]:bg-[#fbe4e3] data-[grade=F]:text-[#982f2d]"
      data-grade={grade}
    >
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
        className={managerArrow}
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
    <p
      className="flex items-center justify-start gap-x-3.5 gap-y-[5px] flex-wrap text-[14px]"
      aria-live="polite"
    >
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
    <svg
      className="h-[clamp(78px,11vw,110px)] [filter:drop-shadow(0_2px_0_#fffef4)_drop-shadow(0_-2px_0_#fffef4)] max-[741px]:w-[92%] max-[741px]:h-auto max-[741px]:mt-3.5"
      viewBox="0 0 120 80"
      aria-hidden="true"
    >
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
        <text
          className="headline"
          x="56"
          y="40"
          textAnchor="middle"
          stroke="none"
          fill="white"
        >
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
    <button
      className="[--cloth:#164ab3] [--delay:0ms] [--deal:72%] relative p-0 border-0 bg-transparent text-left [transform-style:preserve-3d] nth-2:[--cloth:#b52e41] nth-2:[--delay:170ms] nth-2:[--deal:0%] nth-3:[--cloth:#07665f] nth-3:[--delay:340ms] nth-3:[--deal:-72%] enabled:hover:bg-transparent enabled:hover:text-ink focus-visible:outline-offset-[7px] motion-safe:animate-deal-manager group/card max-[741px]:[--deal:0%]! motion-safe:group-has-[:is(:focus-visible,[aria-pressed=true])]/hand:[animation-delay:-2s]"
      aria-pressed={selected}
      onClick={onSelect}
    >
      <span className="block [border:4px_solid_white] rounded-[9px] shadow-[0_0_0_2px_var(--color-ink),0_5px_0_var(--color-ink)] bg-white backface-hidden max-[741px]:grid max-[741px]:grid-cols-[34%_1fr] max-[741px]:grid-rows-[auto_1fr] motion-safe:[transition:transform_150ms_ease] group-hover/card:border-ice group-hover/card:shadow-[0_0_0_2px_var(--color-blue),0_5px_0_var(--color-blue)] group-aria-pressed/card:border-gold group-aria-pressed/card:bg-[#fff9e6] motion-safe:group-aria-pressed/card:[transform:translateY(-4px)]">
        <span className="relative grid place-items-center [background:repeating-conic-gradient(from_0deg_at_50%_95%,#ffffff1c_0deg_10deg,transparent_10deg_20deg),var(--cloth)] rounded-t-[5px] text-[var(--cloth)] [border-bottom:4px_solid_var(--color-gold)] [&_[data-grade]]:absolute [&_[data-grade]]:top-[7px] [&_[data-grade]]:left-[7px] [&_[data-grade]]:w-7 [&_[data-grade]]:h-7 [&_[data-grade]]:text-[18px] [&_[data-grade]]:[border:2px_solid_white] [&_[data-grade]]:rounded-full max-[741px]:[grid-row:1_/_3] max-[741px]:rounded-tr-none max-[741px]:rounded-bl-[5px] max-[741px]:border-0 max-[741px]:[&_[data-grade]]:w-5.5 max-[741px]:[&_[data-grade]]:h-5.5 max-[741px]:[&_[data-grade]]:text-[14px] max-[741px]:[&_[data-grade]]:top-1">
          <ManagerCap name={manager.name} />
          <Grade grade={manager.grade} />
          {selected && (
            <Check
              className="absolute top-[7px] left-auto w-7 h-7 text-[18px] [border:2px_solid_white] rounded-full right-[7px] text-ink bg-gold p-0.5 max-[741px]:w-5.5 max-[741px]:h-5.5 max-[741px]:text-[14px] max-[741px]:top-1"
              size={24}
              aria-hidden
            />
          )}
        </span>
        <span className="grid text-center gap-[3px] px-0 py-2.5 max-[741px]:text-left max-[741px]:px-2 max-[741px]:py-1 max-[741px]:gap-[1px]">
          <strong className="headline text-[length:clamp(21px,2.8vw,30px)]">
            {manager.name}
          </strong>
          <small className="text-[13px]">
            {manager.wins.toLocaleString()} W ·{" "}
            {manager.losses.toLocaleString()} L
          </small>
        </span>
        <span className="grid px-2.5 py-0 pb-[5px] max-[741px]:px-2 max-[741px]:py-0">
          {ratings.map((rating, i) => {
            const { Icon, direction, label } = levels[rating];
            return (
              <span
                key={columns[i].label}
                className="flex items-center justify-between text-[14px] px-0 py-[5px] [border-top:1px_solid_var(--color-rule)] max-[741px]:text-[13px] max-[741px]:px-0 max-[741px]:py-[1px]"
              >
                {columns[i].label}
                <span className={managerArrow} data-level={direction}>
                  {rating === "average" ? "Average" : label}
                  <Icon size={17} aria-hidden />
                </span>
              </span>
            );
          })}
        </span>
      </span>
      <span
        className="grid [border:4px_solid_white] rounded-[9px] shadow-[0_0_0_2px_var(--color-ink),0_5px_0_var(--color-ink)] [background:repeating-linear-gradient(45deg,#164ab3_0_5px,#174399_5px_10px)] backface-hidden absolute inset-0 [transform:rotateY(180deg)] place-items-center text-white pointer-events-none"
        aria-hidden="true"
      >
        <span className="px-4.5 py-2 headline bg-ink [border-block:3px_solid_var(--color-gold)] [transform:rotate(-9deg)]">
          Baseball Eras
        </span>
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
    <section
      className="overflow-clip text-center bg-white rounded-b-[10px] px-[3%] py-4.5 pb-6"
      aria-labelledby="managerTitle"
    >
      <h2 className="text-[length:clamp(28px,4vw,38px)]" id="managerTitle">
        Draft your manager
      </h2>
      <p className="mx-auto my-[5px] mb-4.5 text-balance [&[role='status']]:mb-0">
        Choose your manager. Arrows show how their tactics compare with the
        league average.
      </p>
      <div className="grid grid-cols-3 gap-[clamp(12px,2vw,26px)] max-w-[920px] m-auto [perspective:1400px] max-[741px]:grid-cols-[1fr] max-[741px]:max-w-[470px] max-[741px]:gap-3.5 group/hand">
        {candidates.map((id) => (
          <ManagerCard
            key={id}
            manager={managers[id]}
            selected={selection === id}
            onSelect={() => select(id)}
          />
        ))}
      </div>
      <div className="flex justify-center gap-3 flex-wrap mx-auto my-6 mb-3">
        <button
          className="w-[min(100%,260px)] flex items-center justify-center gap-[7px] disabled:opacity-100 disabled:text-muted disabled:border-rule"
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
          className={
            primaryButton +
            " w-[min(100%,260px)] disabled:opacity-100 disabled:bg-ice disabled:text-muted disabled:shadow-none"
          }
          disabled={!selection}
          onClick={() => {
            if (selection) setGame(draftManager(game, selection));
          }}
        >
          {selection ? "Draft " + managers[selection].name : "Select a manager"}
        </button>
      </div>
      <p
        className="mx-auto my-[5px] mb-4.5 text-balance [&[role='status']]:mb-0"
        role="status"
      >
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
      <div className={managerPicker}>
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
    <div className={managerPicker}>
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
          className="inline-flex items-center gap-1.5 px-0.5 py-1.5 text-[15px] bg-transparent border-0 enabled:hover:bg-highlight enabled:hover:text-blue text-blue"
        >
          <Grade grade={grade} /> {manager.name}{" "}
          <ChevronDown size={16} aria-hidden />
        </DialogTrigger>
        <DialogContent
          className="flex flex-col gap-0 w-[min(580px,94vw)]"
          initialFocus={() =>
            document.querySelector<HTMLInputElement>("#managerSearch")
          }
        >
          <DialogTitle>Choose a manager</DialogTitle>
          <DialogDescription>
            Career grades weigh roster strength, team improvement, playoff runs,
            peak seasons and longevity. Arrows show tactical tendencies.
          </DialogDescription>
          <div className="flex items-center justify-start gap-x-3.5 gap-y-[5px] flex-wrap text-[14px]">
            <span>Less</span>
            {Object.values(levels).map(({ Icon, direction, label }) => (
              <span
                key={label}
                className={managerArrow}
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
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(146px,42%)] gap-2 mx-0 my-1 mb-3 [&_:is(input,_select)]:min-w-0 [&_:is(input,_select)]:h-10.5 [&_:is(input,_select)]:text-[16px] [&_:is(input,_select)]:px-[9px] [&_:is(input,_select)]:py-1.5">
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
          <div
            className="h-[min(52dvh,440px)] min-h-[110px] overflow-auto overscroll-contain [border-top:1px_solid_var(--color-rule)]"
            key={query + style}
          >
            <div
              className="grid grid-cols-[minmax(0,1fr)_16%_repeat(3,14%)] items-center w-full px-1.5 py-[7px] text-center border-0 [border-bottom:1px_solid_var(--color-rule)] rounded-none sticky top-0 bg-white text-muted text-[length:clamp(12px,3.5vw,14px)] font-bold"
              aria-hidden="true"
            >
              <span className="first:text-left">Manager</span>
              {columns.map(({ label }) => (
                <span className="first:text-left" key={label}>
                  {label}
                </span>
              ))}
            </div>
            {!term && !style && (
              <button
                className={managerChoice}
                aria-pressed={selected === "balanced"}
                onClick={() => choose()}
              >
                <span className={managerName}>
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
                className={managerChoice}
                aria-pressed={selected === id}
                onClick={() => choose(id as Manager)}
              >
                <span className={managerName}>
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
