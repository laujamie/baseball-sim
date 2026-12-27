import type { Data } from "@eras/game";
import { Header } from "./layout/Header";
import { Clubhouse } from "./franchise/Clubhouse";
import { Dashboard } from "./season/Dashboard";
import { Sandbox } from "./sandbox/Sandbox";
import { Banner } from "./layout/Banner";
import { useGame } from "./useGame";

export function App({ data }: { data: Data }) {
  const { game, run, phase, controller, mode, change, slot, reset, reload } =
    useGame(data);
  if (slot.status === "blocked" || slot.status === "conflict") {
    function download(raw: string) {
      const url = URL.createObjectURL(
        new Blob([raw], { type: "application/json" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "baseball-eras-" + mode + "-save.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    return (
      <>
        <Header mode={mode} change={change} phase="Save recovery" />
        <main id="app">
          <section className="panel" role="alert">
            {slot.status === "conflict" ? (
              <>
                <h2>Your {mode} save changed elsewhere</h2>
                <p>
                  Autosave paused to protect the other save. Download this tab’s
                  changes before reloading if you want to keep a copy.
                </p>
                <div className="row">
                  <button
                    className="primary"
                    onClick={() => download(controller.save())}
                  >
                    Download this tab’s save
                  </button>
                  <button onClick={reload}>Load current save</button>
                </div>
              </>
            ) : (
              <>
                <h2>Couldn’t open your {mode} save</h2>
                <p>{slot.message}</p>
                <p>
                  Your original save is untouched. Download a copy before
                  resetting, or switch modes to keep playing.
                </p>
                <div className="row">
                  <button
                    className="primary"
                    onClick={() => download(slot.raw)}
                  >
                    Download save
                  </button>
                  <button onClick={reset}>Reset {mode} save</button>
                </div>
              </>
            )}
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
