# Retrosheet data

The information used here was obtained free of charge from and is copyrighted by Retrosheet. Interested parties may contact Retrosheet at "www.retrosheet.org".

## From annual games to player cards

1. `pnpm run data:retro` caches [annual CSV archives](https://www.retrosheet.org/downloads/csvdownloads.html) under `data/retrosheet/`. The [importer](../scripts/imports/retrosheet.py) maps older franchise codes to current teams and separates starts from relief outings.
2. [Eligibility](../scripts/imports/decade.py) requires one qualifying season with the franchise in the decade. Hitters need 200 plate appearances, starters need 10 starts and 80 innings, and relievers need 20 relief outings and 30 innings. The card then pools all seasons for that franchise and role, including shorter stints.
3. [Player ratings](../packages/data/src/ratings/regression.ts) compare each stint with its own seasons’ league rates. All available appearances outside that stint in the same role supply a career baseline, including short stays and other clubs in the same year. Seasons closer to the card carry more weight. Each appearance is counted once. The baseline itself regresses toward league average. The game includes card totals, individual ratings, historical batting orders, starter assignments and workload data. The raw annual stat lines stay in the local import. Run `pnpm data:retro` to refresh older imports.
4. [Single-season opponents](../packages/data/src/build/season-clubs.ts) use Retrosheet teamstats starting orders and pitchers. Each player’s team, year and role select the stat line for the same career regression used by the player cards. Opponents do not need to qualify for the picker. [Blended opponents](../apps/research/baselines/opponents.py) are used only in research comparisons.
5. [Era windows](../packages/data/src/build/windows.ts) combine cards, opponents and [running tables](calibration.md) for 2000–09, 2010–19 and 2020–26. Use `pnpm run data:running` to regenerate just the decade running tables after a full import.
6. [The build](../apps/web/build.ts) embeds the data and fonts into the offline game. Edit the interface under `apps/web/src/`. Git excludes raw data, generated assets, audit results and bundles.

Keep the [Retrosheet notice](https://www.retrosheet.org/notice.txt) with game and data distributions.

## Reproducible imports

Both import commands verify annual ZIP files against [the SHA-256 manifest](../scripts/imports/retrosheet.sha256). Only the research commands generate comparison inputs under `data/research/`. The era audit builds the 2025 baseline from the verified local archive. Both the era and opponent audits build blended teams from annual player lines. If verification fails, check for a corrupt download or an upstream revision. Keep the original cached archives for rebuilding older versions. Update the manifest only after reviewing a new source revision.

## Platoon ratings

The importer counts regular-season plate appearances by opposing hand for every player, club, year and role. It distinguishes starts from relief appearances by game and pitcher ID. An explicit batting side takes precedence. A switch hitter listed as B bats opposite the pitcher. The UI displays S for switch hitters. A player who changes hands between seasons uses the most frequent hand for the stint.

The [split model](../packages/data/src/ratings/platoon.ts) estimates a left/right log rate ratio for each of seven events, in engine order. The league baselines pool the three windows, exclude batting seasons below 100 PA, and group pitchers by throwing hand. A player's other seasons in the same role receive half weight, decaying by 20% for each year away from the stint. A 100-opportunity prior smooths each side. The credibility of the observed difference increases with the product of left and right sample sizes divided by their sum. The event weights are tuning choices, with stronger regression for right-handed batters.

The batter supplies the league effect plus individual variation. The pitcher contributes deviations from the typical split for that throwing hand. The engine centers each adjustment on that player's smoothed historical opponent mix and normalizes the resulting matchup. Overall projections use the original factors. An average left- or right-handed batter supplies the league effect when estimating a pitcher's projected split.

Run `node apps/research/calibration/platoon-audit.ts` to compare mean log loss with and without splits. The audit trains on even years and scores odd years, then reverses the groups. It uses the evaluation year's league environment for both predictions and requires a training stint with the same franchise, decade and role. It scores the seven events and all remaining outcomes combined. Lower loss means better prediction. This tests individual projections against average opponents of a given hand, independently of manager decisions.
