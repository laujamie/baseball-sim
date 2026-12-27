"""Build one standalone input per decade from Retrosheet's annual CSV archives.

The information used here was obtained free of charge from and is copyrighted
by Retrosheet. Interested parties may contact Retrosheet at "www.retrosheet.org".
"""

import csv
import hashlib
import io
import json
import subprocess
import sys
import zipfile
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from decade import compile_cards
from opponents import equal_workload_slots
from play_rows import play_rows

ROOT = Path(__file__).resolve().parents[2] / "data" / "retrosheet"
CODES = dict(
    ANA="LAA",
    FLO="MIA",
    MON="WSN",
    CHA="CHW",
    CHN="CHC",
    KCA="KCR",
    LAN="LAD",
    NYA="NYY",
    NYN="NYM",
    OAK="ATH",
    SDN="SDP",
    SFN="SFG",
    SLN="STL",
    TBA="TBR",
    WAS="WSN",
)
POSITIONS = dict(zip("23456789", ["C", "1B", "2B", "3B", "SS", "OF", "OF", "OF"]))
DECADES = (2000, 2010, 2020)
LAST_YEAR = 2026


def player_id(code):
    # Eight Retrosheet characters fit losslessly in a JS safe integer.
    alphabet = "0123456789abcdefghijklmnopqrstuvwxyz-"
    assert len(code) == 8
    result = 0
    for c in code:
        result = result * len(alphabet) + alphabet.index(c)
    return result


ARCHIVE_DIGESTS = {
    filename: digest
    for digest, filename in (
        line.split()
        for line in Path(__file__).with_suffix(".sha256").read_text().splitlines()
    )
}


def verify_archive(path, year):
    expected = ARCHIVE_DIGESTS[f"{year}.zip"]
    actual = hashlib.sha256(path.read_bytes()).hexdigest()
    if actual != expected:
        raise ValueError(
            f"{year} Retrosheet archive changed or is corrupt. Expected {expected}, got {actual}. Check the source before updating retrosheet.sha256."
        )


def read_year(year):
    path = ROOT / f"{year}.zip"
    if not path.exists():
        tmp = path.with_suffix(".part")
        subprocess.run(
            [
                "curl",
                "-fsSL",
                "--retry",
                "3",
                f"https://www.retrosheet.org/downloads/{year}/{year}csvs.zip",
                "-o",
                str(tmp),
            ],
            check=True,
        )
        verify_archive(tmp, year)
        with zipfile.ZipFile(tmp) as z:
            assert z.testzip() is None
        tmp.replace(path)
    else:
        verify_archive(path, year)
    with zipfile.ZipFile(path) as z:

        def rows(table):
            with z.open(f"{year}{table}.csv") as file:
                for row in csv.DictReader(io.TextIOWrapper(file, encoding="utf-8-sig")):
                    if row.get("gametype", "regular") == "regular":
                        yield row

        names = {r["id"]: r["first"] + " " + r["last"] for r in rows("allplayers")}
        games = {r["gid"] for r in rows("gameinfo")}
        schedules = defaultdict(list)
        wins = Counter()
        for row in rows("teamstats"):
            team = CODES.get(row["team"], row["team"])
            wins[team] += row["win"] == "1"
            order = [player_id(row[f"start_l{i}"]) for i in range(1, 10)]
            starter = player_id(row["start_f1"])
            schedules[team].append([starter, *order])
        assert sum(map(len, schedules.values())) == 2 * len(games)
        positions = defaultdict(set)
        for r in rows("fielding"):
            if r["d_pos"] in POSITIONS:
                positions[r["team"], r["id"]].add(POSITIONS[r["d_pos"]])
        lead_at_pitcher_entry = {}
        ground = air = 0
        interference = Counter()
        reader = play_rows(z, year)
        header = next(reader)
        gid, arm, side, v, h, go, fly, line, before, after, xi = map(
            header.index,
            "gid pitcher top_bot score_v score_h ground fly line outs_pre outs_post xi".split(),
        )
        for play in reader:
            if play[gid] not in games:
                continue
            key = play[gid], play[arm]
            if key not in lead_at_pitcher_entry:
                lead_at_pitcher_entry[key] = (int(play[h]) - int(play[v])) * (
                    1 if play[side] == "0" else -1
                )
            if play[xi] == "1":
                interference[key] += 1
            if play[before] != play[after]:
                ground += play[go] == "1"
                air += play[fly] == "1" or play[line] == "1"
        stats = defaultdict(Counter)
        for prefix, table in [("b_", "batting"), ("p_", "pitching")]:
            for r in rows(table):
                assert r["stattype"] == "value"
                bat = prefix == "b_"
                role = "bat"
                if not bat:
                    role = "sp" if r["p_gs"] == "1" else "rp"
                s = stats[r["team"], r["id"], role]
                s["gamesPlayed"] += 1
                for col, k in zip(
                    "h d t hr w k hbp r".split(),
                    "hits doubles triples homeRuns baseOnBalls strikeOuts hitByPitch runs".split(),
                ):
                    s[k] += int(r[prefix + col])
                if bat:
                    s["plateAppearances"] += int(r["b_pa"])
                    s["atBats"] += int(r["b_ab"])
                    s["sf"] += int(r["b_sf"])
                else:
                    s["battersFaced"] += int(r["p_bfp"])
                    s["outs"] += int(r["p_ipouts"])
                    s["er"] += int(r["p_er"])
                    s["atBats"] -= interference[r["gid"], r["id"]]
                    s["saves"] += r["save"] == "1"
                    lead = lead_at_pitcher_entry.get((r["gid"], r["id"]), 0)
                    # pitching.csv omits holds, so setup usage is an estimate.
                    s["holds"] += int(
                        role == "rp"
                        and 1 <= lead <= 3
                        and int(r["p_ipouts"]) > 0
                        and int(r["p_r"]) < lead
                        and not r["p_gf"]
                        and not r["wp"]
                    )
                    s["atBats"] += int(r["p_bfp"]) - sum(
                        int(r["p_" + col]) for col in ("w", "hbp", "sh", "sf")
                    )
        batting = sum(
            (s for (*_, role), s in stats.items() if role == "bat"), Counter()
        )
        pitching = sum(
            (s for (*_, role), s in stats.items() if role != "bat"), Counter()
        )
        assert batting["plateAppearances"] == pitching["battersFaced"]
        for k in "atBats hits doubles triples homeRuns baseOnBalls strikeOuts hitByPitch runs".split():
            assert batting[k] == pitching[k], (year, k, batting[k], pitching[k])
        assert sum(
            s["gamesPlayed"] for (*_, role), s in stats.items() if role == "sp"
        ) == 2 * len(games)
        n = batting["plateAppearances"]
        freq = dict(
            K=batting["strikeOuts"],
            BB=batting["baseOnBalls"],
            HBP=batting["hitByPitch"],
            HR=batting["homeRuns"],
        )
        freq["2B"] = batting["doubles"]
        freq["3B"] = batting["triples"]
        freq["1B"] = batting["hits"] - freq["HR"] - freq["2B"] - freq["3B"]
        rest = n - sum(freq.values())
        share = ground / (ground + air)
        assert ground + air > n * 0.4 and 0.3 < share < 0.65
        freq.update(
            GO=rest * share, FO=rest * (1 - share) * 0.8, LO=rest * (1 - share) * 0.2
        )
        clubs = defaultdict(list)
        for (team, code, role), s in stats.items():
            s["totalBases"] = (
                s["hits"] + s["doubles"] + 2 * s["triples"] + 3 * s["homeRuns"]
            )
            clubs[CODES.get(team, team)].append(
                dict(
                    player=dict(id=player_id(code), fullName=names[code], retro=code),
                    split=dict(code=role),
                    stat=s,
                    positions=sorted(positions[team, code]),
                )
            )
        assert len(clubs) == 30
        print(year, len(games), n, round(share, 4), flush=True)
        return (
            dict(
                games=len(games),
                pa=n,
                outs=pitching["outs"],
                er=pitching["er"],
                ab=batting["atBats"],
                sf=batting["sf"],
                runs=batting["runs"],
                era={k: v / n for k, v in freq.items()},
            ),
            clubs,
            dict(schedules=schedules, wins=wins),
        )


def build_decade(decade):
    years = range(decade, min(decade + 10, LAST_YEAR + 1))
    annual = {}
    opponents = {}
    rosters = {}
    totals = defaultdict(Counter)
    positions = defaultdict(set)
    ids = {}
    lines = []
    with ProcessPoolExecutor(4) as pool:
        for year, (league, clubs, roster) in zip(years, pool.map(read_year, years)):
            rosters[year] = roster
            annual[year] = league
            opponents[year] = {}
            for team, rows in clubs.items():
                lines.append((year, team, rows))
                opponents[year][team] = {}
                staff = set()
                for role, size in [("bat", 9), ("sp", 5), ("rp", 8)]:
                    group = [r for r in rows if r["split"]["code"] == role]
                    opponents[year][team][role] = equal_workload_slots(
                        group, role, size, set() if role == "bat" else staff
                    )
                for row in rows:
                    pid = row["player"]["id"]
                    ids[pid] = row["player"]["retro"]
                    role = row["split"]["code"]
                    totals[team, pid, role].update(row["stat"])
                    positions[f"{decade}/{team}/{pid}"].update(row["positions"])
    cards = list(
        compile_cards(lines, {y: season["era"] for y, season in annual.items()})
    )
    scorebook = {}
    for c in cards:
        c["retro"] = ids[c["id"]]
        c["stats"] = totals[c["team"], c["id"], c["role"]]
        stat = c["stats"]
        scorebook[f"{c['team']}/{c['id']}/{c['role']}"] = dict(
            ab=stat["atBats"],
            sf=stat.pop("sf", 0),
            hbp=stat["hitByPitch"],
            outs=stat["outs"],
            er=stat.pop("er", 0),
        )
    history = []
    for year, team, rows in lines:
        for row in rows:
            stat = row["stat"]
            role = row["split"]["code"]
            n = stat["plateAppearances" if role == "bat" else "battersFaced"]
            if n or role != "rp":
                history.append(
                    dict(
                        year=year,
                        name=row["player"]["fullName"],
                        games=stat["gamesPlayed"],
                        saves=stat["saves"],
                        holds=stat["holds"],
                        team=team,
                        id=row["player"]["id"],
                        role=role,
                        pa=n,
                        K=stat["strikeOuts"],
                        BB=stat["baseOnBalls"],
                        HBP=stat["hitByPitch"],
                        HR=stat["homeRuns"],
                        hits=stat["hits"],
                        doubles=stat["doubles"],
                        triples=stat["triples"],
                    )
                )
    result = dict(
        scorebook=scorebook,
        history=history,
        rosters=rosters,
        annual=annual,
        opponents=opponents,
        cards=cards,
        positions={k: sorted(v) for k, v in positions.items() if v},
    )
    (ROOT / f"{decade}s.json").write_text(json.dumps(result, separators=(",", ":")))
    print(decade, len(cards), "cards", flush=True)


def build():
    ROOT.mkdir(parents=True, exist_ok=True)
    for decade in DECADES:
        build_decade(decade)
    build_research_baseline()


def build_research_baseline():
    with zipfile.ZipFile(ROOT / "2025.zip") as z:
        subprocess.run(
            [sys.executable, str(Path(__file__).with_name("transitions.py")), "-"],
            input=z.read("2025plays.csv"),
            check=True,
        )


if __name__ == "__main__":
    build()
