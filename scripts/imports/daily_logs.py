"""Partition Retrosheet's consolidated daily logs into annual box scores."""

import csv
import io
import zipfile
from contextlib import ExitStack
from pathlib import Path
from tempfile import TemporaryDirectory

LOG_YEARS = set(range(1967, 2000)) - {1980}


def partition(root, archives):
    with zipfile.ZipFile(archives["biodata"]) as bio, bio.open("biofile0.csv") as raw:
        names = {
            r["id"]: [r[k] for k in ("id", "usename", "lastname", "bats", "throws")]
            for r in csv.DictReader(io.TextIOWrapper(raw, encoding="utf-8-sig"))
        }
    # Stream each large master once. The first field is the game ID, with
    # four year digits immediately after the three-character home team.
    with TemporaryDirectory(dir=root) as temp:
        folder = Path(temp)
        tables = ("teamstats", "pitching", "batting")
        for table in tables:
            with (
                zipfile.ZipFile(archives[table]) as z,
                z.open(table + ".csv") as raw,
                ExitStack() as stack,
            ):
                files = {
                    year: stack.enter_context(
                        (folder / f"{year}{table}.csv").open("wb")
                    )
                    for year in LOG_YEARS
                }
                header = next(raw)
                for file in files.values():
                    file.write(header)
                for line in raw:
                    year = int(line[3:7])
                    if year in files and b",regular," in line:
                        files[year].write(line)
        for year in sorted(LOG_YEARS):

            def rows(table):
                with (folder / f"{year}{table}.csv").open(encoding="utf-8-sig") as f:
                    yield from csv.DictReader(f)

            teams = list(rows("teamstats"))
            ids = {r["id"] for table in ("batting", "pitching") for r in rows(table)}
            with zipfile.ZipFile(root / f"{year}-logs.zip", "w") as z:
                for table in tables:
                    filename = f"{year}{table}.csv"
                    z.write(folder / filename, filename)

                def write(table, columns, values):
                    text = io.StringIO()
                    writer = csv.writer(text)
                    writer.writerow(columns.split())
                    writer.writerows(values)
                    z.writestr(f"{year}{table}.csv", text.getvalue())

                write("gameinfo", "gid", ([r["gid"]] for r in teams))
                write(
                    "allplayers",
                    "id first last bat throw",
                    (names[i] for i in sorted(ids)),
                )
                # Only the starting positions are known. Team steal totals
                # cannot be assigned to an individual catcher.
                write(
                    "fielding",
                    "team id d_pos stattype d_cs d_sb",
                    (
                        [r["team"], r[f"start_f{i}"], i, "value", "", ""]
                        for r in teams
                        for i in range(2, 10)
                        if r[f"start_f{i}"]
                    ),
                )
