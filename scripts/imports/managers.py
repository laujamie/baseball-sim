"""Pool regular-season records and grade careers for managers active in the game's seasons.

Data obtained free of charge from and copyrighted by Retrosheet (www.retrosheet.org).
"""

import csv
import io
import json
import subprocess
import zipfile
from collections import Counter, defaultdict
from pathlib import Path

from retrosheet import CODES, FIRST_YEAR, LAST_YEAR, ROOT

MIN_GAMES = 162
OUTPUT = (
    Path(__file__).resolve().parents[2] / "packages/engine/src/manager/careers.json"
)


def rows(archive, table, fields):
    path = ROOT / f"{archive}.zip"
    if not path.exists():
        ROOT.mkdir(exist_ok=True, parents=True)
        tmp = path.with_suffix(".part")
        subprocess.run(
            [
                "curl",
                "-fsSL",
                "--retry",
                "3",
                f"https://www.retrosheet.org/downloads/{archive}.zip",
                "-o",
                str(tmp),
            ],
            check=True,
        )
        with zipfile.ZipFile(tmp) as z:
            z.getinfo(f"{table}.csv")
        tmp.replace(path)
    with zipfile.ZipFile(path) as z, z.open(f"{table}.csv") as raw:
        reader = csv.reader(io.TextIOWrapper(raw, encoding="utf-8-sig"))
        header = next(reader)
        columns = [header.index(field) for field in fields.split()]
        for row in reader:
            yield tuple(row[i] for i in columns)


class Roster:
    """Estimate runs from player-season events, independent of their sequencing."""

    def __init__(self):
        self.value = Counter()
        self.chances = Counter()
        self.usage = defaultdict(Counter)

    def add(self, stint, player, stats):
        pa, hits, doubles, triples, homers, walks, hbp = (int(v or 0) for v in stats)
        key = (stint[0], player)
        self.chances[key] += pa
        # Approximate runs relative to an out, in hundredths of a run.
        self.value[key] += (
            59 * (walks + hbp) + 74 * hits + 31 * doubles + 59 * triples + 94 * homers
        )
        self.usage[stint][key] += pa

    def rates(self, seasons):
        # Center each side on that year's scoring and opportunity environment.
        values, chances = Counter(), Counter()
        for (year, player), pa in self.chances.items():
            values[year] += self.value[year, player]
            chances[year] += pa
        rates = {}
        for stint, lineup in self.usage.items():
            year = stint[0]
            season = seasons[year]
            value = sum(
                pa * self.value[key] / self.chances[key]
                for key, pa in lineup.items()
                if pa
            )
            if not sum(lineup.values()):
                continue
            above_average = value / sum(lineup.values()) * chances[year] - values[year]
            rates[stint] = (season["runs"] + above_average / 100) / season["games"]
        return rates


def expected_wins(decisions, offense, defense):
    totals = Counter()
    for stint, count in decisions.items():
        if not count:
            continue
        # Pythagorean expectation using estimated runs scored and allowed.
        if stint not in offense or stint not in defense:
            totals[stint] += count / 2
            continue
        scored, allowed = max(0.1, offense[stint]), max(0.1, defense[stint])
        totals[stint] += count / (1 + (allowed / scored) ** 1.83)
    return totals


def bounded(value):
    return max(-1, min(1, value))


def career_factors(history, playoffs):
    """Return five signals on a common -1 to 1 scale, with zero neutral."""
    games = surplus = growth = growth_games = winning_games = playoff_target = 0
    tenures = {}
    seasons = defaultdict(Counter)
    clubs = defaultdict(Counter)
    for year, club, wins, n, expected, previous in history:
        start, last, inherited = tenures.get(club, (year, year, previous))
        if year > last + 1:
            start, inherited = year, previous
        tenures[club] = start, year, inherited
        games += n
        # A projected 97-win roster should reach the division series.
        playoff_target += max(0, 0.2 * n + 3 * (expected - n / 2)) / 162
        # Limit one disastrous season's influence and ease the first two
        # years of a rebuild. Positive surprises still count in full.
        delta = max(wins - expected, -8 * n / 162)
        if delta < 0 and inherited < 0.5 and year - start < 2:
            delta *= 0.5
        surplus += delta
        if year > start:
            # Discount rebounds from unusually weak inherited records.
            baseline = max(inherited, (0.5 + inherited) / 2)
            # Give no improvement credit below the inherited bar, but
            # forgive declines attributable to a weaker roster.
            change = wins - baseline * n
            growth += max(change, min(0, wins - expected))
            growth_games += n
        seasons[year].update(wins=wins, games=n, expected=expected)
        clubs[club].update(wins=wins, games=n)

    peak = -1
    span = min(5, max(seasons) - min(seasons) + 1)
    for line in seasons.values():
        if line["wins"] > line["games"] / 2:
            winning_games += line["games"]
    for year in range(min(seasons) + span - 1, max(seasons) + 1):
        window = [seasons[y] for y in range(year - span + 1, year + 1) if y in seasons]
        if not window:
            continue
        count = sum(row["games"] for row in window)
        # Pad incomplete five-year peaks with average results.
        wins = sum(row["wins"] for row in window)
        expected = sum(row["expected"] for row in window)
        peak = max(peak, (wins - (count / 2 + expected) / 2) / 50)

    successful = sum(
        line["games"] >= 162 and line["wins"] > line["games"] / 2
        for line in clubs.values()
    )
    points = sum((0, 0.25, 0.5, 1, 2, 4)[stage] for stage in playoffs.values())
    return (
        bounded(162 * surplus / (games + 324) / 4),
        bounded(growth / (growth_games + 324) / 0.07),
        bounded((points - playoff_target) / 5),
        bounded(peak),
        min(1, winning_games / 1620 + 0.2 * max(0, successful - 1)),
    )


def career_grade(history, playoffs):
    factors = career_factors(history, playoffs)
    score = sum(w * f for w, f in zip((35, 25, 20, 15, 5), factors))
    if score >= 55:
        return "A"
    if score >= 15:
        return "B"
    if score > -10:
        return "C"
    if score > -25:
        return "D"
    return "F"


def build():
    names = {}
    for mid, first, last, debut, end in rows(
        "biodata", "managers0", "id firstname lastname first_g last_g"
    ):
        if end[:4] >= str(FIRST_YEAR) and debut[:4] <= str(LAST_YEAR):
            names[mid] = (first, last, int(debut[:4]))
    earliest = min(v[2] for v in names.values())
    games = {}
    missing = set()
    totals = defaultdict(Counter)
    active = set()
    seasons = defaultdict(Counter)
    decisions = Counter()
    forfeits = Counter()
    wins = Counter()
    records = defaultdict(Counter)
    postseason = defaultdict(Counter)
    finals = {}
    rounds = {"wildcard": 1, "divisionseries": 2, "lcs": 3, "worldseries": 4}
    batting, pitching = Roster(), Roster()
    league = defaultdict(Counter)
    for gid, team, mid, date, kind, dh, win, loss, stat, sb, cs, sh, runs in rows(
        "teamstats",
        "teamstats",
        "gid team mgr date gametype start_f10 win loss stattype b_sb b_cs b_sh b_r",
    ):
        year = int(date[:4])
        if stat != "value" or not earliest - 1 <= year <= LAST_YEAR:
            continue
        club = CODES.get(team, team)
        if kind in rounds:
            postseason[mid][year] = max(postseason[mid][year], rounds[kind])
            if kind == "worldseries" and win == "1":
                finals[year] = max(finals.get(year, ("", "")), (date, mid))
        if kind != "regular":
            continue
        records[year, club].update(wins=int(win), games=int(win) + int(loss))
        if year < earliest:
            continue
        if year >= FIRST_YEAR:
            active.add(mid)
        seasons[year].update(games=1, runs=int(runs or 0))
        wins[year, club, mid] += int(win)
        if gid == "CHA197907122":
            # Forfeit without a lineup or pitches. Give both clubs even odds.
            forfeits[year, club, mid] += 1
        else:
            decisions[year, club, mid] += int(win) + int(loss)
        group = (year, bool(dh))
        games[gid, team] = (mid, group)
        totals[mid].update(games=1, wins=int(win), losses=int(loss))
        league[group]["games"] += 1
        # The forfeited second game in Chicago on July 12, 1979 has no plays.
        if sb and cs and sh:
            for line in (totals[mid], league[group]):
                line.update(played=1, attempts=int(sb) + int(cs), bunts=int(sh))
        else:
            missing.add((gid, team))
    for gid, team, start, stat, player, *stats in rows(
        "pitching",
        "pitching",
        "gid team p_gs stattype id p_bfp p_h p_d p_t p_hr p_w p_hbp",
    ):
        if stat != "value" or (gid, team) not in games:
            continue
        mid, group = games[gid, team]
        pitching.add((group[0], CODES.get(team, team), mid), player, stats)
        if start == "1" and stats[0]:
            for line in (league[group], totals[mid]):
                line.update(starts=1, bf=int(stats[0] or 0))
    for gid, team, ph, stat, player, *stats in rows(
        "batting", "batting", "gid team ph stattype id b_pa b_h b_d b_t b_hr b_w b_hbp"
    ):
        if stat != "value" or (gid, team) not in games:
            continue
        mid, group = games[gid, team]
        batting.add((group[0], CODES.get(team, team), mid), player, stats)
        if ph == "1":
            totals[mid]["ph"] += 1
            league[group]["ph"] += 1
    # Compare each game with others played under the same DH rules that season.
    for key, (mid, group) in games.items():
        baseline = league[group]
        totals[mid]["expectedBF"] += baseline["bf"] / baseline["starts"]
        if key not in missing:
            totals[mid]["expectedAttempts"] += baseline["attempts"] / baseline["played"]
            totals[mid]["expectedBunts"] += baseline["bunts"] / baseline["played"]
        totals[mid]["expectedPH"] += baseline["ph"] / baseline["games"]
    expected = expected_wins(decisions, batting.rates(seasons), pitching.rates(seasons))
    for stint, count in forfeits.items():
        decisions[stint] += count
        expected[stint] += count / 2
    for year, (_, mid) in finals.items():
        postseason[mid][year] = 5
    history = defaultdict(list)
    for stint, count in sorted(decisions.items()):
        year, club, mid = stint
        if not count:
            continue
        totals[mid]["expectedWins"] += expected[stint]
        previous = records[year - 1, club]
        baseline = previous["wins"] / previous["games"] if previous["games"] else 0.5
        history[mid].append((year, club, wins[stint], count, expected[stint], baseline))
    result = {}
    for mid in sorted(
        active & names.keys(), key=lambda key: (names[key][1], names[key][0], key)
    ):
        line = totals[mid]
        n = line["games"]
        if n < MIN_GAMES:
            continue
        if not line["starts"]:
            continue
        first, last, _ = names[mid]
        result[mid] = dict(
            name=f"{first} {last}",
            grade=career_grade(history[mid], postseason[mid]),
            games=n,
            wins=line["wins"],
            losses=line["losses"],
            expectedWins=round(line["expectedWins"], 2),
            battersPerStart=round(line["bf"] / line["starts"], 2),
            pinchHittersPerGame=round(line["ph"] / n, 2),
            starterAdjustment=round(
                line["bf"] / line["starts"] - line["expectedBF"] / n, 2
            ),
            # Stabilize rare events with 20 league-average events on each side.
            stealRatio=round(
                (line["attempts"] + 20) / (line["expectedAttempts"] + 20), 3
            ),
            buntRatio=round((line["bunts"] + 20) / (line["expectedBunts"] + 20), 3),
            benchRatio=round(line["ph"] / line["expectedPH"], 3)
            if line["expectedPH"] and line["ph"]
            else 1,
        )
    return result


if __name__ == "__main__":
    careers = build()
    OUTPUT.write_text(json.dumps(careers, indent=2, ensure_ascii=False) + "\n")
    print(f"Generated {len(careers)} manager careers")
