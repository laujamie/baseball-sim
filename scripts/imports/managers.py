"""Pool regular-season careers for managers active in the game's seasons.

Data obtained free of charge from and copyrighted by Retrosheet (www.retrosheet.org).
"""

import csv
import io
import json
import subprocess
import zipfile
from collections import Counter, defaultdict
from pathlib import Path

from retrosheet import DECADES, LAST_YEAR, ROOT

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


def build():
    names = {}
    for mid, first, last, debut, end in rows(
        "biodata", "managers0", "id firstname lastname first_g last_g"
    ):
        if end[:4] >= str(min(DECADES)) and debut[:4] <= str(LAST_YEAR):
            names[mid] = (first, last, int(debut[:4]))
    earliest = min(v[2] for v in names.values())
    games = {}
    missing = set()
    totals = defaultdict(Counter)
    active = set()
    league = defaultdict(Counter)
    for gid, team, mid, date, kind, dh, win, loss, stat, sb, cs, sh in rows(
        "teamstats",
        "teamstats",
        "gid team mgr date gametype start_f10 win loss stattype b_sb b_cs b_sh",
    ):
        year = int(date[:4])
        if kind != "regular" or stat != "value" or not earliest <= year <= LAST_YEAR:
            continue
        if year >= min(DECADES):
            active.add(mid)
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
    for gid, team, start, bf, stat in rows(
        "pitching", "pitching", "gid team p_gs p_bfp stattype"
    ):
        if start == "1" and stat == "value" and (gid, team) in games:
            mid, group = games[gid, team]
            for line in (league[group], totals[mid]):
                line.update(starts=1, bf=int(bf))
    for gid, team, ph, stat in rows("batting", "batting", "gid team ph stattype"):
        if ph == "1" and stat == "value" and (gid, team) in games:
            mid, group = games[gid, team]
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
    result = {}
    for mid in sorted(active, key=lambda key: (names[key][1], names[key][0], key)):
        line = totals[mid]
        n = line["games"]
        if n < MIN_GAMES:
            continue
        assert line["starts"] == n, (mid, line)
        first, last, _ = names[mid]
        result[mid] = dict(
            name=f"{first} {last}",
            games=n,
            wins=line["wins"],
            losses=line["losses"],
            battersPerStart=round(line["bf"] / n, 2),
            pinchHittersPerGame=round(line["ph"] / n, 2),
            starterAdjustment=round((line["bf"] - line["expectedBF"]) / n, 2),
            # Stabilize rare events with 20 league-average events on each side.
            stealRatio=round(
                (line["attempts"] + 20) / (line["expectedAttempts"] + 20), 3
            ),
            buntRatio=round((line["bunts"] + 20) / (line["expectedBunts"] + 20), 3),
            benchRatio=round(line["ph"] / line["expectedPH"], 3),
        )
    return result


if __name__ == "__main__":
    careers = build()
    OUTPUT.write_text(json.dumps(careers, indent=2, ensure_ascii=False) + "\n")
    print(f"Generated {len(careers)} manager careers")
