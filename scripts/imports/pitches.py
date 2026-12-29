"""Build count tables and player pitch tendencies from regular-season plays.

The information used here was obtained free of charge from and is copyrighted
by Retrosheet. Interested parties may contact Retrosheet at "www.retrosheet.org".
"""

import json
import zipfile
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor

from play_rows import play_rows
from retrosheet import DECADES, LAST_YEAR, ROOT, player_id, verify_archive

# Group pitchouts and bunt attempts with their corresponding pitch outcomes.
# Drop pickoffs, runner markers, blocked-pitch markers and no-pitch codes.
TRANSLATE = str.maketrans(
    {
        **dict.fromkeys("+*.123>N", None),
        "P": "B",  # Pitchout
        "V": "B",  # Automatic ball
        "A": "C",  # Automatic strike
        "Q": "S",  # Swing on pitchout
        "M": "S",  # Missed bunt
        "T": "S",  # Foul tip
        "O": "S",  # Foul tip on bunt
        "R": "F",  # Fouled pitchout
        "Y": "X",  # Pitchout put in play
    }
)


def decode(sequence):
    balls = strikes = 0
    path = []
    pitches = sequence.translate(TRANSLATE)
    for index, pitch in enumerate(pitches):
        if balls == 4 or strikes == 3:
            return
        if pitch == "L":
            pitch = "S" if strikes == 2 else "F"
        if pitch not in "BCSFXH":
            return
        path.append((balls * 3 + strikes, pitch))
        if pitch == "B":
            balls += 1
        elif pitch in "CS" or (pitch == "F" and strikes < 2):
            strikes += 1
        elif pitch in "XH":
            if index != len(pitches) - 1:
                return
            break
    if path and (balls == 4 or strikes == 3 or path[-1][1] in "XH"):
        return path


def collect(year):
    archive = ROOT / f"{year}.zip"
    verify_archive(archive, year)
    counts = [Counter() for _ in range(12)]
    players = defaultdict(Counter)
    with zipfile.ZipFile(archive) as z:
        rows = play_rows(z, year)
        header = next(rows)
        game, pa, iw, seq, bat, arm, hit, out, k, bb, hbp = map(
            header.index,
            "gametype pa iw pitches batter pitcher hittype othout k walk hbp".split(),
        )
        for row in rows:
            # Runner-only rows can repeat the prefix of the completed PA.
            if row[game] != "regular" or row[pa] != "1" or row[iw] == "1":
                continue
            path = decode(row[seq])
            if not path:
                continue
            last = path[-1][1]
            expected = "X"
            if row[k] == "1":
                expected = "CS"
            elif row[bb] == "1":
                expected = "B"
            elif row[hbp] == "1":
                expected = "H"
            if last not in expected:
                continue
            batter = players["bat", row[bat]]
            pitcher = players["arm", row[arm]]
            for state, pitch in path:
                counts[state][pitch] += 1
                if pitch in "BCSFX":
                    batter[pitch] += 1
                    pitcher[pitch] += 1
            if row[out] == "1" and row[hit] in ("G", "F", "P", "L"):
                # Popup coding varies by season. Pool popups with fly balls.
                kind = {"G": "ground", "F": "fly", "P": "fly", "L": "line"}[row[hit]]
                batter[kind] += 1
                pitcher[kind] += 1
    return counts, dict(players)


def relative_mix(line, league, fields, prior):
    """Shrink observed / expected toward 1 using league-average opportunities."""
    opportunities = sum(line[key] for key in fields)
    population = sum(league[key] for key in fields)
    factors = {}
    for key in fields:
        baseline = league[key] / population
        equivalent_opportunities = line[key] / baseline
        relative_rate = (equivalent_opportunities + prior) / (opportunities + prior)
        factors[key] = round(relative_rate, 5)
    return factors


def player_profiles(players):
    profiles = {}
    for role in ("bat", "arm"):
        group = {pid: line for (kind, pid), line in players.items() if kind == role}
        league = Counter()
        for line in group.values():
            league.update(line)
        for pid, line in group.items():
            pitches = relative_mix(line, league, "BCSFX", prior=600)
            outs = relative_mix(line, league, ("ground", "fly", "line"), prior=400)
            profiles[f"{role}/{player_id(pid)}"] = {**pitches, **outs}
    return profiles


def build():
    with ProcessPoolExecutor(5) as pool:
        for decade in DECADES:
            years = range(decade, min(decade + 10, LAST_YEAR + 1))
            counts = [Counter() for _ in range(12)]
            players = defaultdict(Counter)
            for annual, lines in pool.map(collect, years):
                for state, row in enumerate(annual):
                    counts[state].update(row)
                for key, line in lines.items():
                    players[key].update(line)
            profiles = player_profiles(players)
            assert all(set(row) == set("BCSFXH") for row in counts)
            (ROOT / f"{decade}-pitches.json").write_text(
                json.dumps(
                    dict(counts=counts, profiles=profiles), separators=(",", ":")
                )
            )
            print(
                decade,
                sum(counts[0].values()),
                "plate appearances",
                len(profiles),
                "profiles",
                flush=True,
            )


if __name__ == "__main__":
    build()
