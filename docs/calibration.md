# Scoring and runner decisions

The [running importer](../scripts/imports/era_running.py) groups regular-season plays by decade, outs and occupied bases. The 24 states each have distributions for runner-only events, singles, doubles, strikeouts and three batted-out categories. Runner-only events can change the bases, score runs or end the inning before a plate appearance. Bottom halves from the ninth inning onward are excluded when fitting to avoid truncated walk-offs. The historical targets still include those innings. A duplicated 2019 game is counted once.

[Situational weights](../packages/data/src/ratings/situations.ts) compare event frequencies in each state with the decade average. A 100-PA league prior limits noise. Multiply the matchup by those weights and normalize it. A small adjustment to the relative odds of hits, walks and hit batters accounts for residual scoring bias. The adjustment uses 40 representative seasons per decade, seeds 100000–100039. Runs always come from plays. The explorer shows neutral estimates before game situation adjustments.

The [audit](../apps/research/calibration/era-audit.ts) compares 30 representative teams playing each other. No club gets an all-decade roster. The validation seeds are 101000–101099. Results use runs per team-game and advancement per opportunity. A steal play is one play tagged as a steal, so a double steal counts once. The tables represent league behavior and do not include individual speed ratings. Historical shortened games and ties remain in the targets, while simulated games play to a winner.

Run `pnpm run audit:eras` for the before-and-after check. It plays the same schedules under 2025 rules, decade-specific running alone and the complete calibration. The default uses 100 seasons per decade per model. For a shorter check, `pnpm run audit:eras 10 1000` uses ten seasons with seed offset 1000. The output in `apps/research/calibration/era-audit.json` includes historical targets, model averages and per-season scoring. The audit covers the 27 seasons from 2000 through 2026. Earlier eras have less detailed play records and are excluded from this comparison.

## Pitcher workload and batter familiarity

The [game model](../packages/engine/src/effectiveness.ts) uses [coefficients](../packages/engine/src/pitch-effects.json) fitted jointly to 2000–26 regular-season data. The [analysis below](#measuring-pitch-count-and-repeat-matchups) distinguishes first and repeat meetings while controlling for pitches already thrown. Run `python3 apps/research/calibration/fatigue.py --export` to regenerate the checked-in coefficients. The normal game build needs neither NumPy nor SciPy.

- **Workload** changes hit and home-run probabilities. The model averages the two pitch-count specifications to temper the sensitivity to batters faced. It constrains both increases to be nonnegative and nondecreasing, then subtracts homers from total hits to avoid counting them twice. It interpolates between mean pitch counts within bands. The curve levels off at the last fitted point, using the 100–114 band for starters because 115+ is sparse, and 40+ for relievers. Short-rest carryover remains a separate modeling assumption.
- **Familiarity** changes strikeout probability using the main model’s meeting coefficients. It levels off at the fourth meeting for starters and the third for relievers. The game tracks completed plate appearances by hitter and pitcher within a game.
- **Centering** subtracts the historical average shift for each role so player cards retain their average performance across the observed distribution. The shifts apply after base/out normalization and are in probability units. Changes come from or go to batted outs, preserving the relative mix of out types and non-homer hits. Walk and hit-batter probabilities stay fixed. The pitch simulation uses these adjusted targets once.

## Player ratings

The [projection](../packages/data/src/ratings/regression.ts) blends a stint's observed-to-expected ratio with the player's other work in the same role across the available 1895–2026 data. Same-year and adjacent seasons receive full weight. Each additional year away from the nearest stint year retains 75% of the preceding weight, in either direction. The career baseline first regresses toward league average using the original stat-specific weights. That baseline then receives three times those weights when blended with the stint. For home runs this is 600 PA. A hitter with 200 PA gets 25% of the rating from the stint, rising to 75% at 1,800 PA. Strikeouts and walks stabilize faster. Hits on balls in play use the remaining opportunities after strikeouts, walks, hit batters and homers. Doubles and triples use shares of non-homer hits. The weights are modeling choices and may change with further validation.

Run `pnpm audit:players` for a forward comparison. Each 2003–24 team-season line with at least 200 opportunities predicts the following full season in that role across teams, requiring at least another 200 opportunities. The audit limits player history to earlier years. It compares the original ratings, the previous three-year window and the new career baseline. All three models translate to the target league environment using its observed rates. The report measures root mean squared error, treating each qualifying line equally. The selection favors returning players. It tests single-season projections, not entire decade cards. The 400+ BF relief group is too small for conclusions.

## Single-season opponents

Run `pnpm audit:opponents 500 2024` to compare 500 pairs of regular seasons using seeds 1–500. The second argument selects the opponent year. Both runs use the same decade scoring environment, balanced schedule and Dodgers franchise preset in place of the historical Dodgers. The changes affect only the other 29 teams. Historical team wins and player workloads are scaled to 162 games. Each error measures the absolute difference between a simulated average and its historical target, averaged across clubs or player stints.

The player audit counts a traded player separately for each club and separates starting and relief work. Missing players receive zero workload. Rate comparisons use only names present in both models for the same club and role, with at least 200 actual PA or 150 actual BF. The old model assigns names to blended workloads. Its lines describe what appeared in the game log. They cannot measure the talent of the named players. Both models use the target season in their inputs, so this measures historical fit rather than predictive accuracy.

In 500 paired 2024 seasons, individual opponents reduced mean absolute workload errors from 176.43 to 7.69 PA, 7.33 to 0.25 starts and 15.27 to 3.73 relief appearances. For 228 matched hitter stints, home run error fell from 2.91 to 2.70 per 600 PA. Strikeout rate error for 308 matched pitching stints was essentially unchanged at 1.42 percentage points. Opponent win error increased from 3.32 to 4.34 wins. League scoring moved from 4.47 to 4.50 runs per team-game against a 4.39 historical target. The Dodgers preset averaged 106.33 wins, down from 107.77. Other years have been smoke-tested but these comparisons cover only 2024.

## Measuring pitch count and repeat matchups

Run `python3 apps/research/calibration/fatigue.py` with NumPy and SciPy installed after the Retrosheet import. The [analysis](../apps/research/calibration/fatigue.py) writes annual arrays and `estimates.json` under `data/research/fatigue/`. Add `--reuse` to refit from the arrays when the inputs and extraction code are unchanged.

The 2000–26 sample contains 3,036,878 starter and 1,763,114 relief plate appearances. Pitch count is measured before the batter’s appearance. Intentional walks, bunts, interference and missing sequences are excluded from the outcomes. Prior workload and meetings still include these plays when recorded. Hit rate includes homers. Reach counts hits, nonintentional walks and hit batters, divided by included plate appearances.

The audit estimates linear probability models separately for each role. It adjusts for pitcher by year, hitter by year, same-handed matchup by year, base/out state by year, and the number of previous meetings between these players in this game. The first workload band and first meeting are the reference groups. The sensitivity check also controls for the exact number of hitters already faced by the pitcher in that game, within each year. Estimates and approximate 95% interval half-widths are in percentage points, with uncertainty clustered by pitcher across seasons.

At 75–99 prior pitches versus 0–24, starter strikeouts changed by −0.01 points, walks by −0.54, hits by +1.69 and home runs by +0.55. Holding batters faced constant changed the hit and home run estimates to +0.30 and +0.18. The third meeting with the same hitter was associated with a 3.40-point drop in strikeouts versus the first in the main model. These are associations. Managers selectively remove struggling pitchers, high pitch counts often coincide with repeat meetings, and very long outings are rare. The estimates do not directly identify a causal fatigue curve or a short-rest penalty.

## Pull tendency and ground-ball singles

Run `python3 scripts/imports/shift_study.py` after importing Retrosheet. For each batting side, rank hitters by the share of non-bunt grounders hit to the pull side in 2018–20. Use the first location digit to distinguish right field and the right infield (3, 4, 9) from the left (5, 6, 7). Exclude ambiguous locations from the ranking. Require 100 located grounders and 100 non-bunt grounders in each comparison period. Switch hitters qualify separately by side.

Compare each hitter’s change in singles per grounder from 2021–22 to 2023–24. Among 43 left-handed hitters, the group at or above the median improved by 2.55 percentage points more than the lower group (standard error 1.50 points). For 95 right-handed hitters the difference was 1.80 points (standard error 0.81). Repeating the design around 2018 gave differences of −0.92 and −0.39 points respectively.

The sample favors established hitters. Location is a proxy for direction and the files do not record the defensive alignment. The comparison cannot separate positioning from changes in speed, contact quality or other rules. These estimates do not change player ratings.

## Pitching style matchups

Run `pnpm audit:styles` with the cached Retrosheet archives. For each year from 2004 through 2026 the [audit](../scripts/imports/audit_styles.py) fits pitcher styles and hitter responses using only the previous four seasons. It scores returning hitters against pitchers with at least 100 usable appearances in that window. Missing hitter splits contribute zero change.

Across 3,235,104 eligible plate appearances, adding the style adjustment improved binary log likelihood by 31.83 for strikeouts and 12.99 for walks. Each improved in 18 of 23 seasons. The gains per appearance are small. The comparison uses separate batter and pitcher odds for each event. It does not test the full game’s joint normalization, platoon effects or decade-long profiles. The six-style design was explored on a subset of these seasons, so this is a forward check with some model selection on the evaluation years.

### Should styles affect hits and home runs?

Direct hitter splits against the six pitching styles remain off for both contact outcomes. The same four-year forward test over 2004–26 gave the following results. Positive log likelihood gain means the style model predicted the held-out outcomes better. Each outcome uses its own returning players and denominator.

| Outcome                                  | Opportunities | Seasons improved | Log likelihood gain |
| ---------------------------------------- | ------------: | ---------------: | ------------------: |
| Non-homer hit per non-homer ball in play |     2,167,612 |          8 of 23 |              −13.80 |
| Home run per fair contact                |     2,260,971 |         14 of 23 |               +1.93 |
| Home run per plate appearance            |     3,235,104 |         14 of 23 |               +2.46 |

Run `pnpm audit:styles --contact` for the first two rows and `pnpm audit:styles --hr-per-pa` for the last. Contact includes decoded balls put in play, excluding bunts and interference. The last row uses all eligible decoded plate appearances, including strikeouts and walks. The audit uses league priors of 450 and 900 opportunities for batter and pitcher hit rates, and 200 and 350 for homer rates. The style shrinkage is the same as for strikeouts and walks. Both checks use the same seasons, so they are correlated.

The home run adjustment changed predictions by an average absolute 0.0105 percentage points per plate appearance. The gain is small and uneven across seasons. The squared probability error also worsened for hits in play and improved slightly for homers. These tests address the extra value of individual hitter splits against the six styles after accounting for each opponent’s baseline. They do not rule out finer interactions between batted-ball tendencies.

### Batted-ball tendencies

Run `pnpm audit:batted` with NumPy and the annual Retrosheet archives. The [audit](../scripts/imports/audit_batted.py) caches decoded regular-season observations in `data/research/batted`. Use `--rebuild` after changing the archives or extraction logic. This is a research comparison and does not alter the game.

Each season uses the previous four seasons of player history. Require at least 100 decoded appearances on each side. Exclude bunts and interference from fair contact. Estimate logistic models on 2004–14, freeze the coefficients and score 2015–26. Both sides of every comparison include batting and throwing hands, same-side matchups, historical home run and non-homer hit rates for both players, the six pitching styles and the individual tendencies involved. Each candidate adds a product of batter and pitcher tendencies. The pull test allows a separate effect by pitching style.

Fly balls include popups. Power is home runs per fair contact. Pitcher contact is balls put in play per swing. Pull share uses the first location digit on contacts assigned to either side of the field (3, 4, 9 or 5, 6, 7), assuming switch hitters bat opposite the throwing hand. Center tendencies against the prior four seasons and add 200 league-average opportunities. Use the same hit and home run priors as the contact audit above.

| Added interaction                             | Non-homer hits, log gain | Seasons improved | Home runs, log gain | Seasons improved |
| --------------------------------------------- | -----------------------: | ---------------: | ------------------: | ---------------: |
| Fly-ball rates                                |                   +26.52 |               11 |              +12.83 |                9 |
| Ground-ball rates                             |                   +27.56 |               10 |              +10.55 |                7 |
| Hitter power and pitcher contact              |                    +3.55 |                9 |               −0.55 |                5 |
| Pull share and pitching style                 |                    +1.05 |                6 |               −3.30 |                4 |
| Fly and ground rates as separate interactions |                   +27.37 |               11 |              +12.82 |                7 |
| Single fly–ground contrast                    |                   +28.89 |               11 |              +12.26 |                7 |

The sample includes 1,012,272 fair contacts and 965,281 non-homer balls in play. The contrast uses half the difference between each player's centered fly and ground rates. Its product has a negative coefficient for both outcomes. Similar tendencies reduce the estimated odds relative to the main effects and opposite tendencies raise them. This does not establish which matchup has higher absolute odds. The two separate adjustments capture much of the same signal.

With `--mode outs`, the contrast uses only classified batted outs and the card model’s 400-out prior. Log gains remain positive for non-homer hits (+21.91 in aggregate, 11 of 12 seasons improved) and home runs (+13.17, 9 of 12). The comparison still uses rolling histories rather than the cards’ decade totals. The contrast was explored after inspecting the single interactions on these same seasons. The game uses half of the fitted log-odds coefficients as a conservative design choice because the exact effect may differ with decade profiles.

Additional checks are available through `--mode binary` (above-average flags), `--mode one-side` (exclude hitters observed on both sides in the lookback) and `--mode swings` (include fouls as contact). The single contrast still improved hits in 11 seasons when excluding hitters observed on both sides. Including fouls reduced the power/contact hit gain to +1.10 across six improved seasons. The analysis does not control for park, fielding or specific defensive alignments.

### Game calibration for contact

The `game` rows of `pnpm audit:batted --mode outs` apply the rounded half-strength coefficients directly to the historical baseline without refitting its other terms. Log likelihood improved by 14.87 for hits on non-homer balls in play and 8.87 for home runs on contact. Each improved in 11 of 12 seasons. These are checks on the same evaluation years used to explore the model.

Run `pnpm audit:contact 10` for the [paired season check](../apps/research/calibration/contact-audit.ts). Each decade uses seeds 300000–300009, an auto-filled LAD roster and single-season opponents. Replays omit only the fly-ground balance in the baseline. The largest absolute changes across the three decades were 0.00342 runs per team game, 0.0217 percentage points in hits per plate appearance and 0.0084 percentage points in homers per plate appearance. All were within two paired standard errors of zero. This checks aggregate simulation drift, not individual matchup accuracy.
