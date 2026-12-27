"""Aggregate 2025 Retrosheet regular-season plays by outs and occupied bases.
The information used here was obtained free of charge from and is copyrighted
by Retrosheet. Interested parties may contact Retrosheet at www.retrosheet.org.
"""

import csv
import io
import json
import subprocess
import sys
import zipfile
from collections import Counter, defaultdict
from pathlib import Path

if len(sys.argv) > 1:
    plays = sys.stdin if sys.argv[1] == "-" else open(sys.argv[1])
else:
    data = subprocess.check_output(
        ["curl", "-fsSL", "https://www.retrosheet.org/downloads/plays/2025plays.zip"]
    )
    plays = io.TextIOWrapper(zipfile.ZipFile(io.BytesIO(data)).open("2025plays.csv"))
counts = defaultdict(Counter)
for r in csv.DictReader(plays):
    if r["gametype"] != "regular":
        continue
    # Skip bottom of ninth and later to avoid walk-off censoring.
    if int(r["inning"]) >= 9 and r["top_bot"] == "1":
        continue
    players = [r["batter"]] + [r[f"br{i}_pre"] for i in (1, 2, 3)]
    state = int(r["outs_pre"]) * 8 + sum(1 << i for i, p in enumerate(players[1:]) if p)
    after = [r[f"br{i}_post"] for i in (1, 2, 3)]
    runs = [i for i in [3, 2, 1, 0] if r["run" + (str(i) if i else "_b")]]
    delta = int(r["outs_post"]) - int(r["outs_pre"])
    pa = int(r["pa"])
    if not pa and not delta and not runs and after == players[1:]:
        continue
    if any(p and p not in players for p in after):
        continue
    if r["outs_post"] != "3" and sum(map(bool, players[1:])) + pa != sum(
        map(bool, after)
    ) + delta + len(runs):
        continue
    assert len(runs) == int(r["runs"])
    if pa:
        counts[f"{state}:run"][()] += 1
        event = next(
            (
                e
                for k, e in [
                    ("walk", "BB"),
                    ("hbp", "HBP"),
                    ("hr", "HR"),
                    ("single", "1B"),
                    ("double", "2B"),
                    ("triple", "3B"),
                    ("k", "K"),
                    ("line", "LO"),
                    ("fly", "FO"),
                ]
                if r[k] == "1"
            ),
            "GO",
        )
        if event in ("BB", "HBP", "HR", "3B"):
            continue
    else:
        event = "run"
    tag = next(
        (
            k
            for k in "wp pb bk sb2 sb3 sbh cs2 cs3 csh pko1 pko2 pko3 roe gdp sf sh fc xi".split()
            if r[k] == "1"
        ),
        "",
    )
    dest = tuple(players.index(p) if p else -1 for p in after)
    counts[f"{state}:{event}"][(delta, dest, tuple(runs), int(r["rbi"]), tag)] += 1
out = {k: [[n, *t] for t, n in c.most_common()] for k, c in counts.items()}
print(len(out), "states and event types")
(Path(__file__).resolve().parents[2] / "data" / "transitions.json").write_text(
    json.dumps(out, separators=(",", ":")) + "\n"
)
