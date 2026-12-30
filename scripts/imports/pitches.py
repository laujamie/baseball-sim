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
from styles import baseline_odds, responses, style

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


def collect(year, *, contact_audit=False):
    archive = ROOT / f"{year}.zip"
    verify_archive(archive, year)
    counts = [Counter() for _ in range(12)]
    players = defaultdict(Counter)
    pairs = defaultdict(Counter)
    with zipfile.ZipFile(archive) as z:
        rows = play_rows(z, year)
        header = next(rows)
        game, pa, iw, seq, bat, arm, hit, out, k, bb, hbp = map(
            header.index,
            "gametype pa iw pitches batter pitcher hittype othout k walk hbp".split(),
        )
        if contact_audit:
            single, double, triple, hr, bunt, xi = map(
                header.index, "single double triple hr bunt xi".split()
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
            pair = pairs[row[bat], row[arm]]
            batter = players["bat", row[bat]]
            pitcher = players["arm", row[arm]]
            for line in (batter, pitcher, pair):
                line["pa"] += 1
                line["K"] += int(row[k])
                line["BB"] += int(row[bb])
            if contact_audit and last == "X" and row[bunt] != "1" and row[xi] != "1":
                homer = int(row[hr])
                hit_in_play = int(row[single]) + int(row[double]) + int(row[triple])
                for line in (batter, pitcher, pair):
                    line["contact"] += 1
                    line["HR"] += homer
                    line["in_play"] += 1 - homer
                    line["hit"] += hit_in_play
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
    return counts, dict(players), dict(pairs)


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
        if not group:
            continue
        # Match the outs-only audit. Center in the source decade before
        # comparing players from different periods.
        out_fields = ("ground", "fly", "line")
        population = sum(league[key] for key in out_fields)
        league_gap = (league["fly"] - league["ground"]) / population
        out_prior = 400
        for pid, line in group.items():
            pitches = relative_mix(line, league, "BCSFX", prior=600)
            outs = relative_mix(line, league, out_fields, prior=out_prior)
            n = sum(line[key] for key in out_fields)
            gap = line["fly"] - line["ground"] - n * league_gap
            balance = gap / (2 * (n + out_prior))
            profile = {**pitches, **outs, "flyGroundBalance": round(balance, 7)}
            if role == "arm" and line["pa"] >= 100:
                profile["style"] = style(profile)
            profiles[role, pid] = profile
    return profiles


def pitcher_styles(profiles):
    return {
        pid: profile["style"]
        for (role, pid), profile in profiles.items()
        if role == "arm" and "style" in profile
    }


def build():
    with ProcessPoolExecutor(5) as pool:
        for decade in DECADES:
            if decade < 2000:
                continue
            years = range(decade, min(decade + 10, LAST_YEAR + 1))
            counts = [Counter() for _ in range(12)]
            players = defaultdict(Counter)
            pairs = defaultdict(Counter)
            for annual, lines, matchups in pool.map(collect, years):
                for state, row in enumerate(annual):
                    counts[state].update(row)
                for key, line in matchups.items():
                    pairs[key].update(line)
                for key, line in lines.items():
                    players[key].update(line)
            profiles = player_profiles(players)
            styles = pitcher_styles(profiles)
            for event in ("K", "BB"):
                effects = responses(pairs, styles, baseline_odds(players, event), event)
                for bat, values in effects.items():
                    profiles["bat", bat][event + "ByStyle"] = values
            profiles = {
                f"{role}/{player_id(pid)}": profile
                for (role, pid), profile in profiles.items()
            }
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
