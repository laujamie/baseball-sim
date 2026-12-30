import { primaryButton } from "@/components/ui/button";
import { blank, resumeDraft, startDraft, type Setup } from "@eras/game";
import { clubLabel } from "@eras/data";
import { Header } from "./Header";
import { Home } from "./Home";
import type { GameSource } from "../gameData";
import type { SaveSlot } from "./saves";
import { lazy, Suspense, useRef, useState } from "react";
import { Banner } from "./Banner";
import { useGame } from "./useGame";

const Dashboard = lazy(async () => ({
  default: (await import("../season/Dashboard")).Dashboard,
}));
const Sandbox = lazy(async () => ({
  default: (await import("../roster/sandbox/Sandbox")).Sandbox,
}));

async function prepare(dialog: HTMLDialogElement, load: () => Promise<void>) {
  dialog.showModal();
  try {
    await load();
    return true;
  } catch {
    alert("Couldn’t download game data. Please try again.");
    return false;
  } finally {
    dialog.close();
  }
}

export function App({
  source,
  initial,
}: {
  source: GameSource;
  initial: SaveSlot;
}) {
  const { data } = source;
  const progress = useRef<HTMLDialogElement>(null);
  const loading = (
    <dialog
      ref={progress}
      onCancel={(e) => e.preventDefault()}
      aria-label="Loading game data"
    >
      Loading game data…
    </dialog>
  );
  const { game, run, phase, controller, recovery, storageUnavailable } =
    useGame(source, initial);
  const [playing, setPlaying] = useState(false);
  function navigate(next: boolean) {
    setPlaying(next);
    window.scrollTo(0, 0);
  }
  const teamName =
    game.nickname.trim() || clubLabel(game.team, game.era, run?.year);
  async function choose(era: Setup["era"], drafting: boolean) {
    const reset = !!run || drafting || !!game.draftMode;
    if (
      reset &&
      (run ||
        game.draftMode ||
        game.nickname.trim() ||
        game.draft.some((row) => row.c))
    ) {
      if (
        !confirm("Start over? This will replace your saved roster and season.")
      )
        return;
    }
    if (!(await prepare(progress.current!, source.roster))) return;
    if (run) controller.edit();
    const setup = { ...(reset ? blank(data) : game), era };
    controller.updateSetup(drafting ? startDraft(data, setup) : setup);
    navigate(true);
  }
  if (!playing)
    return (
      <>
        {loading}
        <Home
          data={data}
          game={game}
          teamName={teamName}
          run={run}
          recovery={!!recovery}
          resume={async () => {
            if (!run && !(await prepare(progress.current!, source.roster)))
              return;
            const resumed = resumeDraft(game);
            if (resumed !== game) controller.updateSetup(resumed);
            navigate(true);
          }}
          choose={choose}
        />
      </>
    );

  if (recovery)
    return (
      <>
        <Header home={() => navigate(false)} phase="Save recovery" />
        <main className="w-[min(1180px,94%)] mx-auto" id="app">
          <section
            className="bg-white rounded-[8px] overflow-hidden p-5 rounded-tl-none max-[601px]:p-3"
            role="alert"
          >
            <h2>{recovery.title}</h2>
            <p>{recovery.message}</p>
            <button className={primaryButton} onClick={recovery.onClick}>
              {recovery.label}
            </button>
          </section>
        </main>
      </>
    );

  async function start() {
    const seed = run
      ? (game.seed + 1) >>> 0
      : crypto.getRandomValues(new Uint32Array(1))[0];
    if (
      !(await prepare(progress.current!, () =>
        source.season(game.era, seed, game.hard, game.team),
      ))
    )
      return;
    if (run) controller.replay();
    else controller.start(seed);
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
          replay={start}
          edit={controller.edit}
        />
      );
    const props = { game, data, setGame: controller.updateSetup, start };
    return <Sandbox {...props} />;
  }
  return (
    <>
      {loading}
      <Header home={() => navigate(false)} phase={phase} />
      <main id="app" className="w-[min(1180px,94%)] mx-auto">
        <Banner teamName={teamName} game={game} run={run} />
        <Suspense fallback={<p role="status">Loading…</p>}>{screen()}</Suspense>
        {storageUnavailable && (
          <p>Storage unavailable. Keep this page open to retain your season.</p>
        )}
      </main>
    </>
  );
}
