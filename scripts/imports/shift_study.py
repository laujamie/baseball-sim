"""Compare non-bunt grounders for returning hitters around the 2023 rule change.

The information used here was obtained free of charge from and is copyrighted
by Retrosheet. Interested parties may contact Retrosheet at "www.retrosheet.org".
"""

from collections import Counter, defaultdict
from math import sqrt
from statistics import mean, median, stdev
from zipfile import ZipFile

from play_rows import play_rows
from retrosheet import ROOT, verify_archive


def grounders(year):
    path = ROOT / f"{year}.zip"
    verify_archive(path, year)
    with ZipFile(path) as archive:
        rows = play_rows(archive, year)
        header = next(rows)
        kind, ground, bunt, side, batter, loc, single = map(
            header.index, "gametype ground bunt bathand batter loc single".split()
        )
        for r in rows:
            if (
                r[kind] == "regular"
                and r[ground] == "1"
                and r[bunt] == "0"
                and r[side] in ("R", "L")
            ):
                yield (r[batter], r[side]), r[loc], int(r[single])


def compare(boundary):
    print("First year after boundary", boundary)
    players = defaultdict(Counter)
    for year in range(boundary - 5, boundary + 2):
        for key, loc, single in grounders(year):
            line = players[key]
            if year < boundary - 2:
                if loc and loc[0] in "345679":
                    line["located"] += 1
                    line["pull"] += int(loc[0] in ("349" if key[1] == "L" else "567"))
            else:
                period = "before" if year < boundary else "after"
                line[period] += 1
                line[period + "Hits"] += single
    for hand in ("L", "R"):
        eligible = [
            p
            for (_, side), p in players.items()
            if side == hand and min(p["located"], p["before"], p["after"]) >= 100
        ]
        cutoff = median(p["pull"] / p["located"] for p in eligible)
        print(hand, "median pull share", round(cutoff, 3))
        groups = []
        for heavy in (False, True):
            changes = [
                p["afterHits"] / p["after"] - p["beforeHits"] / p["before"]
                for p in eligible
                if (p["pull"] / p["located"] >= cutoff) == heavy
            ]
            groups.append(changes)
            print(
                "Higher" if heavy else "Lower",
                len(changes),
                "change (pp)",
                round(100 * mean(changes), 2),
            )
        difference = mean(groups[1]) - mean(groups[0])
        error = sqrt(sum(stdev(group) ** 2 / len(group) for group in groups))
        print(
            "Difference (pp)", round(100 * difference, 2), "SE", round(100 * error, 2)
        )


if __name__ == "__main__":
    compare(2018)
    compare(2023)
