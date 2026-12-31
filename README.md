# Baseball Eras

Build a roster from 14 eras spanning 1895–2026, play your club’s historical schedule, and compete for a championship. Read the [game guide](docs/simulation.md), [data pipeline](docs/data.md) and [calibration notes](docs/calibration.md).

## Getting started

Use Node 24+, pnpm 12.11.2 and curl.

```sh
pnpm install --frozen-lockfile
pnpm run data:fetch
pnpm run check
pnpm run build
```

Run `pnpm run dev` for development. To deploy, serve the entire `dist/` directory over HTTP. The game loads names, positions and recorded totals for every era when you open the roster. Ratings for projections, splits and simulation load separately by era, so drafts only download the eras they use. Opponents for the selected year load when a season starts. The home screen describes a save from its own data and downloads the files it needs in the background, then restores it when you continue. The hashed files in `dist/ratings/` can be cached indefinitely.

`pnpm run data:fetch` downloads the generated data from this project's [GitHub release](https://github.com/laujamie/baseball-sim/releases) and verifies its checksum. Hosted builds should run it before `pnpm run build`. It stops if `data/retrosheet/` already has data. Pass `--force` to replace it.

To regenerate the data from the original archives, run `pnpm run data:retro` on your own machine. The importer refuses to download in CI. The first import downloads 100 annual Retrosheet archives and four consolidated files, one at a time with a five-second pause after each. The pauses alone take about nine minutes. An interrupted import resumes from the cached archives. Rerun the import only to regenerate data. Restart Vite after changing the ratings or data pipeline.

## Deploy to Cloudflare Workers

The `baseball-eras` Worker serves `dist/` with [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/). The Workers build fetches the verified release when local data is missing. It reuses existing data, so refresh it first if needed. Leave `ERAS_DATA` unset for production.

From the repository root after installing dependencies, run `pnpm run preview:workers` to serve the production build locally with Vite or `pnpm run deploy --dry-run` to check the build without publishing. The Cloudflare CLI uses a separate login from Wrangler. To update the existing Worker, sign in to the same Cloudflare account and run

```sh
pnpm exec cf auth login
pnpm run deploy
```

The Cloudflare CLI uploads the built directory directly using the name and compatibility date in [cloudflare.config.ts](cloudflare.config.ts). Cloudflare applies the [cache headers](apps/web/_headers) on deployment. Vite preview does not apply these rules.

### Automatic deployments

On pushes to `main`, [GitHub Actions](.github/workflows/check.yml) runs the checks and tests, then builds with the verified historical data and deploys to Cloudflare. Pull requests and manual runs use fake data for a deployment dry run.

Configure two [GitHub Actions repository secrets](https://github.com/laujamie/baseball-sim/settings/secrets/actions) before the first deployment.

- `CLOUDFLARE_ACCOUNT_ID` — the account that owns `baseball-eras`.
- `CLOUDFLARE_API_TOKEN` — a token scoped to that account using Cloudflare’s [Edit Cloudflare Workers template](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/).

If Workers Builds is connected, disable its automatic deployments to avoid publishing twice.

## Development checks

| Command                  | What it does                                                       |
| ------------------------ | ------------------------------------------------------------------ |
| `pnpm run check`         | Runs lint, formatting checks, TypeScript and the game tests        |
| `pnpm run lint`          | Checks TypeScript and React hooks with Oxlint                      |
| `pnpm run format:check`  | Checks formatting with Oxfmt without writing files                 |
| `pnpm run format`        | Formats source, configuration and documentation                    |
| `pnpm run typecheck`     | Runs strict TypeScript checks                                      |
| `pnpm test`              | Checks all eras and replays four full seasons and playoffs         |
| `pnpm run test:extended` | Runs the suite with full season and playoff replays in all 14 eras |

Pushes and pull requests replay the 1890s, 1960s, 1980s and 2020s. Manually running the Check workflow replays all 14 eras. Each test process loads its own copy of the generated leagues. Local runs share a temporary JSON file, and CI caches it by the data and engine sources, generator and lockfile.

These checks work before importing data. Tests set `ERAS_DATA=fake` to run on [generated leagues](packages/data/src/build/fake.ts) with invented players and statistics. After importing, run `pnpm run test:real` to repeat the data, game and web tests on Retrosheet data and compare players with their recorded statistics. CI runs tests on generated leagues, so run the real-data tests after changing an importer.

## Workspaces

| Workspace                         | Responsibility                                               | Run independently                           |
| --------------------------------- | ------------------------------------------------------------ | ------------------------------------------- |
| [`@eras/engine`](packages/engine) | Single-game simulation, manager decisions and baseball rules | `pnpm --filter @eras/engine test`           |
| [`@eras/data`](packages/data)     | Historical cards, schedules, opponent pools and ratings      | `pnpm --filter @eras/data test`             |
| [`@eras/game`](packages/game)     | Roster rules, controller, seasons and save format            | `pnpm --filter @eras/game test`             |
| [`@eras/web`](apps/web)           | React interface, browser saves and web build                 | `pnpm --filter @eras/web dev`               |
| [`@eras/research`](apps/research) | Calibration against historical outcomes                      | `pnpm --filter @eras/research audit:eras 1` |

Run `pnpm audit:catchers` to check the [catcher ratings](docs/calibration.md#catcher-defense) against the archives, and `pnpm data:catching` to regenerate them.

Run `pnpm audit:speed` to check the [speed ratings](docs/calibration.md#individual-speed), and `pnpm data:speed` to regenerate them. `pnpm audit:range` checks how speed affects [outfield defense](docs/calibration.md#outfield-range).

Run `pnpm audit:opponents 500 2024` to compare single-season players with the previous blended opponents over 500 paired seasons. See the [comparison method](docs/calibration.md#single-season-opponents).

The tests run without historical data. The development server, production build and calibration audits need historical data. `pnpm run data:fetch` covers the server and build. Audits that read the original archives need the full import. Run each workspace’s tests with `pnpm --filter <name> test`.

Import workspace packages by name. Node 24 and Vite consume their TypeScript entry points directly. The browser uses `@eras/data` for franchise metadata. Node-only loaders are exposed through `@eras/data/node` and `@eras/data/windows`. The [importers](packages/data/src/import) write the files those loaders read, and both sides share the types in [source-files.ts](packages/data/src/build/source-files.ts). Research scripts read the archives through `@eras/data/import`. Research uses the same engine and ratings as the web build and can run without React.

## Data credit

The information used here was obtained free of charge from and is copyrighted by Retrosheet. Interested parties may contact Retrosheet at "www.retrosheet.org".
