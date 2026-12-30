"""Export dated AL/NL fixtures and historical postseason hosting information."""

import csv
import io
import json
import zipfile
from collections import defaultdict
from datetime import date


def export_calendar(path, output, codes):
    dates = defaultdict(list)
    hosts = defaultdict(lambda: defaultdict(list))
    with zipfile.ZipFile(path) as archive, archive.open("teamstats.csv") as raw:
        reader = csv.reader(io.TextIOWrapper(raw, encoding="utf-8-sig"))
        header = next(reader)
        fields = [
            header.index(k)
            for k in "gid date team opp gametype stattype vishome".split()
        ]
        for row in reader:
            gid, stamp, home, away, kind, stat, side = (row[i] for i in fields)
            if side != "h" or stat != "value":
                continue
            year = int(stamp[:4])
            home = codes.get(home, home)
            away = codes.get(away, away)
            if kind == "regular":
                day = (
                    date(year, int(stamp[4:6]), int(stamp[6:])) - date(year, 1, 1)
                ).days
                dates[year].append((day, gid, away, home))
            elif kind in ("worldseries", "lcs", "divisionseries"):
                hosts[year][kind].append((stamp, home, away))
    calendars = {}
    for year, games in dates.items():
        assert len({g[1] for g in games}) == len(games)
        calendars[year] = dict(
            games=[[day, away, home] for day, _, away, home in sorted(games)],
            hosts={
                key: [[home, away] for _, home, away in sorted(rows)]
                for key, rows in hosts[year].items()
            },
        )
    output.write_text(json.dumps(calendars, separators=(",", ":")))


if __name__ == "__main__":
    from retrosheet import CODES, ROOT, download

    export_calendar(download("teamstats"), ROOT / "calendar.json", CODES)
