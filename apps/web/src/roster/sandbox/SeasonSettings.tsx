import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { ManagerPicker } from "../ManagerPicker";
import { rosterSize, period, type Setup, type Data } from "@eras/game";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { clubLabel, eraMembers } from "@eras/data";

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
      className="primary"
      id="start"
      disabled={count !== rosterSize}
      onClick={start}
    >
      Start season{count < rosterSize ? ` (${count}/${rosterSize})` : ""}
    </Button>
  );
  return (
    <section className="setup">
      <div className="setupBar">
        <button
          className="settingsToggle"
          aria-expanded={expanded}
          aria-controls="teamSettings"
          onClick={() => setExpanded(!expanded)}
        >
          Team settings <ChevronDown size={16} aria-hidden />
        </button>
        <ManagerPicker game={game} setGame={setGame} />
        {button}
      </div>
      <div id="teamSettings" className="controls" hidden={!expanded}>
        <label>
          Team name
          <Input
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
          League era
          <select
            id="era"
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
