# Playing Baseball Eras

## Sandbox and player explorer

A fresh browser starts with an empty Sandbox. Existing franchise saves open in Franchise. Switch modes in the header. Each has one local save, including unfinished roster edits. Sandbox uses retrosheet.eras.sandbox.v1 and keeps franchise data separate.

- Choose a team name, which franchise to replace in the standings, and a simulation era. The team name appears on the banner and the replaced club’s abbreviation identifies the team in standings. The opponent year comes from the simulation window.
- Browse all three player windows at once or filter by source era, franchise, role or position. Select column headings to sort. Historical rates pool actual workload by franchise and role. H/100 and TB/100 use 100 plate appearances or batters faced. HR/600 uses 600. Pitcher figures describe outcomes allowed. The era toggle evaluates the existing event factors against an average opponent using the simulation window's frequencies. Rates are model estimates. Select a name to inspect the card and pin one card to compare with the next.
- Add a card to the first eligible empty slot, preferring a field position over DH, or select an exact slot to fill or replace. Each MLB player can bat once and pitch once across all source eras. Fill open slots keeps existing picks and prioritizes workload with the replaced franchise in the simulation era. Auto-order sorts hitters by hits plus walks plus total bases per opportunity against average opposition. It is a heuristic. Arrows adjust batting order, starting order and bullpen assignments.
- Fill all 22 slots to start. A saved incomplete lineup retains its source years and position assignments. The same season and postseason rules apply in both modes.

## Play a franchise season

1. Select 2000–09, 2010–19 or 2020–26 and a franchise. A fresh game starts with representative opponents. The seed chooses a historical opponent season weighted by games played. All-decade mode instead uses adjusted high-workload franchise cards.
2. Start with the filled roster or select any name to browse replacements across all franchises in the window. The preset prefers high-workload players from the selected club, with other clubs filling holes. Eligibility uses regular-season fielding appearances within the franchise and decade, with LF, CF and RF grouped as OF. Any hitter can DH. One Retrosheet ID may appear once per side of a two-way roster. Players are not removed from opposing teams.
3. Reorder the nine hitters and five starters. The first two bullpen slots designate closer and setup preferences. The manager considers game state and rest. The roster locks at first pitch. Player rates in the editor assume league-average opponents. Position tags constrain selection, with neutral defense and baserunning. There are no bench substitutions, injuries, draft or budget.
4. Play one game, 14 games or the remainder. The custom team replaces its franchise in one closed 30-club league. All 2,430 games count. Regular-season standings use wins, run differential and a seeded draw. Inspect team statistics and individual game boxes. Representative opponents use numbered composite slots.
5. Play one game per active series or finish the round. Select any final score to review scoring plays, the play-by-play and both box scores. The engine samples the round in the original series order for replay compatibility. Only games through the saved playoff day appear in the snapshot. Seeds 1 and 4 play each other, as do 2 and 3. The winners play for the title. Each series is best of seven with a 2–3–2 home schedule, off days after games 2 and 5, ongoing rotations and no automatic runner. Playoff games stay out of regular-season totals. Eliminated clubs can follow the bracket. Replay with a new seed or return to the roster.
6. Each browser-local mode save stores the roster, seed and progress when storage is available. Reopening the same file in the same browser reconstructs the season. Resetting the roster or changing the window or franchise replaces those selections.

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
