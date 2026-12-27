# Playing Baseball Eras

## Sandbox and player explorer

A fresh browser starts with an empty Sandbox. Existing franchise saves open in Franchise. Switch modes in the header. Each has one local save, including unfinished roster edits. Sandbox uses retrosheet.eras.sandbox.v1 and keeps franchise data separate.

- Choose a team name, which franchise to replace in the standings, and a simulation era. The team name appears on the banner and the replaced club’s abbreviation identifies the team in standings. The opponent year comes from the simulation window.
- Browse all three player windows at once or filter by source era, franchise, role or position. Select column headings to sort. Hitters show AVG, OBP, SLG and OPS. Pitchers show FIP, WHIP, strikeouts, walks and home runs per nine innings. Historical mode includes actual home runs or ERA. Projected mode estimates rates against an average opponent in the selected era, including home runs per 600 PA for hitters. The projections use league shares of official at-bats and sacrifice flies and the league ratio of recorded outs to plate appearances without a hit, walk or hit batter. FIP uses the source decade’s constant for historical cards and the target decade’s constant for projections. PA and IP always reflect historical playing time. Select a name to inspect the card and pin one card to compare with the next.
- Add a card to the first eligible empty slot, preferring a field position over DH, or select an exact slot to fill or replace. Each MLB player can bat once and pitch once across all source eras. Fill open slots keeps existing picks and prioritizes workload with the replaced franchise in the simulation era. Auto-order sorts hitters by hits plus walks plus total bases per opportunity against average opposition. It is a heuristic. Arrows adjust batting order, starting order and bullpen assignments.
- Fill all 22 slots to start. A saved incomplete lineup retains its source years and position assignments. The same season and postseason rules apply in both modes.

## Play a franchise season

1. Select 2000–09, 2010–19 or 2020–26 and a franchise. Single season draws opponents from one year in the era, weighted by games played. All-decade teams feature each franchise’s most-used players. Starting a new season automatically gives you a fresh set of matchups.
2. Start with the filled roster or select any name to browse replacements across all franchises in the window. The preset prefers high-workload players from the selected club, with other clubs filling holes. Eligibility uses regular-season fielding appearances within the franchise and decade, with LF, CF and RF grouped as OF. Any hitter can DH. One Retrosheet ID may appear once per side of a two-way roster. Players are not removed from opposing teams.
3. Reorder the nine hitters and five starters. The first two bullpen slots designate closer and setup preferences. The manager considers game state and rest. The roster locks at first pitch. Player rates in the editor assume league-average opponents. Position tags constrain selection, with neutral defense and baserunning. There are no bench substitutions, injuries, draft or budget.
4. Play one game, 14 games or the remainder. All decades use the modern six divisions and the same balanced 2,430-game schedule. Check the Standings tab for division, Wild Card and overall standings. Ties within a race use record among the tied clubs, division record, other same-league record, then run differential and a seeded draw. Clinching and elimination estimates assume ties remain undecided until game 162 and ignore dependencies between remaining games.
5. Play one game per active series or finish the round. Select a series and score to review scoring plays, play-by-play and box scores. Each league seeds its division winners 1–3 and its Wild Cards 4–6. Seeds 4 and 5 play for a meeting with seed 1, and seeds 3 and 6 play for a meeting with seed 2. The higher seed hosts the entire best-of-three Wild Card Series. The Division Series uses 2–2–1, followed by 2–3–2 for the League Championship Series and World Series. The better regular-season record hosts World Series Game 1. The manager prioritizes the first rested starter in rotation order. There is no automatic runner. Only revealed games count toward playoff totals. Saves with a four-team postseason already underway finish under the original rules. Play another season keeps your roster and uses the 12-team format.
6. Each browser-local mode save stores your roster and progress when storage is available. Reopening the same file in the same browser reconstructs the season. Resetting the roster or changing the window or franchise replaces those selections.

## How a game works

For each plate appearance, the engine multiplies the league frequency of each outcome by the hitter and pitcher factors. It applies the [situational adjustment](calibration.md), normalizes the probabilities and samples one outcome. Strikeouts, walks, hit batters, four hit types and three batted-out types account for every plate appearance.

The inning tracks outs and occupied bases. Three out counts and eight possible arrangements of runners give 24 states. A runner-only play such as a steal can change that state before the hitter finishes. Each runner keeps the identity of the pitcher responsible for his run through pitching changes.

Use `pnpm run game 42` for a fictional exhibition with a replay in `game.html`. Use `pnpm run lab 10000` for a batch of equal-strength games.

## Save recovery

If a save is unreadable or requires a different dataset or model, automatic saving stops for that mode. You can download the original JSON, switch modes, or explicitly reset that save. Canceling reset leaves it untouched. A backup preserves the save contents. The game does not yet have a file import screen.

Saves made before version tracking are assumed to use the original Retrosheet build. Keep the matching offline build available to replay older seasons. A missing running-rules flag selects the 2025 fallback.

## Pitching reports

Pitchers retain responsibility for inherited runners. Estimated ERA counts earned runs per nine innings. Automatic runners, runners who reached on error or interference, runs scored directly on those plays or passed balls, and runs after the estimated third out are excluded. The estimate cannot reconstruct all advances that would have happened without a misplay.

FIP uses `(13 × HR + 3 × (BB + HBP) − 2 × K) / IP + constant`. The constant sets league FIP equal to league estimated ERA across all regular-season games played so far. Rates use exact outs divided by three and remain blank until the pitcher records an out.

After your first playoff game, the Batting and Pitching tabs let you switch between regular-season and playoff totals. Playoff totals include only games your club has played through the current playoff day. Both periods use the regular-season FIP constant so the rates share a common baseline.
