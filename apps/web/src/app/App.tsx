import type { Data } from "@eras/game";
import { Header } from "./Header";
import { Home } from "./Home";
import { useState } from "react";
import { blank } from "@eras/game";
import { Dashboard } from "../season/Dashboard";
import { Sandbox } from "../roster/sandbox/Sandbox";
import { Banner } from "./Banner";
import { useGame } from "./useGame";

export function App({ data }: { data: Data }) {
  const { game, run, phase, controller, slot, reset, reload } = useGame(data);
  const [playing, setPlaying] = useState(false);
  function navigate(next: boolean) {
    setPlaying(next);
    window.scrollTo(0, 0);
  }
  const recovery = slot.status === "blocked" || slot.status === "conflict";
  if (!playing)
    return (
      <Home
        data={data}
        game={game}
        run={run}
        recovery={recovery}
        resume={() => navigate(true)}
        choose={(era) => {
          if (run) {
            if (
              !confirm(
                "Start a new roster? This will replace your saved season.",
              )
            )
              return;
            controller.edit();
          }
          controller.updateSetup({ ...(run ? blank(data) : game), era });
          navigate(true);
        }}
      />
    );
  if (slot.status === "blocked" || slot.status === "conflict") {
    const conflict = slot.status === "conflict";
    return (
      <>
        <Header home={() => navigate(false)} phase="Save recovery" />
        <main id="app">
          <section className="panel" role="alert">
            <h2>
              {conflict
                ? `Your save changed in another tab`
                : `Couldn’t open your save`}
            </h2>
            <p>
              {conflict
                ? "Autosave paused. Loading the current save will discard this tab’s changes."
                : "Reset this save to start over."}
            </p>
            <button className="primary" onClick={conflict ? reload : reset}>
              {conflict ? "Load current save" : `Reset save`}
            </button>
          </section>
        </main>
      </>
    );
  }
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
        <Banner game={game} run={run} />
        {screen()}
        {slot.status === "unavailable" && (
          <p>Storage unavailable. Keep this page open to retain your season.</p>
        )}
      </main>
    </>
  );
}
