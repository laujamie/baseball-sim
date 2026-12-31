import { primaryButton } from "@/components/ui/button";
import {
  blank,
  smallMarketBudget,
  resumeDraft,
  startDraft,
  type Setup,
} from "@eras/game";
import { clubLabel } from "@eras/data";
import { Header } from "./Header";
import { Home, type RosterMode } from "./Home";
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

async function prepare<T>(dialog: HTMLDialogElement, load: () => Promise<T>) {
  dialog.showModal();
  // Replaying a saved season blocks the page, so let the dialog paint first.
  await new Promise((resolve) =>
    requestAnimationFrame(() => setTimeout(resolve)),
  );
  try {
    return { loaded: await load() };
  } catch {
    alert("Couldn’t download game data. Please try again.");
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
  const {
    game,
    run,
    phase,
    controller,
    open,
    pending,
    recovery,
    storageUnavailable,
  } = useGame(source, initial);
  const [playing, setPlaying] = useState(false);
  function navigate(next: boolean) {
    setPlaying(next);
    window.scrollTo(0, 0);
  }
  const club = pending ?? { ...game, year: run?.year };
  const teamName =
    club.nickname.trim() || clubLabel(club.team, club.era, club.year);
  function savedLabel() {
    if (pending ? pending.year : run) return "season";
    if (pending ? pending.drafting : game.draftMode) return "draft";
    if (pending || game.nickname.trim() || game.draft.some((row) => row.c))
      return "roster";
  }
  const saved = savedLabel();
  async function choose(era: Setup["era"], mode: RosterMode) {
    const drafting = mode !== "sandbox";
    const reset = drafting || saved === "season" || saved === "draft";
    if (
      reset &&
      saved &&
      !confirm("Start over? This will replace your saved roster and season.")
    )
      return;
    const ready = await prepare(progress.current!, async () => {
      const slot = await open();
      await source.roster();
      return slot;
    });
    if (!ready) return;
    const { status, controller } = ready.loaded;
    // The save turned out to be unreadable. Show recovery before replacing it.
    if (status === "blocked") return navigate(true);
    if (controller.getSnapshot().run) controller.edit();
    const setup = {
      ...(reset ? blank(data) : controller.getSnapshot().game),
      era,
    };
    const budget = mode === "smallMarket" ? smallMarketBudget : undefined;
    controller.updateSetup(drafting ? startDraft(data, setup, budget) : setup);
    navigate(true);
  }
  async function resume() {
    if (pending || !run) {
      const ready = await prepare(progress.current!, async () => {
        const slot = await open();
        if (!slot.controller.getSnapshot().run) await source.roster();
        return slot;
      });
      if (!ready) return;
      const { controller } = ready.loaded;
      const { game } = controller.getSnapshot();
      const resumed = resumeDraft(game);
      if (resumed !== game) controller.updateSetup(resumed);
    }
    navigate(true);
  }
  if (!playing)
    return (
      <>
        {loading}
        <Home
          data={data}
          era={club.era}
          teamName={teamName}
          saved={saved}
          recovery={!!recovery}
          resume={resume}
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
    if (!(await prepare(progress.current!, () => source.season(game, seed))))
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
          simulate={controller.simulateAsync}
          replay={start}
          edit={controller.edit}
        />
      );
    const props = { game, source, setGame: controller.updateSetup, start };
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
