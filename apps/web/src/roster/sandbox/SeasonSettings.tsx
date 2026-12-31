import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { ManagerPicker } from "../ManagerPicker";
import { rosterSize, period, type Setup, type Data } from "@eras/game";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { clubLabel, eraMembers } from "@eras/data";

const settingSelect =
  "max-[601px]:text-[14px] max-[601px]:p-[5px] max-[601px]:h-[39px] max-[361px]:text-[13px]";

export function SeasonSettings({
  game,
  data,
  setGame,
  start,
  count,
}: {
  game: Setup;
  data: Data;
  setGame: (game: Setup) => void;
  start: () => void;
  count: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const button = (
    <Button
      variant="primary"
      className="ml-auto px-5 py-2.5 text-[16px] max-[681px]:text-[14px] max-[681px]:px-2 max-[681px]:py-[9px] disabled:opacity-100 disabled:bg-ice disabled:text-[#4a6388] disabled:shadow-none"
      id="start"
      disabled={count !== rosterSize}
      onClick={start}
    >
      Start season{count < rosterSize ? ` (${count}/${rosterSize})` : ""}
    </Button>
  );
  return (
    <section className="bg-white rounded-b-[9px]">
      <div className="flex items-center gap-x-6 gap-y-3 px-4.5 py-3 max-[951px]:flex-wrap max-[951px]:gap-x-3 max-[951px]:gap-y-1.5 max-[681px]:p-2.5 max-[681px]:gap-1">
        <button
          className="flex items-center gap-2 [&[aria-expanded='true']_svg]:[transform:rotate(180deg)] max-[681px]:text-[14px] max-[681px]:px-2 max-[681px]:py-[9px]"
          aria-expanded={expanded}
          aria-controls="teamSettings"
          onClick={() => setExpanded(!expanded)}
        >
          Team settings <ChevronDown size={16} aria-hidden />
        </button>
        <ManagerPicker game={game} setGame={setGame} />
        {button}
      </div>
      <div
        id="teamSettings"
        className="bg-white rounded-b-[9px] px-6 py-4.5 pb-5.5 grid grid-cols-[1.4fr_0.85fr_1.2fr_1fr] gap-4.5 items-end max-[1121px]:gap-2.5 max-[901px]:grid-cols-[1fr_1fr] [&[hidden]]:hidden max-[681px]:grid-cols-2 max-[681px]:gap-2 max-[681px]:p-2.5"
        hidden={!expanded}
      >
        <label>
          Team name
          <Input
            className="max-[601px]:text-[14px] max-[601px]:p-[5px] max-[601px]:h-[39px]"
            aria-label="Team name"
            maxLength={22}
            value={game.nickname}
            placeholder={clubLabel(game.team, game.era)}
            onChange={(e) => setGame({ ...game, nickname: e.target.value })}
          />
        </label>
        <label>
          Replace club
          <select
            className={settingSelect}
            value={game.team}
            onChange={(e) => setGame({ ...game, team: e.target.value })}
          >
            {eraMembers(game.era).map((t) => (
              <option key={t} value={t}>
                {clubLabel(t, game.era)}
              </option>
            ))}
          </select>
        </label>
        <label>
          League era{game.draftMode?.budget ? " (sets player costs)" : ""}
          <select
            className={settingSelect}
            id="era"
            disabled={!!game.draftMode?.budget}
            value={game.era.d}
            onChange={(e) =>
              setGame({
                ...game,
                era: data.windows.find((w) => w.d === +e.target.value)!,
              })
            }
          >
            {data.windows.map((w) => (
              <option key={w.d} value={w.d}>
                {period(w.d)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Opponents
          <select
            className={settingSelect}
            value={+game.hard}
            onChange={(e) => setGame({ ...game, hard: !!+e.target.value })}
          >
            <option value={0}>Single season</option>
            <option value={1}>All-decade</option>
          </select>
        </label>
      </div>
    </section>
  );
}
