# Retrosheet data

The information used here was obtained free of charge from and is copyrighted by Retrosheet. Interested parties may contact Retrosheet at "www.retrosheet.org".

## From annual games to player cards

1. `pnpm run data:retro` caches [annual CSV archives](https://www.retrosheet.org/downloads/csvdownloads.html) under `data/retrosheet/`. The [importer](../packages/data/src/import/retrosheet.ts) maps older franchise codes to current teams and separates starts from relief outings.
2. [Eligibility](../packages/data/src/import/decade.ts) requires one qualifying season with the franchise in the decade. Hitters need 200 plate appearances, starters need 10 starts and 80 innings, and relievers need 20 relief outings and 30 innings. The card then pools all seasons for that franchise and role, including shorter stints.
3. [Player ratings](../packages/data/src/ratings/regression.ts) compare each stint with its own seasons’ league rates. All available appearances outside that stint in the same role supply a career baseline, including short stays and other clubs in the same year. Seasons closer to the card carry more weight. Each appearance is counted once. The baseline itself regresses toward league average. The game includes card totals, individual ratings, historical batting orders, starter assignments and workload data. The raw annual stat lines stay in the local import. Run `pnpm data:retro` to refresh older imports.
4. [Single-season opponents](../packages/data/src/build/season-clubs.ts) use Retrosheet teamstats starting orders and pitchers. Each player’s team, year and role select the stat line for the same career regression used by the player cards. Opponents do not need to qualify for the picker. [Blended opponents](../apps/research/baselines/opponents.ts) are used only in research comparisons.
5. [Era windows](../packages/data/src/build/windows.ts) combine cards, opponents and [running tables](calibration.md) for 14 eras from 1895–99 through 2020–26. Use `pnpm run data:running` to regenerate just the decade running tables after a full import.
6. [The build](../apps/web/build.ts) writes compressed game data to separate files under `dist/ratings/` for on-demand loading. Each player pool has a core file and a details file, listed in [cardFiles.ts](../apps/web/src/cardFiles.ts). Both store values by field to keep downloads small. Edit the interface under `apps/web/src/`. Git excludes raw data, generated assets, audit results and bundles.

Keep the [Retrosheet notice](https://www.retrosheet.org/notice.txt) with game and data distributions.

## Historical coverage

The 132 seasons run continuously from 1895 to 2026. The importer uses annual archives through 1966, for 1980 and from 2000 onward. For 1967–79 and 1981–99 it partitions the consolidated batting, pitching and team logs and joins player biographies. Those years use starting fielders for position eligibility. Regular-season value rows supply historical totals. Alternate official lines and upper or lower bounds are excluded. Short schedules and missing box scores can limit which players qualify.

A recorded zero counts as an observation. A blank removes the game from that statistic’s sample. Walks, hit batters, home runs and strikeouts each use their own reported plate appearances or batters faced. Double and triple rates use non-homer hits in games that recorded both the hit breakdown needed for that rate and total hits. Balls in play require hits, homers, walks and hit batters. The model estimates missing strikeouts within that sample at the annual league rate, bounded by available outs. The smaller the sample, the more weight the player’s other seasons and league average receive.

League rates divide each event by its own recorded opportunities. The projected sacrifice-fly share pools reported appearances across the decade. Historical cards keep the original totals and display a dash for a statistic that depends on incomplete fields. Handedness splits still use their own play-by-play sample.

The December 2026 releases predate these coverage counts. The build verifies the order, identities and workloads of its annual lines before applying [supplemental coverage](../packages/data/src/build/box-scores.json.gz) for 1895–1959. Regenerate it with `node packages/data/src/import/coverage.ts` from the verified Retrosheet archives. Fresh imports include coverage directly. The supplement stays on the build machine.

The [calendar importer](../packages/data/src/import/calendar.ts) runs with the main import. Each regular-season home record supplies one fixture, including both games of doubleheaders. League championship and World Series records supply historical hosting information.

Before 1910 a relief card needs four outings and ten innings in one season. [League membership](../packages/data/src/membership.ts) uses the American and National League franchises active in the drawn year. The importer requires a complete lineup and pitching data for every member. Relocated clubs keep stable franchise keys for roster construction and use season-specific codes on the field. Federal League and Negro League cards remain available for the player draft and sandbox. All-decade teams prioritize their franchise and fill open roles from the era by workload.

The game uses recorded matchups for historical splits. Missing pitch sequences use 3.85 pitches per batter for workload. Pre-2000 simulations use the 2000s count mix without individual pitch profiles. Running tables use 1910–19 for earlier eras, 1960–66 for the 1960s and 1980 for the 1970s through 1990s. Situational adjustments compare events with the same play sample. Season batting outcomes still come from each year's own logs.

Unknown hands default to right-handed. Where out types are sparse, the ground, fly and line out shares are 50%, 35% and 15%. Steal success uses games with both steals and caught stealing recorded. Missing earned runs suppress the individual ERA when runs were allowed or the run count is unknown. The league FIP baseline counts 70% of those unclassified runs as earned. Missing manager stints on either side of the ball receive even odds for expected wins.

## Reproducible imports

The import commands verify annual ZIP files against [the SHA-256 manifest](../packages/data/src/import/retrosheet.sha256). The era audit builds its 2025 baseline from the verified local archive. Both the era and opponent audits build blended teams from annual player lines when they run. If verification fails, check for a corrupt download or an upstream revision. Keep the original cached archives for rebuilding older versions. Update the manifest only after reviewing a new source revision.

## Publishing data

Hosted builds use a [GitHub release](https://github.com/laujamie/baseball-sim/releases) instead of downloading from Retrosheet. After regenerating the data, archive `data/retrosheet/*.json` with a `NOTICE.txt` containing the Retrosheet notice as `retro-data.tar.gz`. Publish it under a new `data-YYYY-MM-DD` tag, adding `.1` for a second release that day, then update the tag and SHA-256 in [fetch-data.sh](../scripts/fetch-data.sh). Leave old releases in place so earlier commits still build.

## Pitch sequences

The [pitch importer](../packages/data/src/import/pitches.ts) runs as part of `pnpm data:retro`. Use `pnpm data:pitches` to rebuild just the pitch files. It reads one completed regular-season plate appearance at a time because runner-only rows can repeat pitches. It skips intentional walks, unknown pitches, incomplete counts and endings inconsistent with the scored result. The matchup walk target still includes intentional walks, so simulated walks all play through the count.

Each era has twelve rows indexed by `balls × 3 + strikes`. Entries count balls, called strikes, swinging strikes, fouls, balls in play and hit batters. Foul tips, missed bunts and strikeout bunts count as swinging strikes. Automatic calls count toward the modeled pitch total.

Player profiles pool teams and seasons in each source decade, separately for hitting and pitching. Starters and relievers share a pitching profile. Each multiplier compares a player’s share with the league share, adding 600 league-average pitches or 400 classified batted outs to smooth small samples. These are modeling choices. Popups are grouped with flies because their classification varies across years. Missing profiles use the league mix. Contact outcomes start from the existing hit and home-run ratings. The model does not infer exit velocity or pitch location.

## Fly-ball and ground-ball matchups

For each hitter and pitcher, calculate the difference between fly and ground shares of classified batted outs, subtract the same difference for their source decade, and divide by two. The 400-out prior above applies once. Multiply the two players’ balances to get a single interaction. A missing or average profile gives zero.

After handedness adjustments, the engine multiplies home run odds on contact by `exp(−8.58 × interaction)`. Among the remaining balls in play it multiplies hit odds by `exp(−4.02 × interaction)`. It preserves total contact probability and the proportions of singles, doubles and triples. The existing batted-out distribution still determines ground, fly and line outs. See the [calibration results](calibration.md#batted-ball-tendencies).

## Pitching styles

The [style model](../packages/data/src/import/styles.ts) uses the same completed plate appearances as the pitch profiles. A pitcher with at least 100 such appearances gets the style with the largest scaled departure from the decade average. The six scores use excess swinging strikes, called strikes, ground outs, fly outs, fewer balls and excess balls in play. Their respective scales of 0.18, 0.12, 0.12, 0.12, 0.05 and 0.10 are modeling choices. The labels describe outcomes. They do not measure velocity, movement or pitch selection.

For strikeouts and walks separately, estimate each batter’s odds and each pitcher’s odds relative to the league after adding 100 and 150 league-average appearances respectively. Multiply the two to predict each matchup. Group observed minus expected counts by hitter and opposing style. Remove the shared error for that style and the hitter's overall error, weighting by the sum of `p × (1 − p)` over appearances. Divide the remaining count difference by that weight plus 500 to shrink sparse estimates. Recenter the resulting log weights within each hitter using the same information weights. An unseen style or unclassified arm produces no adjustment.

## Pitcher workload

The annual importer totals pitches separately for starts and relief appearances. It reads the sequence at the end of each plate appearance or when a runner makes the third out, skipping pickoff markers and automatic calls. A card divides the total by appearances for that team and role across its seasons. Single-season pitchers use their own year. Manager adjustments recorded in batters per start are converted at 3.85 pitches per batter, approximately the middle era’s average. That conversion also supplies estimated workload for research baselines and standalone games without pitch data.

## Platoon ratings

The importer counts regular-season plate appearances by opposing hand for every player, club, year and role. It distinguishes starts from relief appearances by game and pitcher ID. An explicit batting side takes precedence. A switch hitter listed as B bats opposite the pitcher. The UI displays S for switch hitters. A player who changes hands between seasons uses the most frequent hand for the stint.

The [split model](../packages/data/src/ratings/platoon.ts) estimates a left/right log rate ratio for each of seven events, in engine order. The league baselines pool available matchups across all windows, exclude batting seasons below 100 PA, and group pitchers by throwing hand. A player's other seasons in the same role receive half weight, decaying by 20% for each year away from the stint. A 100-opportunity prior smooths each side. The credibility of the observed difference increases with the product of left and right sample sizes divided by their sum. The event weights are tuning choices, with stronger regression for right-handed batters.

The batter supplies the league effect plus individual variation. The pitcher contributes deviations from the typical split for that throwing hand. The engine centers each adjustment on that player's smoothed historical opponent mix and normalizes the resulting matchup. Overall projections use the original factors. An average left- or right-handed batter supplies the league effect when estimating a pitcher's projected split.

Run `node apps/research/calibration/platoon-audit.ts` to compare mean log loss with and without splits. The audit trains on even years and scores odd years, then reverses the groups. It uses the evaluation year's league environment for both predictions and requires a training stint with the same franchise, decade and role. It scores the seven events and all remaining outcomes combined. Lower loss means better prediction. This tests individual projections against average opponents of a given hand, independently of manager decisions.

## Manager careers

Run `pnpm run data:managers` to regenerate the checked-in career table. The [importer](../packages/data/src/import/managers.ts) caches Retrosheet’s [biographical files](https://www.retrosheet.org/biofile.htm) and [team, pitching and batting logs](https://www.retrosheet.org/downloads/csvdownloads.html). It joins regular-season rows by game and team, then pools all clubs by manager ID. Eligibility requires 162 career games and at least one in the playable years.

For manager grades, estimate each club’s offense and pitching separately for each manager and year. Weight each player’s full-season rates across all clubs by plate appearances or batters faced under that manager. Approximate run values relative to an out are 0.59 for a walk or hit batter, 0.74 for a single, 1.05 for a double, 1.33 for a triple and 1.68 for a homer. Convert the difference from that season’s average rate to runs per game using league opportunities and scoring. Apply the Pythagorean win formula with exponent 1.83 to those estimated runs scored and allowed, then sum expected wins over decisions. The 1979 Chicago forfeit with no plays gets even odds.

The importer grades each career with five factors. Each factor is capped between −1 and 1 before weighting. Thresholds and weights are game design choices.

- **Roster-adjusted results (35%)**. Compare wins with expected wins for each manager, franchise and season. Cap deficits at eight wins per 162 decisions and halve remaining deficits over the first two seasons after inheriting a losing club. Add 324 neutral decisions to career totals and scale by four wins per 162.
- **Improvement (25%)**. From the second consecutive season at a club, compare each record to the franchise’s winning percentage the year before the manager took over. Move losing baselines halfway toward .500 to discount natural rebounds. When the roster projects below that baseline, only losses beyond roster expectations count against improvement. Positive credit still requires beating the baseline. A gap of a season resets the tenure. Add 324 neutral decisions and scale by .070 in winning percentage.
- **Postseason (20%)**. Count only the deepest round each year. Wild card, division series, league championship series, World Series runner-up and champion earn 0.25, 0.5, 1, 2 and 4 points respectively. Subtract a target per 162 decisions of 0.2 plus three times the difference between expected winning percentage and .500, floored at zero. Divide by five.
- **Peak (15%)**. Use the best five consecutive calendar years by wins above the midpoint of .500 and roster expectations, scaled by 50 wins. Missing seasons contribute zero.
- **Longevity (5%)**. Give full credit at 1,620 decisions in winning seasons. Each additional franchise with a winning record over at least 162 decisions adds one fifth of full credit, up to the same cap.

On the weighted scale, A starts at 55 and B at 15. D begins at −10 and F at −25. The rest earn C. The grade summarizes historical results. Roster construction, luck, coaching, schedule and playoff format all affect it. The simulation uses only the tactical tendencies below.

For each game, the comparison group is the same season with the same starting DH status. Starter adjustment equals the career mean difference in batters faced per start from those groups. A difference of at least half a batter in either direction earns the long leash or quick hook label. Bench use divides total pinch hitters by the sum of expected pinch hitters across all games. The required matchup gain decreases in proportion to the inverse of this ratio. It rises with innings remaining, a depleted bench and the distance from a close score, and falls with runners on base or the tying run in play. A projected downgrade against an average pitcher adds a separate cost for later trips through the order. These are simulation choices. Roster strength and game situations also influence the underlying observations.

Steal attempts count stolen bases plus caught stealing. Sacrifice hits serve as a proxy for bunt calls because failed attempts are not separately identified in the team totals. Each tendency divides career events by the expected total for the same seasons and DH rules, adding 20 events to both totals to temper small samples. Games without recorded totals are excluded from both sides. The simulation multiplies the weights of matching historical plays, then normalizes each base-out and event table. This changes relative odds, so simulated totals can vary with opportunities.

Player tendencies pool the source decade across clubs. Steal attempts are compared with the league rate per non-homer hit, walk or hit batter, a proxy for times on base. The attempt calculation requires both steal outcomes and the fields used to count times on base. Sacrifice hits are compared per plate appearance in games reporting sacrifice hits. Adding five attempts and three sacrifices to both observed and expected counts smooths small samples. The engine weights steals by the runner on the originating base, including on strikeouts, and sacrifices by the active hitter after any substitutions. Scores, outs, innings and matchup projections modify the odds. These are simulation estimates, not measurements of individual running speed or bunt success.

## Individual steal success

The import pools SB and CS across all teams in a player's source decade. The success estimate is `(SB + 20 × league success rate) / (SB + CS + 20)`. The engine divides the resulting odds by that decade’s league odds and applies the ratio to the target era's steal outcomes for the same base, outs and event. It rescales successful and unsuccessful plays together to preserve total attempt probability. A table with only one recorded outcome keeps that outcome.

## Speed

Run `pnpm data:speed` to regenerate `data/retrosheet/speed.json` after changing the model or importing new data. The [importer](../packages/data/src/import/speed-ratings.ts) reads play-by-play for 1910–66, 1980 and 2000 onward, and steals and triples from the decade files for every era. Ratings pool all clubs in a source decade. See [how speed is rated](calibration.md#individual-speed).

## Catcher defense

Run `pnpm data:catching` to regenerate `data/retrosheet/catching.json` after changing the model or importing new data. The [importer](../packages/data/src/import/catcher-ratings.ts) reads the consolidated team and pitching logs. They name the starting catcher for every season, so one method covers all eras. The starter gets credit for the whole game, including innings caught by a replacement.

For strikeouts, unintentional walks, and wild pitches plus passed balls, the importer compares how the same pitchers did with different catchers. It fits one regression across all seasons. Each result combines the pitcher’s career level, how far that season strayed from it, and the catcher. Rates are relative to the league that year, and batters who reached base without a homer stand in for opportunities to advance on a wild pitch.

A comparison within one season counts most. When a pitcher worked with one catcher one year and another the next, the comparison still counts, with less weight because the pitcher may have changed too. A pitcher who only ever threw to one catcher says little about that catcher. The regression does not adjust for age, ballpark or a change of clubs.

Catchers get a separate rating in each decade. The [model](../packages/data/src/ratings/catching.ts) sets how much careers, seasons and catchers typically vary, and small samples lean toward an expected rating. The result is then scaled by the [share that holds up](calibration.md#catcher-defense) in other seasons. Home runs and hits on balls in play did not repeat from one sample to another, so catchers do not affect them.

The expected rating depends on experience. Players with few starts at catcher allowed more wild pitches and walks and caught fewer runners. Players who spent most of their time at other positions did worse still. Small samples lean toward those averages instead of the league’s. A player eligible at catcher without a single start gets the lowest expectation.

Caught stealing uses Retrosheet fielding rows at catcher where available. The 1960s through 1990s include seasons that list only starters, so the whole decade credits the starting catcher with the club’s steals and runners caught. The 1890s have no caught stealing records and use the expected rating. The rate adds 60 attempts at the expected rate to moderate small samples.

## Three-factor steal success

The engine uses the active pitcher’s Retrosheet `p_cs` and `p_sb` across all clubs and pitching roles in the source decade. It adds 20 league-average attempts before calculating relative caught-stealing odds. For each base and game situation the engine multiplies historical steal odds by `runnerOdds^0.35 / (pitcherCaughtOdds^0.50 × catcherCaughtOdds^0.75)`. The catcher’s exponent is [fitted](calibration.md#catcher-defense). The other two are design weights. Missing ratings contribute a multiplier of one. These caught-stealing ratings only affect success.

## Steal attempts against the defense

The importer compares the number of steal attempts against each pitcher and catcher with the expected count for the same opportunities. The importer counts regular-season plays with runners on base that finish a plate appearance or include a steal attempt. It counts each stolen base or caught stealing, including multiple runners on a play. For each season, it groups plays by occupied bases and outs, then credits the active pitcher and catcher with the league average attempts for each opportunity. For catchers in the 1960s through 1990s it uses batters who reached base without a homer as the opportunities. Ratings pool all clubs in a source decade and use `(actual + 20) / (expected + 20)` to stabilize small samples.

Because the same play counts for both defenders, the simulation blends their ratings using `(pitcherRatio² × catcherRatio)^(1/3)`. This gives the pitcher twice the weight on the log scale. The result multiplies the existing attempt weights for both steals and caught stealing. Missing ratings are neutral. These historical rates also reflect teammates and opponents.
