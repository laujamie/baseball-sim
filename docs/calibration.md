# Scoring and runner decisions

The [running importer](../packages/data/src/import/running.ts) groups regular-season plays by decade, outs and occupied bases. The 24 states each have distributions for runner-only events, singles, doubles, strikeouts and three batted-out categories. Runner-only events can change the bases, score runs or end the inning before a plate appearance. Bottom halves from the ninth inning onward are excluded when fitting to avoid truncated walk-offs. The historical targets still include those innings. A duplicated 2019 game is counted once.

[Situational weights](../packages/data/src/ratings/situations.ts) compare event frequencies in each state with the decade average. A 100-PA league prior limits noise. Multiply the matchup by those weights and normalize it. A small adjustment to the relative odds of hits, walks and hit batters accounts for residual scoring bias. The adjustment uses 40 representative seasons per decade, seeds 100000–100039. Runs always come from plays. The explorer shows neutral estimates before game situation adjustments.

The [audit](../apps/research/calibration/era-audit.ts) compares 30 representative teams playing each other. No club gets an all-decade roster. The validation seeds are 101000–101099. Results use runs per team-game and advancement per opportunity. A steal play is one play tagged as a steal, so a double steal counts once. The tables represent league behavior. The audit's blended players have no individual [speed ratings](#individual-speed). Historical shortened games and ties remain in the targets, while simulated games play to a winner.

Run `pnpm run audit:eras` for the before-and-after check. It plays the same schedules under 2025 rules, decade-specific running alone and the complete calibration. The default uses 100 seasons per decade per model. For a shorter check, `pnpm run audit:eras 10 1000` uses ten seasons with seed offset 1000. The output in `apps/research/calibration/era-audit.json` includes historical targets, model averages and per-season scoring. The audit covers the 27 seasons from 2000 through 2026. Earlier eras have less detailed play records and are excluded from this comparison.

## Pitcher workload and batter familiarity

The [game model](../packages/engine/src/effectiveness.ts) uses [coefficients](../packages/engine/src/pitch-effects.json) fitted jointly to 2000–26 regular-season data. The [analysis below](#measuring-pitch-count-and-repeat-matchups) distinguishes first and repeat meetings while controlling for pitches already thrown. Run `pnpm audit:fatigue --export` to regenerate the checked-in coefficients.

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

## Starter pitch targets

Run `pnpm audit:hooks` after the Retrosheet import. Add `--export` to regenerate the [season table](../packages/engine/src/manager/hooks.json). The [audit](../apps/research/calibration/hook-audit.ts) uses trailing windows including the simulated year, shortened at the start of the archive. It reconstructs starter pitches from play sequences from 2000 onward. Runner-only events repeat a pitch sequence, so the importer counts the sequence only when the plate appearance ends or a runner makes the third out. Earlier counts are estimates of 3.85 pitches per batter faced. The switch in sources affects windows spanning 2000.

The ceiling is the nearest-rank 95th percentile of starts over three regular seasons. Historical averages already reflect early removals. From 2000 on, the audit [replays full schedules](../apps/research/calibration/hook-season.ts) at zero and 16 pitches of extra allowance with the same seeds. Each replay uses 30 blended clubs, 162 games per club, recorded pitches split across five rotation spots by workload, and league-average managers. The slope between those trials converts the shortfall in pitches per start into a target allowance, rounded to whole pitches. Before 2000 the audit adds back the mean shortfall from 500 neutral-team starts. The engine caps that baseline, applies manager tendencies, postseason adjustments and random variation, then caps the result again.

For each postseason start over five seasons, the audit subtracts the pitches thrown from that pitcher’s same-year regular-season average, requiring ten regular starts. Each postseason start gets one vote. It replays the matched workloads under regular rules and under playoff rules with zero and 16 pitches of additional reduction. The slope between those two trials converts the remaining observed drop into pitches of target reduction. The reduction is zero when there are no matches or the playoff rules already account for the drop.

Fresh seeds check the regular-season mean and 95th percentile and the postseason drop. The modern regular-season check uses a separate full schedule seeded with the season year. Postseason trials use 500 neutral-team starts per scenario with annual scoring rates and decade rules. The replays do not reproduce individual matchups or postseason selection. The observed percentile caps the target, so the simulated percentile can differ. Small postseason samples and estimated early workloads make historical values less precise.

On a second set of seeds (year + 100000), the mean absolute error in season averages over 2000–26 was 0.44 pitches per start. The simulations averaged 0.41 pitches above the historical means. The largest absolute error was 1.47 pitches. In separate individual-roster runs using the Dodgers preset and seeds of year, year + 42 and year + 100000, opposing starters averaged 1.73 pitches below their historical mean in 2005, 0.41 below in 2015, 0.36 above in 2024 and 0.48 above in 2026.

The earliest seasons remain much farther off. In 1895 the neutral replay averaged 103 pitches against an estimated 138. Raising the ceiling cannot prevent the five-run rule or the end of the game from ending a start.

## Measuring pitch count and repeat matchups

Run `pnpm audit:fatigue` after the Retrosheet import. The [analysis](../apps/research/calibration/fatigue/fatigue.ts) writes `estimates.json` under `data/research/fatigue/`.

The 2000–26 sample contains 3,036,878 starter and 1,763,114 relief plate appearances. Pitch count is measured before the batter’s appearance. Intentional walks, bunts, interference and missing sequences are excluded from the outcomes. Prior workload and meetings still include these plays when recorded. Hit rate includes homers. Reach counts hits, nonintentional walks and hit batters, divided by included plate appearances.

The audit estimates linear probability models separately for each role. It adjusts for pitcher by year, hitter by year, same-handed matchup by year, base/out state by year, and the number of previous meetings between these players in this game. The first workload band and first meeting are the reference groups. The sensitivity check also controls for the exact number of hitters already faced by the pitcher in that game, within each year. Estimates and approximate 95% interval half-widths are in percentage points, with uncertainty clustered by pitcher across seasons.

At 75–99 prior pitches versus 0–24, starter strikeouts changed by −0.01 points, walks by −0.54, hits by +1.69 and home runs by +0.55. Holding batters faced constant changed the hit and home run estimates to +0.30 and +0.18. The third meeting with the same hitter was associated with a 3.40-point drop in strikeouts versus the first in the main model. These are associations. Managers selectively remove struggling pitchers, high pitch counts often coincide with repeat meetings, and very long outings are rare. The estimates do not directly identify a causal fatigue curve or a short-rest penalty.

## Catcher defense

Run `pnpm audit:catchers` with the cached archives. The [audit](../apps/research/calibration/catcher-audit.ts) covers three questions.

**Do ratings hold up?** Hide a tenth of all seasons at a time and rate catchers on the rest. Then compare each pitcher’s results with different catchers in the hidden seasons. A slope of one means the rating holds up in full. The new pitcher columns keep only pairs who did not work together in any other season.

| Seasons   |  Strikeouts | New pitchers |       Walks | New pitchers | Wild pitches and passed balls | New pitchers |
| --------- | ----------: | -----------: | ----------: | -----------: | ----------------------------: | -----------: |
| 1890–1969 | 0.45 ± 0.08 |  0.64 ± 0.21 | 0.55 ± 0.05 |  0.57 ± 0.15 |                   0.94 ± 0.06 |  1.15 ± 0.18 |
| 1970–1999 | 0.73 ± 0.07 |  0.95 ± 0.18 | 0.87 ± 0.05 |  1.08 ± 0.14 |                   0.97 ± 0.05 |  0.81 ± 0.15 |
| 2000–2026 | 0.65 ± 0.05 |  0.58 ± 0.11 | 1.00 ± 0.05 |  1.11 ± 0.11 |                   1.02 ± 0.05 |  1.21 ± 0.11 |

The ± values are standard errors. The game uses 0.45, 0.55 and 1 before 1970 and 0.70, 0.95 and 1 afterward.

The audit also repeats the test with two simpler ways to judge a pitcher. The table shows how much squared error each one removes, in units of the expected noise. Higher is better.

| Pitcher baseline    | Strikeouts | Walks | Wild pitches and passed balls |
| ------------------- | ---------: | ----: | ----------------------------: |
| Careers and seasons |        237 |   601 |                           788 |
| Single seasons      |        215 |   516 |                           646 |
| Careers only        |        177 |   555 |                           781 |

Careers alone do worst on strikeouts because a pitcher’s own strikeout rate changes from year to year. The spreads in the model were chosen from 36 combinations on the same seasons. When they were chosen on even years and scored on odd years, or the reverse, the model still beat an earlier version that compared pitchers only within a season and shrank ratings afterward.

**What does inexperience cost?** Each row pools catchers across all decades, relative to regulars working with the same pitchers. The last two columns compare runners caught with the league rate for the same decades.

| Starts at catcher in the decade | Catchers | Strikeouts | Walks | Wild pitches and passed balls | Caught stealing | League |
| ------------------------------- | -------: | ---------: | ----: | ----------------------------: | --------------: | -----: |
| 80 or more                      |    1,270 |       0.0% |  0.0% |                          0.0% |           36.0% |  35.6% |
| 20–79                           |      624 |      −0.2% | +1.2% |                        +10.7% |           32.9% |  36.7% |
| Under 20                        |      864 |       0.0% | +4.4% |                        +24.0% |           28.5% |  37.3% |
| Under a quarter of all starts   |      176 |      −2.2% | +2.5% |                        +19.8% |           28.1% |  34.2% |

The last group takes priority, so its players do not appear in the other rows. Managers choose who catches, and most players with a few starts were trained catchers. Someone with no background there could do worse than these averages.

**How much does the arm matter?** Rate pitchers and catchers on alternate seasons in a decade and predict the others. The catcher’s rating deserves a weight of 0.68 on log odds in 1910–99 and 0.71 from 2000 on. Crediting the starter with the whole game lowers these slightly. The game uses 0.75, up from an earlier setting of 0.15.

### Catcher workload

Run `pnpm audit:catchers --workload` to follow each catcher’s workload using the game’s rule. The audit compares games within a player’s season for anyone with at least 60 starts since 1901, and measures hitting against the league average on the same day.

At the workload of a catcher who starts all 162 games, wOBA falls by 40 points (standard error 9) and the caught stealing rate falls by 7.6 percentage points (2.1) from an average of 36.9%. Center fielders on the same scale lose 17 points (3), so more than half of the drop is specific to catching. These figures extrapolate. The most starts at catcher in one season is 156, and managers rested catchers who were wearing down.

The game’s throwing penalty follows the estimate. The hitting penalty is a balance setting of about 60 points in the 2020s at full workload, 1.5 times the estimate. At the measured size, 150 paired seasons showed no cost to leaving a backup off the roster, because a weak backup gave away as many runs as fatigue did.

### Effect on seasons

Both tables use the auto-filled 2020s Dodgers with Will Smith catching against single-season opponents. The first covers 225 seasons, with Austin Barnes as the backup or Cody Bellinger in his place.

| Roster        |  Wins | Runs scored | Runs allowed | Smith’s OPS |
| ------------- | ----: | ----------: | -----------: | ----------: |
| With a backup | 104.8 |         901 |          636 |        .814 |
| No backup     | 103.8 |         890 |          640 |        .750 |

The second covers 150 seasons. It keeps the same bats and backup and replaces only Smith’s catching ratings.

| Catching ratings        |  Wins | Runs scored | Runs allowed |
| ----------------------- | ----: | ----------: | -----------: |
| Smith’s own             | 104.6 |         902 |          638 |
| Highest-rated regular’s | 107.2 |         900 |          611 |
| Lowest-rated regular’s  | 103.6 |         903 |          650 |
| Never caught before     | 102.3 |         904 |          665 |

Differences from the first row of each table have standard errors of about half a win and three runs, so one-win gaps are suggestive on their own.

In 25 seasons for each of seven eras, league scoring stayed within 0.02 runs per team game of the version that rated catchers one season at a time.

## Pull tendency and ground-ball singles

This study is finished and its scripts have been removed. To find them, run `git log -- apps/research/calibration/shift-study.ts`.

For each batting side, rank hitters by the share of non-bunt grounders hit to the pull side in 2018–20. Use the first location digit to distinguish right field and the right infield (3, 4, 9) from the left (5, 6, 7). Exclude ambiguous locations from the ranking. Require 100 located grounders and 100 non-bunt grounders in each comparison period. Switch hitters qualify separately by side.

Compare each hitter’s change in singles per grounder from 2021–22 to 2023–24. Among 43 left-handed hitters, the group at or above the median improved by 2.55 percentage points more than the lower group (standard error 1.50 points). For 95 right-handed hitters the difference was 1.80 points (standard error 0.81). Repeating the design around 2018 gave differences of −0.92 and −0.39 points respectively.

The sample favors established hitters. Location is a proxy for direction and the files do not record the defensive alignment. The comparison cannot separate positioning from changes in speed, contact quality or other rules. These estimates do not change player ratings.

## Pitching style matchups

Run `pnpm audit:styles` with the cached Retrosheet archives. For each year from 2004 through 2026 the [audit](../apps/research/calibration/style-audit.ts) fits pitcher styles and hitter responses using only the previous four seasons. It scores returning hitters against pitchers with at least 100 usable appearances in that window. Missing hitter splits contribute zero change.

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

This study is finished and its scripts have been removed. To find them, run `git log -- apps/research/calibration/batted`. The game’s contact coefficients come from the results below.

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

A second version of the contrast uses only classified batted outs and the card model’s 400-out prior. Log gains remain positive for non-homer hits (+21.91 in aggregate, 11 of 12 seasons improved) and home runs (+13.17, 9 of 12). The comparison still uses rolling histories rather than the cards’ decade totals. The contrast was explored after inspecting the single interactions on these same seasons. The game uses half of the fitted log-odds coefficients as a conservative design choice because the exact effect may differ with decade profiles.

Additional checks used above-average flags, excluded hitters observed on both sides in the lookback, or included fouls as contact. The single contrast still improved hits in 11 seasons when excluding hitters observed on both sides. Including fouls reduced the power/contact hit gain to +1.10 across six improved seasons. The analysis does not control for park, fielding or specific defensive alignments.

### Game calibration for contact

The batted-out version of the study also applied the rounded half-strength coefficients directly to the historical baseline without refitting its other terms. Log likelihood improved by 14.87 for hits on non-homer balls in play and 8.87 for home runs on contact. Each improved in 11 of 12 seasons. These are checks on the same evaluation years used to explore the model.

Run `pnpm audit:contact 10` for the [paired season check](../apps/research/calibration/contact-audit.ts). Each decade uses seeds 300000–300009, an auto-filled LAD roster and single-season opponents. Replays omit only the fly-ground balance in the baseline. The largest absolute changes across the three decades were 0.00342 runs per team game, 0.0217 percentage points in hits per plate appearance and 0.0084 percentage points in homers per plate appearance. All were within two paired standard errors of zero. This checks aggregate simulation drift, not individual matchup accuracy.

## Individual speed

Each hitter has a speed rating for each decade, in log odds of taking an extra base. Zero is the average runner on base. The [importer](../packages/data/src/import/speed.ts) builds it in two steps.

1. **Expected speed.** Steal attempts and triples both point to speed. The expected rating is `0.34 × ln(steal rate) + 0.18 × ln(triples rate)`, relative to the league. The triples rate counts triples among doubles and triples, which separates speed from power, and adds three league-average triples to steady short careers.
2. **The player's own record.** Every chance to take an extra base is compared with that season's league rate for the same outs, occupied bases and fielder. The rating moves from the expected value toward this record. The expected value carries a weight of 16 units of binomial variance, or about 75 chances.

Play-by-play covers 1910–66, 1980 and 2000 onward. Ratings for the 1890s, 1900s, 1970s and 1990s use only the first step, and the 1980s have one season of advances. Bottom halves from the ninth inning onward are left out because walk-offs stop runners early.

The engine picks a recorded play for the current outs and bases. It multiplies the weight of each play by `exp(effect × rating)` for every player who took an extra base on it. An average runner keeps the historical odds.

`pnpm audit:speed` rates each runner from the odd or even seasons of a decade and predicts the others. The steal rate and triples come from the whole decade. A perfectly scaled effect would match the fitted one.

| Advance                                   | Fitted effect | Engine | Gain in log loss per 1,000 |
| ----------------------------------------- | ------------- | ------ | -------------------------- |
| First to third on a single                | 1.08          | 1.07   | 10.9                       |
| Second to home on a single                | 1.12          | 1.10   | 10.0                       |
| First to home on a double                 | 1.21          | 1.19   | 16.3                       |
| Third to home on an outfield catch        | 0.55          | 0.55   | 2.5                        |
| Second to third on an outfield catch      | 0.68          | 0.69   | 4.0                        |
| Batter avoids a double play on a grounder | 0.65          | 0.64   | 4.4                        |

Rates for regulars since 2000 in seasons their ratings had not seen, by fifth of the rating:

| Advance                                   | Slowest | Predicted | Fastest | Predicted |
| ----------------------------------------- | ------- | --------- | ------- | --------- |
| First to third on a single                | 20.9%   | 20.1%     | 39.9%   | 41.4%     |
| Second to home on a single                | 54.5%   | 54.9%     | 73.6%   | 74.3%     |
| First to home on a double                 | 26.9%   | 28.9%     | 54.4%   | 55.3%     |
| Batter avoids a double play on a grounder | 44.4%   | 45.0%     | 61.5%   | 61.7%     |

The speed of the runner on first did not help predict double plays in 2015–26, so only the batter counts. Double plays do not feed the rating because they also depend on how hard the batter hits the ball. Steals keep their own [ratings](data.md#individual-steal-success).

One point of rating is worth 9 to 10.5 runs per 162 games in simulated games in the 1910s, 1950s, 2000s and 2020s (standard error 0.6). Player cards and **Optimize** use 10. Regulars have a standard deviation of about 0.35 points. Over 20 seasons each in 1905, 1925, 1955, 1985 and 2015, adding speed changed league scoring by at most 0.02 runs per team-game, within sampling error.

## Outfield range

Fast outfielders catch more balls. Each player who appeared in the outfield gets a range rating for the decade: their [speed](#individual-speed) minus that of the average outfielder, weighted by plate appearances divided by the number of positions played. The three outfielders’ ratings add up. Each point lowers the log odds of a hit on a ball in play by 0.02. The engine moves the difference between hits and fly or line outs and leaves strikeouts, walks and home runs alone.

`pnpm audit:range` compares the outs on balls in play, bunts and homers excluded, behind the same pitcher in the same season and against batters from the same side. Only the outfielder at one position differs. That removes the quality of the pitcher, and most of the effect of late substitutes entering alongside better relievers. Standard errors are clustered by pitcher and season.

| Sample       | Outs per 100 balls for each point of speed | Engine |
| ------------ | ------------------------------------------ | ------ |
| All seasons  | 0.44 (SE 0.06)                             | 0.41   |
| 1910–66      | 0.43 (SE 0.08)                             | 0.40   |
| 2000–26      | 0.48 (SE 0.08)                             | 0.42   |
| Left field   | 0.42 (SE 0.09)                             | 0.41   |
| Center field | 0.40 (SE 0.12)                             | 0.41   |
| Right field  | 0.50 (SE 0.10)                             | 0.41   |

A pitcher’s hit rate already includes the outfield that played behind them. Before rating pitchers, the [build](../packages/data/src/build/range.ts) estimates each club’s combined range for the season and adds back the hits it prevented.

One point is worth 13 to 15.5 runs per outfielder over 162 games in the 1910s, 1950s, 2000s and 2020s (standard error 0.3). Player cards and **Optimize** use 15. Over 20 seasons each in 1905, 1925, 1955, 1985 and 2015, adding range changed league scoring by at most 0.03 runs per team-game (standard error of each difference about 0.02).

This measures only the part of fielding that comes from speed. Arms, positioning, reading the ball and infield defense are not rated. An outfielder’s own catch record predicted a little more in 2000–26, but not reliably for outs overall or before 1967, so ratings leave it out. Left, center and right field count the same because rosters do not separate them.
