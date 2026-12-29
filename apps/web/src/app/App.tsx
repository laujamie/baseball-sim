import type { Data } from "@eras/game";
import { Header } from "./Header";
import { Clubhouse } from "../roster/franchise/Clubhouse";
import { Dashboard } from "../season/Dashboard";
import { Sandbox } from "../roster/sandbox/Sandbox";
import { Banner } from "./Banner";
import { useGame } from "./useGame";

export function App({ data }: { data: Data }) {
  const { game, run, phase, controller, mode, change, slot, reset, reload } =
    useGame(data);
  if (slot.status === "blocked" || slot.status === "conflict") {
    const conflict = slot.status === "conflict";
    return (
      <>
        <Header mode={mode} change={change} phase="Save recovery" />
        <main id="app">
          <section className="panel" role="alert">
            <h2>
              {conflict
                ? `Your ${mode} save changed in another tab`
                : `Couldn’t open your ${mode} save`}
            </h2>
            <p>
              {conflict
                ? "Autosave paused. Loading the current save will discard this tab’s changes."
                : "Reset this save to start over, or switch modes to keep playing."}
            </p>
            <button className="primary" onClick={conflict ? reload : reset}>
              {conflict ? "Load current save" : `Reset ${mode} save`}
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
          key={mode + game.seed}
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
    return game.draft ? <Sandbox {...props} /> : <Clubhouse {...props} />;
  }
  return (
    <>
      <Header mode={mode} change={change} phase={phase} />
      <main id="app" className={game.draft && !run ? "building" : ""}>
        <Banner game={game} run={run} />
        {screen()}
        {slot.status === "unavailable" && (
          <p>Storage unavailable. Keep this page open to retain your season.</p>
        )}
      </main>
    </>
  );
}
