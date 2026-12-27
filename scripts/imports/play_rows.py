import csv
import io
from itertools import groupby


def play_rows(archive, year):
    raw = io.TextIOWrapper(archive.open(f"{year}plays.csv"), encoding="utf-8-sig")
    rows = csv.reader(raw)
    header = next(rows)
    yield header
    if year != 2019:
        yield from rows
        return

    # The duplicate accounts of ANA201904040 differ only in event notation.
    gid = header.index("gid")
    event = header.index("event")
    for game, block in groupby(rows, key=lambda row: row[gid]):
        if game != "ANA201904040":
            yield from block
            continue
        lines = list(block)
        plays_per_account = 90
        if len(lines) == 2 * plays_per_account:
            for a, b in zip(lines[:plays_per_account], lines[plays_per_account:]):
                assert a[:event] + a[event + 1 :] == b[:event] + b[event + 1 :]
            lines = lines[:plays_per_account]
        yield from lines
