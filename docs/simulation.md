# Playing Baseball Eras

## Sandbox and player explorer

Choose Draft, Small Market or Sandbox on the home screen, then choose your opponents’ era. The browser keeps one local save, including unfinished roster edits.

In Draft, each of the 26 picks draws a random team and era with at least one eligible player. Pick a hitter or pitcher from that combination. You have three rerolls across the entire draft. Each player reroll draws a different team and era combination. The current draw and remaining rerolls are saved. Picks are final, but you can still adjust your batting orders, bench, rotation and bullpen.

Small Market adds a budget of 65 points for all 26 players. Each card costs 1 to 5 points based on its projected rates in your league era. [Costs](../packages/data/src/ratings/costs.ts) rank hitters, starters and relievers separately across all source eras. The top 5% cost 5 points, the next 10% cost 4, the next 20% cost 3, the next 30% cost 2 and the rest cost 1. Position and playing time do not affect the cost. Each pick must leave at least one point for every other open slot, and every draw includes someone you can afford. The league era is locked because it sets the costs. Unspent points have no effect.

In Sandbox you can build freely.

- Choose a team name, which franchise to replace in the standings, and a simulation era. The team name appears on the banner and the replaced club’s abbreviation identifies the team in standings. The opponent year comes from the simulation window.
- Browse all 14 player windows at once or filter by source era, franchise, role or position. Select column headings to sort. Hitters show AVG, OBP, SLG and OPS. Pitchers show FIP, WHIP, strikeouts, walks and home runs per nine innings. Historical mode includes actual home runs or ERA. A dash means an input is unavailable. Select the player to see which box-score fields are incomplete. Projected ratings use the available sample for each stat. Projected mode estimates rates against an average opponent in the selected era, including home runs per 600 PA for hitters. The projections use league shares of official at-bats and sacrifice flies and the league ratio of recorded outs to plate appearances without a hit, walk or hit batter. FIP uses the source decade’s constant for historical cards and the target decade’s constant for projections. PA and IP always reflect historical playing time. Select a name to inspect the card and pin one card to compare with the next.
- Add a card to the first eligible empty slot, preferring a field position over DH, or select an exact slot to fill or replace. Each MLB player can bat once and pitch once across all source eras. Fill open slots keeps existing picks and prioritizes workload with the replaced franchise in the simulation era. Auto-order sorts hitters by hits plus walks plus total bases per opportunity against average opposition. It is a heuristic. Arrows adjust batting order, starting order and bullpen assignments.
- Fill all 26 slots to start. A saved incomplete lineup retains its source years and position assignments. The same season and postseason rules apply in both modes.

## Play a franchise season

1. Choose one of 14 eras from 1895–99 through 2020–26 and a franchise. Single season draws opponents from one year in the era, weighted by games played. All-decade teams feature each franchise’s most-used players. Both modes draw only years in which your replacement club played. The drawn year sets the schedule, postseason format and league membership, including expansion, contraction, relocations and league changes. The selected decade sets the rules of play for both teams. All-decade teams fill vacancies from the same era. Starting a new season automatically gives you a fresh set of matchups.
2. Start with the filled roster or select any name to browse replacements across all franchises in the window. The preset prefers high-workload players from the selected club, with other clubs filling holes. Eligibility uses regular-season fielding appearances within the franchise and decade, with LF, CF and RF grouped as OF. Any hitter can DH. One Retrosheet ID may appear once per side of a two-way roster. Players are not removed from opposing teams.
3. Reorder the nine hitters and five starters. The first two bullpen slots designate closer and setup preferences. The manager considers game state and rest. The roster locks at first pitch. Player rates in the editor assume league-average opponents. Position tags constrain selection. Only catchers have defensive ratings. There are no injuries. Only Small Market has a budget.
4. Play one game, 14 games or the remainder. Your club plays the games recorded in [Retrosheet](https://www.retrosheet.org/downloads/csvdownloads.html) for that year, including doubleheaders. Clubs may finish with different totals. Historical ties play to a decision. Standings use winning percentage, then head-to-head, division and other same-league records, run differential and a seeded draw. There are no extra tiebreaker games. Elimination estimates appear only for equal-length schedules with a conventional race.
5. Check Playoffs for the selected year’s format. Play one game per active series or finish the round. Select a series and score to review scoring plays, play-by-play and box scores. The manager prioritizes the first rested starter in rotation order. On fixed five-man rotations, a spare fifth starter joins the eight relievers as a long relief option. He can still start when the schedule requires it, and recent outings count toward rest. There is no automatic runner in the postseason. Only revealed games count toward playoff totals. Play another season keeps your roster and draws another eligible year.

### Postseason by year

- Through 1902 each league awards a pennant. The top two NL clubs also contest the Temple Cup in 1895–97 and the Chronicle-Telegraph Cup in 1900.
- In 1903 and 1905–68, pennant winners meet directly in the World Series. It takes five wins in 1903 and 1919–21, four otherwise. There is no series in 1904.
- Starting in 1969, division winners play a League Championship Series, best of five through 1984 and seven thereafter. In 1981 the two half-season winners in each division meet first in a best-of-five Division Series. Under the [revised split-season rules](https://milkeespress.com/postseason.pdf), a sweep of both halves gives the other spot to the second-half runner-up, who hosts only the opener.
- The 1994 strike ends the season without playoffs. From 1995 each league sends three division winners and at least one Wild Card to the postseason. Through 2011 the Wild Card avoids its own division in the Division Series.
- In 2012–19 and 2021 two Wild Cards per league play one elimination game. In 2020 the three division winners, three runners-up and two Wild Cards play best-of-three opening series in each league.
- From 2022 the top two division winners get byes. Seeds 4 and 5 play for a meeting with seed 1, and seeds 3 and 6 play for a meeting with seed 2. The higher seed hosts the best-of-three Wild Card Series.

The [postseason rules](https://www.mlb.com/news/baseball-postseason-format-changes) use simplified rest days and statistical tiebreakers. The simulation uses record-based division seeding in 1995–97 and does not model neutral parks. World Series opening hosts follow the historical league through 2016 and regular-season record thereafter. Unplayed games in early series use an estimated home order.

6. The browser-local save stores your roster and progress when storage is available. Reopening the same file in the same browser reconstructs the season. Resetting the roster or changing the window or franchise replaces those selections.

## Platoon lineups

Once all 26 slots are filled, select **vs RHP** or **vs LHP** to set the order and bench for that opposing starter. Both orders initially match. Use **Start** to promote a reserve and use the arrows to reorder hitters. **Optimize** maximizes combined projected OPS plus the value of the catcher’s defense while filling every position, then orders the nine by projected OPS. **Copy from** replaces the selected order with the other one. The rotation and bullpen are shared.

A roster replacement applies to both orders. If the new player cannot cover the other order’s position, that order is optimized again. Removing a card in Sandbox returns the roster to a single draft based on the visible order. Replace the player directly to keep separate orders.

In the explorer and franchise picker, choose Overall or a split. LHP and RHP identify opposing pitchers. LHB and RHB identify opposing batters. Pitching split percentages use batters faced (BF), including K-BB% for strikeout rate minus walk rate. Historical stats show recorded outcomes. Projected stats account for sample size and the selected era. When an early card plays in a later era, projections and games pull its event multipliers toward league average. Each decade of separation up to the 1980s closes 7.5% of the original gap for batters and 3.125% for pitchers, capped at 60% and 25%. This game balance setting leaves same-era play and historical stats unchanged. The starting order stays in place after a pitching change. Pinch hitters and switch hitters respond to the new pitcher.

## Choose a manager

In Draft, choose one of three random managers before your first player. The choices are independent of team and era. Before locking in a manager, you can spend one of your three rerolls to replace all three candidates once. In Sandbox, choose any manager before starting the season. Search by name or filter by style. Managers are grouped by career grade from A to F. Grades combine roster-adjusted results, improvement over inherited teams, playoff runs, the best five-year stretch and sustained winning. C is the neutral grade. Grades are descriptive and have no effect on the simulation. The selection stays in effect through the playoffs.

Each manager has one career record across all teams and eras, starting in 1895. To qualify, a manager must have managed a regular-season game in 1895–2026 and at least 162 regular-season games overall. Retrosheet credits the person managing each game, including acting managers. This can differ from official career records. Records show wins and losses, followed by ties when applicable.

Starter workloads and pinch-hitter use are compared with the league in the same seasons under the same DH rules. A quick hook gives relievers more work and can leave them tired the next day. A pinch-hitter usage rating of 120% means the manager historically used 20% more pinch hitters than expected. Frequent bench users accept a smaller projected advantage. These settings approximate career tendencies. Wins and losses do not boost player ratings.

Arrows show how often managers attempt steals and sacrifice bunts relative to league average. A manager at 125% for steal attempts sends runners more often. Managers weigh each runner’s steal history, the score, inning, outs and the hitter’s power against the current pitcher. A frequent base stealer in a tie gets more chances than a cautious runner protecting a large lead. Stealing third with two outs is discouraged. The manager influences how often runners go. The current pitcher and catcher also affect whether runners go. Sandbox player details show steal attempts against each defender as a percentage of expected attempts. For example, 80% means runners attempted 20% fewer steals than expected for the same seasons, occupied bases and outs. The pitcher carries twice the weight of the catcher in this decision.

Once a runner goes, the active catcher has the most influence on success, followed by the pitcher on the mound and then the runner. The game raises their relative odds to the powers 0.75, 0.50 and 0.35 respectively. The [catcher’s weight](calibration.md#catcher-defense) follows the historical records. The other two are simulation settings. Each rating pools all clubs in the player’s source decade and leans toward league average for small samples. The current pitcher’s rating applies even if someone else allowed the runner to reach. Sandbox player details show the historical totals before adjustment.

Sacrifices are more likely when a single run matters, particularly in a late tie with nobody out and a weak hitter at the plate. Strong matchups, large margins and an out already recorded discourage bunting. Managers never sacrifice with two outs. Recorded sacrifice hits approximate bunt use because team totals omit failed attempts. These tendencies apply to your team during the regular season and playoffs.

Choose League average for neutral tendencies.

## Pitch counts and fatigue

A starter’s pitch target starts with the pitcher’s historical pitches per start. The manager’s hook tendency and a small amount of game-to-game variation shift that target. A long plate appearance uses more of the budget than a first-pitch out. The manager checks between batters, so a pitcher can finish above the target. The [season calibration](calibration.md#starter-pitch-targets) adds an allowance for starts cut short by other rules and caps the target at the 95th percentile of regular-season workloads over the last three seasons, including the season being simulated. Managers avoid starting a new inning within eight pitches of the target. Five runs end a regular-season start. In October, the manager applies a season-specific reduction before the final cap, and four runs or three runs with two aboard trigger a change. Pitching minimums and bullpen availability still apply.

In a close game late, managers look for another reliever at 27 pitches. In lower-pressure situations they allow at least 39 pitches before a workload change within an inning, with more room for long relievers. From 2020 onward, a pitcher must face three batters or finish the inning. In earlier seasons, a pitcher can leave after one batter. In close games from the seventh inning on, a manager may replace a short reliever (under 19 historical pitches per appearance) if a rested arm reverses a platoon disadvantage and improves the projected matchup against the next hitter. If the bullpen runs out, the last pitcher stays in.

Pitches add up across outings on the same day. A reliever who threw 27 or more yesterday or pitched two days in a row is less likely to be used today. Single-season opponents hold relievers out for one rest day after 27 pitches and four after 39. These are simulation settings.

**Pitcher workload** affects hits and home runs. The engine uses pitches already thrown, including unrecovered pitches from a recent outing. Starters and relievers have separate curves. For a starter, the chance of a hit rises by about one percentage point between 11 and 85 pitches, including a 0.37-point increase in home runs. Workload does not automatically increase walks.

**Batter familiarity** affects strikeouts. Facing the same starter a second time reduces strikeout probability by about 2.36 percentage points compared with the first meeting. The third meeting reduces it by 3.40 points compared with the first. These shifts do not stack. A pinch hitter starts fresh, and changing pitchers starts a new matchup. Steals and other runner-only plays do not count as meetings. Both adjustments are centered on historical usage, so a fresh matchup can favor the pitcher relative to the card’s overall projection.

Short rest can bring the decline forward. All pitches from an earlier appearance today count toward the workload, as do half of yesterday’s pitches if that was the last outing. After one full rest day, only outings of at least 35 pitches carry over, at one quarter of the original count. After two full rest days the pitcher starts fresh. The box score shows only pitches thrown in the current game.

## Designated hitters

Both teams follow the same [DH rule](https://www.mlb.com/glossary/rules/designated-hitter-rule) throughout the regular season and playoffs, including the World Series. Pitchers bat through the 1960s. From the 1970s through the 2010s, both teams use a DH when the home club belongs to the AL. Every game in the 2020s uses a DH, including games on the 2021 schedule.

In games without a DH your eight fielders keep their relative order, the pitcher bats ninth and the DH joins the bench. Relievers inherit the pitcher’s batting spot. Pinch-hitting for a pitcher requires another available arm, who takes over when the club returns to the field. The game does not model double switches or voluntarily giving up the DH. Pitcher batting ratings use Retrosheet batting lines from the simulation decade, regressed toward other pitchers. Pitchers without a batting line use the era’s pitcher average.

## Bench and pinch hitting

All eras use 26 slots throughout the season and playoffs, including September. Choose nine starters, four bench hitters, five starting pitchers and eight relievers. Any hitter can take a bench slot. Autofill prefers your franchise, then catcher coverage and versatility. Use Start on a bench row to swap with an eligible starter before the season.

Managers can pinch-hit in any inning. After five innings in the regular season, they keep the starter at bat if he would pitch another inning. They still consider a pinch hitter when a runner is in scoring position and one swing could tie the game or break a tie, or from the seventh inning on when tied or behind. A bases-loaded rally in the fifth can justify a switch that a routine eighth-inning at-bat would not. The score, outs, runners, reserves left and cost of losing a strong hitter for later at-bats all affect the decision. They compare projected outcomes against the current pitcher and favor hits with a runner in scoring position in a tie. A reserve must cover the starter’s position or replace the DH or pitcher. Box scores list pinch hitters (PH) below the players they replaced. Season totals include all four reserves (BN).

## Catchers

**Rest.** Catching every day wears a player down, so your catcher needs about one day off in four during the regular season. With a backup on the roster, the manager handles this for you. Over 162 games the starter catches about 130. The backup also starts one game of each doubleheader. A backup can be a reserve, your DH, or another starter if they can trade places or a reserve can cover the open position.

Without a backup, your catcher starts every game. Each start adds to their workload and each day off takes away two and a half starts. Hitting and throwing decline gradually once the workload passes 12. By the end of a full season power is down by about a third, and the season OPS ends up roughly 70 points lower. All-decade opponents follow the same rules. Single-season opponents already rest their catchers in the recorded lineups. In the playoffs your catcher plays every game at full strength.

**Defense.** The catcher affects the pitchers on your staff in four ways.

- Strikeouts and walks, from receiving and calling pitches
- Wild pitches and passed balls
- How often runners try to steal
- How often they are caught

The roster shows the combined value as runs saved over 130 starts, compared with an average catcher. Most regulars fall between −20 and +20. Players who rarely caught are eligible at the position, but they rate about 30 to 40 runs below average. Select a player to see each rating and how many games they started at catcher in that era.

## Single-season opponents

All opponents draw from the same year. Each team starts at a random point in its historical schedule and cycles through its batting orders and starting pitchers. When pitchers bat, opponents keep the recorded pitcher’s slot when available. If a DH is in use and the recorded order calls for the pitcher to bat, a reserve fills the slot. The four most-used available hitters outside the starting nine form the bench. Opponent fielding assignments are inferred from recorded franchise positions in the decade. There are no calendar-based trade restrictions.

A tired starter can be replaced by a rested teammate. Playoff starts favor rested pitchers with the most historical starts. Relievers earn a share of each simulated relief appearance proportional to their historical games in relief. Each appearance costs one share of a game. The manager picks up to eight available relievers who are furthest behind their targets, reserving upcoming starters. Reliever choices weigh rest, leverage, saves, estimated holds and matchups against the next three active hitters.

## How a game works

### How the engine chooses a plate outcome

Each Retrosheet game rolls one pitch at a time. The **P** column in the box score shows pitches thrown. Postseason play-by-play shows each sequence in order. For example, `BCSFFX` means ball, called strike, swinging strike, two fouls and a ball in play. The two fouls keep the count at 1–2. An `H` ends the appearance with a hit batter.

The engine first estimates how often the matchup should produce each of ten outcomes over many plate appearances. Those estimates guide each pitch.

1. **Start with the era.** In [matchup](../packages/engine/src/matchup.ts), each event starts with its league frequency. Multiply by the hitter’s factor and the pitcher’s factor for that event. A factor of 1 leaves the weight alone. A pitcher’s factor measures what they allow. When both hands are known, the first seven events also get a handedness adjustment relative to each player’s usual opponents. The hitter’s results against the pitcher’s [style](data.md#pitching-styles) also adjust strikeout and walk weights before normalization. Sandbox shows the style on pitcher cards when enough data is available. Projections against a league-average opponent remain neutral to style.
2. **Convert weights to probabilities.** First, the [fly-ball and ground-ball matchup](data.md#fly-ball-and-ground-ball-matchups) adjusts hit and homer odds within contact. Similar tendencies slightly lower those odds and opposing tendencies raise them. The adjustment disappears against an average opponent. Divide every weight by the sum of all ten. For example, suppose home runs start at 3%, the hitter has a 2× home-run factor and everything else is neutral. The home-run weight becomes 0.06. The other weights still total 0.97, so the home-run probability is 0.06 / 1.03 ≈ 5.83%. The engine caches this distribution for the hitter and pitcher.
3. **Account for runners and outs.** When available, [situational multipliers](../packages/data/src/ratings/situations.ts) compare each event’s frequency in the current state with its era frequency. Adding 100 league-average plate appearances reduces the influence of small samples. Events that put the hitter on base also get a [calibration adjustment](calibration.md). The engine multiplies the cached probabilities by these factors and divides by the new total.
4. **Choose a pitch.** The [pitch model](../packages/engine/src/pitches.ts) starts with the era’s pitch frequencies for the current count, then applies each player’s relative tendencies. A called strike and a swinging strike both advance the count. Four balls produce a walk and three strikes produce a strikeout.
5. **Resolve contact.** When the batter puts a ball in play, only hits and batted outs remain possible. The engine draws among those seven outcomes in proportion to their matchup probabilities. The players’ ground, fly and line tendencies divide the batted outs among the three trajectories. This affects opportunities for double plays and sacrifice flies.

### How the pitch model stays calibrated

For each of the 12 counts the engine works backward from 3–2 to estimate the chance of eventually walking, striking out, getting hit or putting the ball in play. Suppose the pitch mix alone would give a hitter a 10% chance of walking, but the matchup calls for 8%. A fourth ball then gets a weight of 0.08 / 0.10 = 0.8. At earlier counts the engine considers all four possible endings after each pitch and uses their probabilities to average the four weights. It draws a fresh pitch at every step. A two-strike foul returns to the same count.

Standalone simulations without pitch tables use a single draw from the ten projected outcomes. Runner-only plays happen before the pitch sequence.

### How runners move

The 2020s use the 2023–26 sample for steals, pickoffs, wild pitches and other runner-only events throughout the regular season and playoffs. This applies the effects of larger bases and pickoff limits even on earlier schedules. Advancement on batted balls still uses the full decade. Earlier eras use their full decade for both kinds of play.

The inning tracks outs and occupied bases. Three out counts and eight possible arrangements of runners give 24 states. A runner-only play such as a steal can change that state before the hitter finishes. Each runner keeps the identity of the pitcher responsible for his run through pitching changes.

[Runner transitions](../packages/engine/src/transitions.ts) use a separate draw. For example, after a single, the engine looks up historical plays with the same occupied bases and outs. A row seen 30 times has three times the weight of a row seen 10 times before any tactical adjustments. The selected row determines destinations, outs and runs. Fast runners make rows where they take an extra base more likely, and slow runners make them less likely. The batter's speed affects double plays in the same way. See [how speed is rated](calibration.md#individual-speed). Speed also helps outfielders: a fast outfield [turns more balls in play into outs](calibration.md#outfield-range). A runner-only draw before the plate appearance can also select “no move,” letting the hitter proceed.

## Local saves

The browser stores the roster, seed and progress for each mode. Reloading replays the season with the current data and rules. During development, changes can alter results or make existing saves unreadable.

If a save cannot be read, autosave pauses for that mode. You can reset the save or switch modes. If another tab has changed the save, reload its progress before continuing.

## Pitching reports

Pitchers retain responsibility for inherited runners. Estimated ERA counts earned runs per nine innings. Automatic runners, runners who reached on error or interference, runs scored directly on those plays or passed balls, and runs after the estimated third out are excluded. The estimate cannot reconstruct all advances that would have happened without a misplay.

FIP uses `(13 × HR + 3 × (BB + HBP) − 2 × K) / IP + constant`. The constant sets league FIP equal to league estimated ERA across all regular-season games played so far. Rates use exact outs divided by three and remain blank until the pitcher records an out.

After your first playoff game, the Batting and Pitching tabs let you switch between regular-season and playoff totals. Playoff totals include only games your club has played through the current playoff day. Both periods use the regular-season FIP constant so the rates share a common baseline.
