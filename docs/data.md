# Retrosheet data

The information used here was obtained free of charge from and is copyrighted by Retrosheet. Interested parties may contact Retrosheet at "www.retrosheet.org".

## From annual games to player cards

1. `pnpm run data:retro` caches [annual CSV archives](https://www.retrosheet.org/downloads/csvdownloads.html) under `data/retrosheet/`. The [importer](../scripts/imports/retrosheet.py) maps older franchise codes to current teams and separates starts from relief outings.
2. [Eligibility](../scripts/imports/decade.py) requires one qualifying season with the franchise in the decade. Hitters need 200 plate appearances, starters need 10 starts and 80 innings, and relievers need 20 relief outings and 30 innings. The card then pools all seasons for that franchise and role, including shorter stints.
3. [Player ratings](../packages/data/src/ratings/regression.ts) compare each stint with its own seasons’ league rates. All available appearances outside that stint in the same role supply a career baseline, including short stays and other clubs in the same year. Seasons closer to the card carry more weight. Each appearance is counted once. The baseline itself regresses toward league average. The game includes card totals, individual ratings, historical batting orders, starter assignments and workload data. The raw annual stat lines stay in the local import. Run `pnpm data:retro` to refresh older imports.
4. [Single-season opponents](../packages/data/src/ratings/season-clubs.ts) use Retrosheet teamstats starting orders and pitchers. Each player’s team, year and role select the stat line for the same career regression used by the player cards. Opponents do not need to qualify for the picker. [Blended opponents](../apps/research/baselines/opponents.py) are used only in research comparisons.
5. [Era windows](../packages/data/src/data.ts) combine cards, opponents and [running tables](calibration.md) for 2000–09, 2010–19 and 2020–26. Use `pnpm run data:running` to regenerate just the decade running tables after a full import.
6. [The build](../apps/web/build.ts) embeds the data and fonts into the offline game. Edit the interface under `apps/web/src/`. Git excludes raw data, generated assets, audit results and bundles.

Keep the [Retrosheet notice](https://www.retrosheet.org/notice.txt) with game and data distributions.

## Reproducible imports

Both import commands verify annual ZIP files against [the SHA-256 manifest](../scripts/imports/retrosheet.sha256). Only the research commands generate comparison inputs under `data/research/`. The era audit builds the 2025 baseline from the verified local archive. Both the era and opponent audits build blended teams from annual player lines. If verification fails, check for a corrupt download or an upstream revision. Keep the original cached archives for rebuilding older versions. Update the manifest only after reviewing a new source revision.
