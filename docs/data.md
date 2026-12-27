# Retrosheet data

The information used here was obtained free of charge from and is copyrighted by Retrosheet. Interested parties may contact Retrosheet at "www.retrosheet.org".

## From annual games to player cards

1. `pnpm run data:retro` caches [annual CSV archives](https://www.retrosheet.org/downloads/csvdownloads.html) under `data/retrosheet/`. The [importer](../scripts/imports/retrosheet.py) maps older franchise codes to current teams and separates starts from relief outings.
2. [Eligibility](../scripts/imports/decade.py) requires one qualifying season with the franchise in the decade. Hitters need 200 plate appearances, starters need 10 starts and 80 innings, and relievers need 20 relief outings and 30 innings. The card then pools all seasons for that franchise and role, including shorter stints.
3. [Player ratings](../packages/data/src/ratings/regression.ts) compare each stint with its own seasons’ league rates. All available appearances outside that stint in the same role supply a career baseline, including short stays and other clubs in the same year. Seasons closer to the card carry more weight. Each appearance is counted once. The baseline itself regresses toward league average. Annual records stay in the local import. Only the ratings and historical card totals ship in the game. Run `pnpm data:retro` to refresh older imports. Active saves use their original ratings until a new season starts.
4. [Representative opponents](../scripts/imports/opponents.py) divide each team-season's workload across nine hitters, five starters and eight relievers. Short stints contribute to these slots even when they do not qualify for a card.
5. [Era windows](../packages/data/src/data.ts) combine cards, opponents and [running tables](calibration.md) for 2000–09, 2010–19 and 2020–26. Use `pnpm run data:running` to regenerate just the decade running tables after a full import. Older in-progress saves retain the 2025 fallback rules.
6. [The build](../apps/web/build.ts) embeds the data and fonts into the offline game. Edit the interface under `apps/web/src/`. Git excludes raw data, generated assets, audit results and bundles.

Keep the [Retrosheet notice](https://www.retrosheet.org/notice.txt) with game and data distributions.

## Reproducible imports and saves

Both import commands verify annual ZIP files against [the SHA-256 manifest](../scripts/imports/retrosheet.sha256). The full import always rebuilds the 2025 fallback tables. If verification fails, check for a corrupt download or an upstream revision. Keep the original cached archives for rebuilding older versions. Update the manifest only after reviewing a new source revision.

The offline build fingerprints the packaged ratings, schedule, opponents, running tables and 2025 fallback. Saves record that fingerprint and the simulation model version. Bump `modelVersion` in [session.ts](../packages/game/src/session.ts) when the same inputs and seed could produce different results. The [pre-versioning save](../packages/game/tests/fixtures/franchise-v2.json) captures the original offline build’s roster and progress. Keep its expected results fixed when testing compatibility.
