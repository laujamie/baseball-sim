"""Build decade-specific baserunning outcomes from the cached regular seasons.

The information used here was obtained free of charge from and is copyrighted
by Retrosheet. Interested parties may contact Retrosheet at "www.retrosheet.org".
"""

import json
import zipfile
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor

from daily_logs import LOG_YEARS
from play_rows import play_rows
from retrosheet import DECADES, LAST_YEAR, ROOT, verify_archive

EVENTS = dict(
    walk="BB",
    hbp="HBP",
    hr="HR",
    single="1B",
    double="2B",
    triple="3B",
    k="K",
    line="LO",
    fly="FO",
)
TAGS = "wp pb bk sb2 sb3 sbh cs2 cs3 csh pko1 pko2 pko3 roe gdp sf sh fc xi".split()


def collect(year):
    tables = defaultdict(Counter)
    actual = Counter()
    situations = defaultdict(Counter)
    path = ROOT / f"{year}.zip"
    verify_archive(path, year)
    with zipfile.ZipFile(path) as z:
        rows = play_rows(z, year)
        header = next(rows)

        def columns(keys):
            return tuple(header.index(k) for k in keys.split())

        kind, inning, side, pre, post, pa, rbi, nruns = columns(
            "gametype inning top_bot outs_pre outs_post pa rbi runs"
        )
        players = columns("batter br1_pre br2_pre br3_pre")
        dest = columns("br1_post br2_post br3_post")
        runs = columns("run_b run1 run2 run3")
        events = [(header.index(k), e) for k, e in EVENTS.items()]
        tags = [(header.index(k), k) for k in TAGS]
        for r in rows:
            if r[kind] != "regular":
                continue
            actual["runs"] += int(r[nruns])
            actual["pa"] += int(r[pa])
            before = [r[i] for i in players]
            after = [r[i] for i in dest]
            scored = tuple(i for i in (3, 2, 1, 0) if r[runs[i]])
            outs = int(r[pre])
            added = int(r[post]) - outs
            plate = int(r[pa])
            if not plate and not added and not scored and after == before[1:]:
                continue
            event = (
                next((e for i, e in events if r[i] == "1"), "GO") if plate else "run"
            )
            tag = next((k for i, k in tags if r[i] == "1"), "")
            if tag.startswith("sb"):
                actual["stealPlays"] += 1
            if tag.startswith("cs"):
                actual["caughtPlays"] += 1
            if tag == "gdp":
                actual["gdp"] += 1
            if not plate:
                actual["runnerOuts"] += added
            if event == "1B" and before[1]:
                actual["firstSingles"] += 1
                actual["firstThird"] += int(after[2] == before[1])
            if event == "1B" and before[2]:
                actual["secondSingles"] += 1
                actual["secondHome"] += int(2 in scored)
            if event == "2B" and before[1]:
                actual["firstDoubles"] += 1
                actual["firstHome"] += int(1 in scored)
            # Walk-offs can truncate advances, biasing the fitted probabilities.
            if int(r[inning]) >= 9 and r[side] == "1":
                continue
            if any(p and p not in before for p in after):
                continue
            if r[post] != "3" and sum(map(bool, before[1:])) + plate != sum(
                map(bool, after)
            ) + added + len(scored):
                continue
            assert len(scored) == int(r[nruns])
            state = (
                outs * 8 + bool(before[1]) + 2 * bool(before[2]) + 4 * bool(before[3])
            )
            if plate:
                tables[f"{state}:run"][()] += 1
                situations[state][event] += 1
            if event in ("BB", "HBP", "HR", "3B"):
                continue
            destinations = tuple(before.index(p) if p else -1 for p in after)
            # One 2000s wild pitch lists the batter as a new runner.
            used = [i for i in (*destinations, *scored) if i >= 0]
            if not plate and 0 in used:
                continue
            if year < 2000 and (
                len(used) != len(set(used)) or not all(before[i] for i in used)
            ):
                continue
            assert len(used) == len(set(used))
            assert all(before[i] for i in used)
            tables[f"{state}:{event}"][
                (added, destinations, scored, int(r[rbi]), tag)
            ] += 1
    return tables, actual, situations


def build():
    with ProcessPoolExecutor(5) as pool:
        for decade in DECADES:
            if decade < 1910:
                continue
            years = [
                y
                for y in range(decade, min(decade + 10, LAST_YEAR + 1))
                if y not in LOG_YEARS
            ]
            if not years:
                continue
            annual = json.loads((ROOT / f"{decade}s.json").read_text())["annual"]
            counts = defaultdict(Counter)
            periods = {
                "before2023": defaultdict(Counter),
                "since2023": defaultdict(Counter),
            }
            totals = Counter()
            by_state = [Counter() for _ in range(24)]
            for year, (tables, actual, situations) in zip(
                years, pool.map(collect, years)
            ):
                line = annual[str(year)]
                assert year < 2000 or (
                    actual["runs"] == line["runs"] and actual["pa"] == line["pa"]
                ), (
                    year,
                    actual,
                    line,
                )
                for state, events in situations.items():
                    by_state[state].update(events)
                totals.update(actual)
                totals["games"] += line["games"]
                for key, c in tables.items():
                    counts[key].update(c)
                    if decade == 2020 and key.endswith(":run"):
                        periods["before2023" if year < 2023 else "since2023"][
                            key
                        ].update(c)
            assert len(counts) == 168
            out = {k: [[n, *t] for t, n in c.most_common()] for k, c in counts.items()}
            payload = dict(tables=out, actual=totals, situations=by_state)
            if decade == 2020:
                payload["runnerPeriods"] = {
                    period: {
                        key: [[n, *t] for t, n in rows.most_common()]
                        for key, rows in states.items()
                    }
                    for period, states in periods.items()
                }
            (ROOT / f"{decade}-running.json").write_text(
                json.dumps(
                    payload,
                    separators=(",", ":"),
                )
            )
            print(decade, totals, flush=True)


if __name__ == "__main__":
    build()
