import { gamesPerSeason, type SeasonSnapshot, type Pick } from "@eras/game";
import { useState } from "react";
import {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from "../components/ui/tabs";
import { Progress } from "../components/ui/progress";
import { Button } from "../components/ui/button";
import { Stats } from "./Stats";
import { Players } from "./Players";
import { BoxScore } from "./BoxScore";
import { Playoffs } from "./Playoffs";
const advanceOptions = [
  { games: 1, label: "+1 game" },
  { games: 14, label: "+14 games" },
  { games: gamesPerSeason, label: "Finish season" },
];
const tabs = ["Standings", "Batting", "Pitching", "Game log", "Playoffs"];

export function Dashboard({
  run,
  picks,
  advance,
  playoffs,
  replay,
  edit,
}: {
  run: SeasonSnapshot;
  picks: Pick[];
  advance: (games: number) => number;
  playoffs: (singleGame?: boolean) => void;
  replay: () => void;
  edit: () => void;
}) {
  const rank = run.standings,
    place = run.place,
    us = run.record,
    n = run.boxes.length,
    rounds = run.rounds.length;
  const [game, select] = useState(Math.max(0, n - 1)),
    [tab, setTab] = useState(run.regularSeason ? "Standings" : "Playoffs");

  function playoffStatus() {
    if (run.regularSeason) return "Top four reach the playoffs";
    if (run.complete) return run.rounds[1][0].winner + " are champions";
    if (
      rounds &&
      run.qualified &&
      !run.rounds[0].some((s) => s.winner === run.team)
    )
      return "Eliminated in the semifinals";
    if (run.activeRound)
      return "First to four wins · One game per active series";
    if (run.qualified) return "Qualified as seed " + (place + 1);
    return "Missed the cut. See Playoffs for the bracket.";
  }
  function advanceControls() {
    if (run.regularSeason)
      return advanceOptions.map(({ games, label }) => (
        <Button
          key={games}
          data-games={games}
          className={games === gamesPerSeason ? "primary" : ""}
          onClick={() => {
            const played = advance(games);
            select(played - 1);
            if (played === gamesPerSeason) setTab("Playoffs");
          }}
        >
          {label}
        </Button>
      ));
    if (run.complete)
      return (
        <Button id="again" className="primary" onClick={replay}>
          Replay with new seed
        </Button>
      );
    function play(single: boolean) {
      playoffs(single);
      setTab("Playoffs");
    }
    return (
      <>
        <Button className="primary" id="next-game" onClick={() => play(true)}>
          Play {rounds ? "championship" : "semifinal"} game {run.playoffDay + 1}
        </Button>
        <Button id="round" onClick={() => play(false)}>
          Finish round
        </Button>
      </>
    );
  }
  function report(t: string) {
    if (t === "Standings")
      return (
        <>
          <p>
            Ranked by wins, then run differential and a seeded draw. The dashed
            line marks the playoff cutoff.
          </p>
          <Stats
            team={run.team}
            head={["Club", "Rank", "W", "L", "RS", "RA", "Diff"]}
            rows={rank.map((c, i) => [
              c.name,
              i + 1,
              c.w,
              c.l,
              c.rs,
              c.ra,
              c.rs - c.ra,
            ])}
          />
        </>
      );
    if (t === "Playoffs")
      return <Playoffs key={rounds + "-" + run.playoffDay} run={run} />;
    if (!n) return "Simulate the first game to see results.";
    if (t === "Game log")
      return (
        <>
          <p>Regular season · Postseason logs are in Playoffs.</p>
          <BoxScore run={run} index={game} select={select} />
        </>
      );
    return <Players run={run} picks={picks} bat={t === "Batting"} />;
  }
  return (
    <>
      <div className="progress">
        <div className="row between">
          <h3>
            {n} / {gamesPerSeason} games{n ? " / Rank " + (place + 1) : ""}
          </h3>
          <b>
            {us.rs} scored / {us.ra} allowed
          </b>
        </div>
        <Progress aria-label="Regular season" value={n} max={gamesPerSeason} />
        <div className="row between">
          <p>{playoffStatus()}</p>
          <div className="row">
            {advanceControls()}
            <Button
              id="edit"
              onClick={() => {
                if (
                  !n ||
                  run.complete ||
                  confirm("Return to the roster and discard this season?")
                )
                  edit();
              }}
            >
              Edit roster
            </Button>
          </div>
        </div>
      </div>
      <Tabs value={tab} onValueChange={(v) => setTab(String(v))}>
        <TabsList aria-label="Season reports">
          {tabs.map((t) => (
            <TabsTrigger key={t} value={t}>
              {t}
            </TabsTrigger>
          ))}
        </TabsList>
        {tabs.map((t) => (
          <TabsContent className="panel" key={t} value={t}>
            {report(t)}
          </TabsContent>
        ))}
      </Tabs>
    </>
  );
}
