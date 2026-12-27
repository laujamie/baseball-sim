# Baseball Eras

Build a roster from the 2000s, 2010s and 2020s, play a 162-game season, and compete for a championship. Read the [game guide](docs/simulation.md), [data pipeline](docs/data.md) and [calibration notes](docs/calibration.md).

## Getting started

Use Node 24+, pnpm 12.11.2, Python 3.10+ and curl. Install Ruff for Python checks with `pipx install ruff==0.15.21` or install the same version in your virtual environment.

```sh
pnpm install --frozen-lockfile
pnpm run data:retro
pnpm run check
pnpm run build
```

Open the generated `index.html` offline or run `pnpm run dev` for development. The first import downloads 27 Retrosheet archives. Rerun the import only to regenerate data. Restart Vite after changing the ratings or data pipeline.

## Development checks

| Command                 | What it does                                                   |
| ----------------------- | -------------------------------------------------------------- |
| `pnpm run check`        | Runs lint, formatting checks, TypeScript and the game tests    |
| `pnpm run lint`         | Checks TypeScript, React hooks and Python with Oxlint and Ruff |
| `pnpm run format:check` | Checks formatting with Oxfmt and Ruff without writing files    |
| `pnpm run format`       | Formats source, configuration and documentation                |
| `pnpm run typecheck`    | Runs strict TypeScript checks                                  |
| `pnpm test`             | Tests games, seasons, saves, rosters and all three eras        |

Lint and formatting work before importing data. The full check needs the generated inputs.

## Workspaces

| Workspace        | Responsibility                                                | Run independently                           |
| ---------------- | ------------------------------------------------------------- | ------------------------------------------- |
| `@eras/engine`   | Single games, pitching, runner transitions and baseball rules | `pnpm --filter @eras/engine test`           |
| `@eras/data`     | Historical cards, schedules, opponent pools and ratings       | `pnpm --filter @eras/data test`             |
| `@eras/game`     | Roster rules, controller, seasons and save format             | `pnpm --filter @eras/game test`             |
| `@eras/web`      | React interface, browser saves and offline build              | `pnpm --filter @eras/web dev`               |
| `@eras/research` | Calibration against historical outcomes                       | `pnpm --filter @eras/research audit:eras 1` |

Run `pnpm audit:opponents 500 2024` to compare single-season players with the previous blended opponents over 500 paired seasons. See the [comparison method](docs/calibration.md#single-season-opponents).

The engine tests and demos run without historical data. After installing dependencies, use `pnpm --filter @eras/engine lab 10000` for a synthetic benchmark. The data and game tests and the calibration audit need the Retrosheet import. Run each workspace’s tests with `pnpm --filter <name> test`.

Import workspace packages by name. Node 24 and Vite consume their TypeScript entry points directly. The browser uses `@eras/data` for franchise metadata. Node-only loaders are exposed through `@eras/data/node` and `@eras/data/windows`. Research uses the same engine and ratings as the offline build and can run without React.

## Follow one season through the code

1. [main.tsx](apps/web/src/main.tsx) loads the prepared data. [App.tsx](apps/web/src/App.tsx) chooses a roster editor or the season dashboard. [useGame.ts](apps/web/src/useGame.ts) keeps independent browser saves for Sandbox and Franchise.
2. [Sandbox](apps/web/src/sandbox/Sandbox.tsx) connects the player explorer to your lineup. [Clubhouse](apps/web/src/franchise/Clubhouse.tsx) starts with a franchise preset. Both editors use the same [roster rules](packages/game/src/roster.ts).
3. The [controller](packages/game/src/controller.ts) owns each session and publishes stable snapshots through React’s `useSyncExternalStore`. **Start season** calls [begin](packages/game/src/session.ts). The [season runner](packages/game/src/season.ts) draws the opponents, replaces one club with your roster and keeps the standings, pitching history and playoff bracket.
4. **Advance** runs each scheduled matchup. The [pitching manager](packages/engine/src/manage.ts) chooses arms. [simulate](packages/engine/src/simulate.ts) plays the innings, using [matchup probabilities](packages/engine/src/matchup.ts) and [era-specific runner transitions](packages/engine/src/modern.ts). [Baserunning](packages/engine/src/baserunning.ts) supplies the fallback rules.
5. [Dashboard](apps/web/src/season/Dashboard.tsx) shows the results. Reloading the page restores the roster and replays the saved seed up to the same game and playoff round.

## Where to make a change

| Change                                    | Start here                                                                                                                                                   |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Search, filter or sort players            | [useExplorer](apps/web/src/sandbox/useExplorer.ts) and [ExplorerFilters](apps/web/src/sandbox/ExplorerFilters.tsx)                                           |
| Display or compare player stats           | [PlayerExplorer](apps/web/src/sandbox/PlayerExplorer.tsx) and [PlayerDialog](apps/web/src/sandbox/PlayerDialog.tsx)                                          |
| Change which slots a player can fill      | [roster.ts](packages/game/src/roster.ts) and [selection.ts](packages/game/src/selection.ts)                                                                  |
| Edit lineup controls or season settings   | [Lineup](apps/web/src/sandbox/Lineup.tsx) and [SeasonSettings](apps/web/src/sandbox/SeasonSettings.tsx)                                                      |
| Change which players qualify for a decade | [decade.py](scripts/imports/decade.py)                                                                                                                       |
| Tune ratings or opponent strength         | [retrosheet.ts](packages/data/src/ratings/retrosheet.ts) and [profiles.ts](packages/data/src/ratings/profiles.ts)                                            |
| Change colors and spacing                 | [Shared styles](apps/web/src/style.css) and [sandbox styles](apps/web/src/sandbox/sandbox.css)                                                               |
| Verify behavior                           | [Game tests](packages/engine/tests/game.test.ts), [season and saves](packages/game/tests/play.test.ts), [sandbox tests](packages/game/tests/sandbox.test.ts) |

## Data credit

The information used here was obtained free of charge from and is copyrighted by Retrosheet. Interested parties may contact Retrosheet at "www.retrosheet.org".
