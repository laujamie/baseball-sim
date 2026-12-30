import { blank, type Data, type Setup } from "@eras/game";
import { teams } from "@eras/data";
import { Header } from "./Header";
import { Home } from "./Home";
import { useState } from "react";
import { Dashboard } from "../season/Dashboard";
import { Sandbox } from "../roster/sandbox/Sandbox";
import { Banner } from "./Banner";
import { useGame } from "./useGame";

export function App({ data }: { data: Data }) {
  const { game, run, phase, controller, recovery, storageUnavailable } =
    useGame(data);
  const [playing, setPlaying] = useState(false);
  function navigate(next: boolean) {
    setPlaying(next);
    window.scrollTo(0, 0);
  }
  const teamName = game.nickname.trim() || teams[game.team];
  function choose(era: Setup["era"]) {
    if (run) {
      if (!confirm("Start a new roster? This will replace your saved season."))
        return;
      controller.edit();
    }
    controller.updateSetup({ ...(run ? blank(data) : game), era });
    navigate(true);
  }
  if (!playing)
    return (
      <Home
        data={data}
        game={game}
        teamName={teamName}
        run={run}
        recovery={!!recovery}
        resume={() => navigate(true)}
        choose={choose}
      />
    );

  if (recovery)
    return (
      <>
        <Header home={() => navigate(false)} phase="Save recovery" />
        <main id="app">
          <section className="panel" role="alert">
            <h2>{recovery.title}</h2>
            <p>{recovery.message}</p>
            <button className="primary" onClick={recovery.onClick}>
              {recovery.label}
            </button>
          </section>
        </main>
      </>
    );

  function start() {
    controller.start(crypto.getRandomValues(new Uint32Array(1))[0]);
    window.scrollTo(0, 0);
  }
  function screen() {
    if (run)
      return (
        <Dashboard
          key={game.seed}
          run={run}
          picks={game.picks}
          manager={game.manager}
          advance={controller.advance}
          playoffs={controller.playoffs}
          replay={() => {
            controller.replay();
            window.scrollTo(0, 0);
          }}
          edit={controller.edit}
        />
      );
    const props = { game, data, setGame: controller.updateSetup, start };
    return <Sandbox {...props} />;
  }
  return (
    <>
      <Header home={() => navigate(false)} phase={phase} />
      <main id="app" className={!run ? "building" : ""}>
        <Banner teamName={teamName} game={game} run={run} />
        {screen()}
        {storageUnavailable && (
          <p>Storage unavailable. Keep this page open to retain your season.</p>
        )}
      </main>
    </>
  );
}
