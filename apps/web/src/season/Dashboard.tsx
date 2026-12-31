import {
  managers,
  type Manager,
  type GameController,
  type SeasonSnapshot,
  type Pick,
} from "@eras/game";
import { useState, useRef } from "react";
import {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from "../components/ui/tabs";
import { Progress } from "../components/ui/progress";
import { Button } from "../components/ui/button";
import { Standings } from "./Standings";
import { Players } from "./Players";
import { BoxScore } from "./BoxScore";
import { Playoffs } from "./Playoffs";
const tabs = ["Standings", "Batting", "Pitching", "Game log", "Playoffs"];

export function Dashboard({
  run,
  picks,
  manager = "balanced",
  simulate,
  replay,
  edit,
}: {
  run: SeasonSnapshot;
  picks: Pick[];
  manager?: Manager;
  simulate: GameController["simulateAsync"];
  replay: () => void;
  edit: () => void;
}) {
  const gamesPerSeason = run.length;
  const advanceOptions = [
    { games: 1, label: "+1 game" },
    { games: 14, label: "+14 games" },
    { games: gamesPerSeason, label: "Finish season" },
  ];
  const place = run.place,
    us = run.record,
    n = run.boxes.length,
    rounds = run.rounds.length;
  const [game, select] = useState(Math.max(0, n - 1)),
    [tab, setTab] = useState(run.regularSeason ? "Standings" : "Playoffs");

  const [showPlayoffs, setShowPlayoffs] = useState(true);
  function playoffStatus() {
    const division = run.races
      .flatMap((r) => r.divisions)
      .find((d) => d.rows.some((c) => c.name === run.team))!;
    const club = division.rows.find((c) => c.name === run.team)!;
    if (run.regularSeason) {
      if (club.status === "Division" || club.status === "Pennant")
        return division.label + " clinched!";
      if (club.status === "Clinched") return "Playoff spot clinched!";
      if (club.status === "Eliminated")
        return "Eliminated from playoff contention";
      return (
        division.label +
        " · " +
        (club.gb ? club.gb + " games back" : "Tied or leading") +
        (club.elimination === null ? "" : " · E# " + club.elimination)
      );
    }
    if (!run.stages.length)
      return run.year === 1994
        ? "Strike ended the season · No postseason"
        : run.races
            .map((r) => r.league + " pennant · " + r.divisions[0].rows[0].name)
            .join(" / ");
    if (run.complete)
      return (
        run.rounds.at(-1)![0].winner + " wins the " + run.stages.at(-1)!.name
      );
    if (!run.qualified) return "Missed the playoffs · Follow the bracket";
    const played = [...run.rounds, run.activeRound ?? []];
    const lost = played.findIndex((round) =>
      round.some(
        (s) =>
          s.winner &&
          s.winner !== run.team &&
          [s.high, s.low].includes(run.team),
      ),
    );
    if (lost >= 0) return "Eliminated in the " + run.stages[lost].name;
    const title =
      run.year !== 1981 && division.rows[0].name === run.team
        ? division.label + " champions · "
        : "";
    if (!rounds && club.status === "Bye")
      return title + "No. " + run.seed + " seed · First-round bye";
    if (title) return title + "No. " + run.seed + " seed";
    return "Qualified as seed " + run.seed;
  }
  const progress = useRef<HTMLDialogElement>(null);
  const [played, setPlayed] = useState(n);
  async function play(action: Parameters<typeof simulate>[0]) {
    const dialog = progress.current!;
    if (dialog.open) return;
    setPlayed(n);
    dialog.showModal();
    try {
      const total = await simulate(action, async (count) => {
        setPlayed(count);
        // Give input and paint a turn, including on browsers without scheduler.yield.
        const { scheduler } = window as Window & {
          scheduler?: { yield?: () => Promise<void> };
        };
        if (scheduler?.yield) await scheduler.yield();
        else await new Promise((resolve) => setTimeout(resolve, 0));
      });
      select(total - 1);
      if (total === gamesPerSeason) setTab("Playoffs");
    } catch (error) {
      console.error(error);
      alert("Simulation stopped. Reload to return to your last save.");
    }
    dialog.close();
  }
  function advanceControls() {
    if (run.regularSeason)
      return advanceOptions.map(({ games, label }) => (
        <Button
          key={games}
          data-games={games}
          variant={games === gamesPerSeason ? "primary" : "default"}
          onClick={() => play({ games })}
        >
          {label}
        </Button>
      ));
    if (run.complete)
      return (
        <Button id="again" variant="primary" onClick={replay}>
          Play another season
        </Button>
      );

    return (
      <>
        <Button
          variant="primary"
          id="next-game"
          onClick={() => play({ singleGame: true })}
        >
          Play {run.stages[rounds].name} game {run.playoffDay + 1}
        </Button>
        <Button id="round" onClick={() => play({ singleGame: false })}>
          Finish round
        </Button>
      </>
    );
  }
  function report(t: string) {
    if (t === "Standings") return <Standings run={run} />;
    const opponentNote = run.singleSeason && (
      <p>Opponents use {run.year} lineups and individual player ratings.</p>
    );
    if (t === "Playoffs")
      return (
        <>
          {opponentNote}
          <Playoffs key={rounds + "-" + run.playoffDay} run={run} />
        </>
      );
    if (!n) return "Play your first game to see results.";
    if (t === "Game log")
      return (
        <>
          {opponentNote}
          <BoxScore run={run} index={game} select={select} />
        </>
      );
    const games = run.postseason.gamesPlayed;
    const postseason = games > 0 && showPlayoffs;
    return (
      <>
        {games > 0 && (
          <div
            className="flex items-center gap-[3px] flex-wrap [&_[aria-pressed='true']]:bg-[#e5eeff] [&_[aria-pressed='true']]:text-blue max-[601px]:gap-[7px]"
            role="group"
            aria-label="Player stats period"
          >
            <button
              className="bg-transparent border-0 enabled:hover:bg-highlight enabled:hover:text-blue text-muted px-3 py-[7px]"
              aria-pressed={!postseason}
              onClick={() => setShowPlayoffs(false)}
            >
              Regular season
            </button>
            <button
              className="bg-transparent border-0 enabled:hover:bg-highlight enabled:hover:text-blue text-muted px-3 py-[7px]"
              aria-pressed={postseason}
              onClick={() => setShowPlayoffs(true)}
            >
              Playoffs
            </button>
            <span>
              {postseason ? games : n}{" "}
              {postseason && games === 1 ? "game" : "games"}
            </span>
          </div>
        )}
        <Players
          run={run}
          picks={picks}
          bat={t === "Batting"}
          postseason={postseason}
        />
      </>
    );
  }
  return (
    <>
      <dialog
        ref={progress}
        aria-label="Simulating games"
        onCancel={(e) => e.preventDefault()}
        className="m-auto rounded-lg p-5 shadow-lg backdrop:bg-black/25"
      >
        {run.regularSeason ? (
          <>
            <p>
              Simulating season · {played} / {gamesPerSeason} games
            </p>
            <Progress
              aria-label="Games played"
              value={played}
              max={gamesPerSeason}
            />
          </>
        ) : (
          <p>Simulating playoffs…</p>
        )}
      </dialog>
      <div className="bg-white rounded-b-[9px] px-6 py-4.5 pb-5.5 max-[601px]:p-3 max-[601px]:[&_button]:text-[14px] max-[601px]:[&_button]:p-2.5">
        <div className="flex items-center gap-3 flex-wrap justify-between max-[601px]:gap-[7px]">
          <h3>
            {run.year} · {n} / {gamesPerSeason} games
            {n ? " / Rank " + (place + 1) : ""}
          </h3>
          <span>Manager · {managers[manager].name}</span>
          <b>
            {us.rs} scored / {us.ra} allowed
          </b>
        </div>
        <Progress aria-label="Regular season" value={n} max={gamesPerSeason} />
        <div className="flex items-center gap-3 flex-wrap justify-between max-[601px]:gap-[7px]">
          <p role="status">{playoffStatus()}</p>
          <div className="flex items-center gap-3 flex-wrap max-[601px]:gap-[7px]">
            {advanceControls()}
            <Button
              className="max-[601px]:text-[14px] max-[601px]:p-2.5"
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
          <TabsContent
            className="bg-white rounded-[8px] overflow-hidden p-5 rounded-tl-none max-[601px]:p-3"
            key={t}
            value={t}
          >
            {report(t)}
          </TabsContent>
        ))}
      </Tabs>
    </>
  );
}
