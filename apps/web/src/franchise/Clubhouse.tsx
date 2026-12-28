import { StartHitter } from "../StartHitter";
import { formatStat } from "../playerStats";
import {
  slotLabel,
  lineupSize,
  benchStart,
  bullpenStart,
  rosterSize,
  period,
  fill,
  type Pick,
  type Data,
  type Setup,
  cardStats,
} from "@eras/game";
import { ChevronUp, ChevronDown } from "lucide-react";
import { Button } from "../components/ui/button";

import { teams } from "@eras/data";
import { Picker } from "./Picker";

type Props = {
  data: Data;
  game: Setup;
  setGame: (game: Setup) => void;
  start: () => void;
};

function Group({
  title,
  start,
  end,
  game,
  update,
}: {
  title: string;
  start: number;
  end: number;
  game: Setup;
  update: (p: Pick[]) => void;
}) {
  const { era, picks } = game,
    bat = start === 0 || start === benchStart;

  function move(i: number, j: number) {
    const next = picks.slice();
    [next[i], next[j]] = [next[j], next[i]];
    update(next);
  }
  return (
    <section className="sheet">
      <h2>{title}</h2>
      <div className="player headings">
        {[
          "#",
          "Pos",
          "Player",
          "Club",
          bat ? "PA" : "IP",
          bat ? "AVG" : "WHIP",
          bat ? "OPS" : "FIP",
          "Move",
        ].map((t) => (
          <span key={t}>{t}</span>
        ))}
      </div>
      {picks.slice(start, end).map(({ c, pos }, j) => {
        const i = j + start;
        const stats = cardStats(c, era);
        return (
          <div className="player" key={i}>
            <span className="order">{j + 1}</span>
            <span className="pos">{slotLabel(i, pos)}</span>
            <Picker
              game={game}
              i={i}
              change={(card) =>
                update(picks.map((p, k) => (k === i ? { pos, c: card } : p)))
              }
            />
            <span className="club">{c.team}</span>
            <span>
              {bat ? formatStat("PA", stats.PA) : formatStat("IP", stats.IP)}
            </span>
            <span>
              {bat
                ? formatStat("AVG", stats.AVG)
                : formatStat("WHIP", stats.WHIP)}
            </span>
            <b>
              {bat
                ? formatStat("OPS", stats.OPS)
                : formatStat("FIP", stats.FIP)}
            </b>
            <div className="move">
              {pos === "BN" ? (
                <StartHitter rows={picks} index={i} update={update} />
              ) : (
                [ChevronUp, ChevronDown].map((Icon, k) => {
                  const dest = i + (k ? 1 : -1);
                  return (
                    <button
                      key={k}
                      className="arrow"
                      aria-label={"Move " + c.name + (k ? " down" : " up")}
                      data-move={i + "," + dest}
                      disabled={dest < start || dest >= end}
                      onClick={() => move(i, dest)}
                    >
                      <Icon size={16} />
                    </button>
                  );
                })
              )}
            </div>
          </div>
        );
      })}
    </section>
  );
}

export function Clubhouse({ game, data, setGame, start }: Props) {
  const { team, era, picks } = game;

  function reset(t = team, e = era) {
    const initial = fill(era.pool, team);
    if (
      picks.every((p, i) => p.c === initial[i].c && p.pos === initial[i].pos) ||
      confirm("Replace your custom lineup with the franchise roster?")
    )
      setGame({ ...game, team: t, era: e, picks: fill(e.pool, t) });
  }
  const update = (picks: Pick[]) => setGame({ ...game, picks });
  return (
    <>
      <div className="controls">
        <label>
          Franchise
          <select
            id="club"
            value={team}
            onChange={(e) => reset(e.target.value)}
          >
            {data.codes.map((t) => (
              <option key={t} value={t}>
                {teams[t]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Era
          <select
            id="era"
            value={data.windows.indexOf(era)}
            onChange={(e) => reset(team, data.windows[+e.target.value])}
          >
            {data.windows.map((w, i) => (
              <option key={w.d} value={i}>
                {period(w.d)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Opponents
          <select
            id="mode"
            value={Number(game.hard)}
            onChange={(e) => setGame({ ...game, hard: e.target.value === "1" })}
          >
            <option value={0}>Single season</option>
            <option value={1}>All-decade</option>
          </select>
        </label>

        <Button className="primary" id="start" onClick={start}>
          Start season
        </Button>
      </div>
      <div className="between row tools">
        <p>Select a player to make a swap. Use the arrows to set the order.</p>
        <Button variant="ghost" id="fill" onClick={() => reset()}>
          Reset roster
        </Button>
      </div>
      <div className="grid">
        <div>
          <Group
            title="Batting order"
            start={0}
            end={lineupSize}
            game={game}
            update={update}
          />
          <Group
            title="Bench"
            start={benchStart}
            end={rosterSize}
            game={game}
            update={update}
          />
          <details>
            <summary>How do I read these stats?</summary>
            <p>
              PA and IP show actual plate appearances and innings pitched. The
              other stats are projections against average opponents. Higher OPS
              is better for hitters. Lower FIP and WHIP are better for pitchers.
            </p>
            <p>
              All outfielders can play OF. Any hitter can fill DH. CL is your
              closer and SU is your setup pitcher.
            </p>
          </details>
        </div>
        <div>
          <Group
            title="Starting rotation"
            start={lineupSize}
            end={bullpenStart}
            game={game}
            update={update}
          />
          <Group
            title="Bullpen"
            start={bullpenStart}
            end={benchStart}
            game={game}
            update={update}
          />
        </div>
      </div>
      <div className="row between wide">
        <p>
          Win your division or claim one of three Wild Cards in your league.
        </p>
        <Button id="go" className="primary" onClick={start}>
          Start season
        </Button>
      </div>
    </>
  );
}
