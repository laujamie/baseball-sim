"""Build one standalone input per decade from Retrosheet's annual CSV archives.

The information used here was obtained free of charge from and is copyrighted
by Retrosheet. Interested parties may contact Retrosheet at "www.retrosheet.org".
"""

import csv
import hashlib
import io
import json
import subprocess
import zipfile
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from calendar_games import export_calendar
from daily_logs import LOG_YEARS, partition
from decade import compile_cards
from play_rows import play_rows

ROOT = Path(__file__).resolve().parents[2] / "data" / "retrosheet"
CODES = dict(
    BRO="LAD",
    BSN="ATL",
    MLN="ATL",
    NY1="SFG",
    PHA="ATH",
    KC1="ATH",
    SLA="BAL",
    MLA="BAL",
    BLA="NYY",
    WS1="MIN",
    WS2="TEX",
    CAL="LAA",
    SE1="MIL",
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
FIRST_YEAR = 1895
DECADES = range(1890, 2030, 10)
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


def download(year):
    path = ROOT / f"{year}.zip"
    source = f"{year}/{year}csvs" if isinstance(year, int) else year
    if not path.exists():
        tmp = path.with_suffix(".part")
        subprocess.run(
            [
                "curl",
                "-fsSL",
                "--retry",
                "3",
                f"https://www.retrosheet.org/downloads/{source}.zip",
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
    return path


def prepare_logs():
    partition(
        ROOT,
        {key: download(key) for key in ("biodata", "batting", "pitching", "teamstats")},
    )


def read_year(year):
    path = ROOT / f"{year}-logs.zip" if year in LOG_YEARS else download(year)
    with zipfile.ZipFile(path) as z:
        historical = year < 2000

        def rows(table):
            with z.open(f"{year}{table}.csv") as file:
                for row in csv.DictReader(io.TextIOWrapper(file, encoding="utf-8-sig")):
                    if row.get("gametype", "regular") == "regular":
                        # Official corrections and bounds can repeat a game line.
                        if historical and row.get("stattype", "value") != "value":
                            continue
                        yield row

        names = {r["id"]: r["first"] + " " + r["last"] for r in rows("allplayers")}
        games = {r["gid"] for r in rows("gameinfo")}
        schedules = defaultdict(list)
        wins = Counter()
        for row in rows("teamstats"):
            team = CODES.get(row["team"], row["team"])
            wins[team] += row["win"] == "1"
            if historical and any(
                len(row[k]) != 8
                for k in ["start_f1", *(f"start_l{i}" for i in range(1, 10))]
            ):
                continue
            order = [player_id(row[f"start_l{i}"]) for i in range(1, 10)]
            starter = player_id(row["start_f1"])
            schedules[team].append([starter, *order])
        if not historical:
            assert sum(map(len, schedules.values())) == 2 * len(games)
        positions = defaultdict(set)
        catchers = defaultdict(Counter)
        for r in rows("fielding"):
            if (
                r["d_pos"] == "2"
                and r["stattype"] == "value"
                and r["d_cs"]
                and r["d_sb"]
            ):
                catchers[player_id(r["id"])].update(
                    caught=int(r["d_cs"] or 0), allowed=int(r["d_sb"] or 0)
                )
            if r["d_pos"] in POSITIONS:
                positions[r["team"], r["id"]].add(POSITIONS[r["d_pos"]])
        pitch_totals = Counter()
        lead_at_pitcher_entry = {}
        ground = flies = liners = 0
        interference = Counter()
        players = {r["id"]: r for r in rows("allplayers")}
        starts = {(r["gid"], r["id"]) for r in rows("pitching") if r["p_gs"] == "1"}
        splits = defaultdict(lambda: [0] * 10)
        reader = play_rows(z, year) if f"{year}plays.csv" in z.namelist() else None
        exposure = defaultdict(Counter)
        if reader:
            header = next(reader)
            sequence = header.index("pitches")
            gid, arm, side, v, h, go, fly, line, before, after, xi = map(
                header.index,
                "gid pitcher top_bot score_v score_h ground fly line outs_pre outs_post xi".split(),
            )
            bat_id, bt, pt, bh, ph, pa = map(
                header.index, "batter batteam pitteam bathand pithand pa".split()
            )
            fields = list(
                map(header.index, "k walk hbp single double triple hr ab sf".split())
            )
            catcher, first, second, third = map(
                header.index, "f2 br1_pre br2_pre br3_pre".split()
            )
            steals = [header.index(k) for k in "sb2 sb3 sbh cs2 cs3 csh".split()]
            chances = Counter()
            tries = Counter()
            observed = Counter()
            for play in reader:
                if play[gid] not in games:
                    continue
                # Compare the active battery with the same season and base-out state.
                if play[first] or play[second] or play[third]:
                    attempts = sum(play[i] == "1" for i in steals)
                    if attempts or play[pa] == "1":
                        state = (
                            play[before],
                            bool(play[first]),
                            bool(play[second]),
                            bool(play[third]),
                        )
                        chances[state] += 1
                        tries[state] += attempts
                        for position, code in (("P", play[arm]), ("C", play[catcher])):
                            if code:
                                exposure[position, code][state] += 1
                                observed[position, code] += attempts
                key = play[gid], play[arm]
                # Runner-only rows repeat the current PA's prefix. Count the sequence
                # once when the batter finishes or a runner makes the third out.
                if play[pa] == "1" or play[after] == "3":
                    pitch_totals[key] += sum(
                        code in "BCFHIKLMOPQRSTUXY" for code in play[sequence]
                    )
                if play[pa] == "1":
                    throws = play[ph]
                    side_at_bat = play[bh]
                    if side_at_bat == "B":
                        side_at_bat = "R" if throws == "L" else "L"
                    if historical and (
                        throws not in ("L", "R") or side_at_bat not in ("L", "R")
                    ):
                        continue
                    assert throws in ("L", "R") and side_at_bat in ("L", "R")
                    hitter = splits[play[bt], play[bat_id], "bat", throws]
                    pitcher = splits[
                        play[pt],
                        play[arm],
                        "sp" if key in starts else "rp",
                        side_at_bat,
                    ]
                    hitter[0] += 1
                    pitcher[0] += 1
                    for i, j in enumerate(fields, 1):
                        if play[j] == "1":
                            hitter[i] += 1
                            pitcher[i] += 1
                if key not in lead_at_pitcher_entry:
                    lead_at_pitcher_entry[key] = (int(play[h]) - int(play[v])) * (
                        1 if play[side] == "0" else -1
                    )
                if play[xi] == "1":
                    interference[key] += 1
                if play[before] != play[after]:
                    ground += play[go] == "1"
                    flies += play[fly] == "1"
                    liners += play[line] == "1"
        stats = defaultdict(Counter)
        for prefix, table in [("b_", "batting"), ("p_", "pitching")]:
            for r in rows(table):
                if historical and (
                    len(r["id"]) != 8 or not r["b_pa" if prefix == "b_" else "p_bfp"]
                ):
                    continue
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
                    s[k] += int(r[prefix + col] or 0)
                if bat:
                    s["plateAppearances"] += int(r["b_pa"] or 0)
                    s["atBats"] += int(r["b_ab"] or 0)
                    s["sf"] += int(r["b_sf"] or 0)
                    s["stolen"] += int(r["b_sb"] or 0)
                    s["attempts"] += int(r["b_sb"] or 0) + int(r["b_cs"] or 0)
                    if r["b_cs"]:
                        s["trackedSteals"] += int(r["b_sb"] or 0)
                        s["trackedAttempts"] += int(r["b_sb"] or 0) + int(r["b_cs"])
                    s["sacrifices"] += int(r["b_sh"] or 0)
                else:
                    if r["p_cs"] and r["p_sb"]:
                        s["caught"] += int(r["p_cs"])
                        s["allowed"] += int(r["p_sb"])
                    s["battersFaced"] += int(r["p_bfp"] or 0)
                    pitches = pitch_totals[r["gid"], r["id"]]
                    s["pitches"] += (
                        pitches
                        if not historical or pitches >= int(r["p_bfp"])
                        else round(3.85 * int(r["p_bfp"]))
                    )
                    s["outs"] += int(r["p_ipouts"] or 0)
                    if not r["p_er"]:
                        s["unclassifiedRuns"] += int(r["p_r"] or 0)
                    s["er"] += int(r["p_er"] or 0)
                    s["atBats"] -= interference[r["gid"], r["id"]]
                    s["saves"] += r["save"] == "1"
                    lead = lead_at_pitcher_entry.get((r["gid"], r["id"]), 0)
                    # pitching.csv omits holds, so setup usage is an estimate.
                    s["holds"] += int(
                        role == "rp"
                        and 1 <= lead <= 3
                        and int(r["p_ipouts"] or 0) > 0
                        and int(r["p_r"] or 0) < lead
                        and not r["p_gf"]
                        and not r["wp"]
                    )
                    s["atBats"] += int(r["p_bfp"] or 0) - sum(
                        int(r["p_" + col] or 0) for col in ("w", "hbp", "sh", "sf")
                    )
        batting = sum(
            (s for (*_, role), s in stats.items() if role == "bat"), Counter()
        )
        pitching = sum(
            (s for (*_, role), s in stats.items() if role != "bat"), Counter()
        )
        if not historical:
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
        classified = ground + flies + liners
        if historical and (
            classified <= n * 0.4 or not 0.3 < ground / classified < 0.65
        ):
            ground, flies, liners, classified = 50, 35, 15, 100
        assert historical or (classified > n * 0.4 and 0.3 < ground / classified < 0.65)
        freq.update(
            GO=rest * ground / classified,
            FO=rest * flies / classified,
            LO=rest * liners / classified,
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
                    hand=players[code]["bat" if role == "bat" else "throw"].replace(
                        "?", "R"
                    )
                    or "R",
                    splits=[splits[team, code, role, h] for h in ("L", "R")],
                    positions=sorted(positions[team, code]),
                )
            )
        attempt_rates = {}
        for (pos, code), states in exposure.items():
            expected = sum(
                n * tries[state] / chances[state] for state, n in states.items()
            )
            attempt_rates[pos, player_id(code)] = (observed[pos, code], expected)
        if not historical:
            assert len(clubs) == 30
        print(year, len(games), n, round(ground / classified, 4), flush=True)
        return (
            dict(
                games=len(games),
                pa=n,
                outs=pitching["outs"],
                # Estimate only the league FIP baseline, never a player's ERA.
                er=pitching["er"] + 0.7 * pitching["unclassifiedRuns"],
                ab=batting["atBats"],
                sf=batting["sf"],
                runs=batting["runs"],
                era={k: v / n for k, v in freq.items()},
            ),
            clubs,
            dict(schedules=schedules, wins=wins),
            catchers,
            attempt_rates,
        )


def build_decade(decade):
    years = range(max(FIRST_YEAR, decade), min(decade + 10, LAST_YEAR + 1))
    annual = {}
    rosters = {}
    totals = defaultdict(Counter)
    positions = defaultdict(set)
    ids = {}
    lines = []
    catching = defaultdict(Counter)
    attempt_totals = defaultdict(Counter)
    with ProcessPoolExecutor(4) as pool:
        for year, (league, clubs, roster, catchers, rates) in zip(
            years, pool.map(read_year, years)
        ):
            for key, (actual, expected) in rates.items():
                attempt_totals[key].update(actual=actual, expected=expected)
            for pid, counts in catchers.items():
                catching[pid].update(counts)
            rosters[year] = roster
            annual[year] = league
            for team, rows in clubs.items():
                lines.append((year, team, rows))
                for row in rows:
                    pid = row["player"]["id"]
                    ids[pid] = row["player"]["retro"]
                    role = row["split"]["code"]
                    totals[team, pid, role].update(row["stat"])
                    positions[f"{decade}/{team}/{pid}"].update(row["positions"])
    # Pool across clubs in this decade. Shrink short stints toward league rates.
    runners = defaultdict(Counter)
    pitching = defaultdict(Counter)
    for (_, pid, role), stat in totals.items():
        if role == "bat":
            runners[pid].update(
                attempts=stat["attempts"],
                stolen=stat["trackedSteals"],
                trackedAttempts=stat["trackedAttempts"],
                reaches=stat["hits"]
                - stat["homeRuns"]
                + stat["baseOnBalls"]
                + stat["hitByPitch"],
                sacrifices=stat["sacrifices"],
                pa=stat["plateAppearances"],
            )
        else:
            pitching[pid].update(caught=stat["caught"], allowed=stat["allowed"])
    league = Counter()
    for counts in runners.values():
        league.update(counts)

    league_success = (
        league["stolen"] / league["trackedAttempts"]
        if 0 < league["stolen"] < league["trackedAttempts"]
        else 0.7
    )

    def defense_profiles(records, prior, position):
        total = sum(records.values(), Counter())
        baseline = (
            total["caught"] / (total["caught"] + total["allowed"])
            if total["caught"] and total["allowed"]
            else 0.3
        )
        profiles = {}
        for pid, counts in records.items():
            attempts = counts["caught"] + counts["allowed"]
            rate = (counts["caught"] + prior * baseline) / (attempts + prior)
            volume = attempt_totals[position, pid]
            profiles[pid] = dict(
                attemptRatio=round(
                    (volume["actual"] + 20) / (volume["expected"] + 20), 4
                ),
                caught=counts["caught"],
                attempts=attempts,
                caughtOdds=round((rate / (1 - rate)) / (baseline / (1 - baseline)), 4),
            )
        return profiles

    catchers = defense_profiles(catching, 60, "C")
    pitchers = defense_profiles(pitching, 20, "P")

    def tendencies(pid):
        line = runners[pid]
        expected = line["reaches"] * league["attempts"] / league["reaches"]
        bunts = line["pa"] * league["sacrifices"] / league["pa"]
        # Add 20 league-average attempts before comparing success odds.
        success = (line["stolen"] + 20 * league_success) / (
            line["trackedAttempts"] + 20
        )
        relative_odds = (success / (1 - success)) / (
            league_success / (1 - league_success)
        )
        return dict(
            **({"catcher": catchers[pid]} if pid in catching else {}),
            stolen=line["stolen"],
            attempts=line["trackedAttempts"],
            stealOdds=round(relative_odds, 4),
            steal=round((line["attempts"] + 5) / (expected + 5), 3),
            bunt=round((line["sacrifices"] + 3) / (bunts + 3), 3),
        )

    cards = list(compile_cards(lines))
    scorebook = {}
    for c in cards:
        c["retro"] = ids[c["id"]]
        if c["role"] == "bat":
            c["tendencies"] = tendencies(c["id"])
        else:
            c["holdRunners"] = pitchers[c["id"]]
        stat = totals[c["team"], c["id"], c["role"]]
        c["totals"] = [
            stat["hits"],
            stat["homeRuns"],
            stat["strikeOuts"],
            stat["baseOnBalls"],
            stat["totalBases"],
        ]
        scorebook[f"{c['team']}/{c['id']}/{c['role']}"] = dict(
            ab=stat["atBats"],
            sf=stat.pop("sf", 0),
            hbp=stat["hitByPitch"],
            outs=stat["outs"],
            er=None if stat["unclassifiedRuns"] else stat["er"],
        )
    history = []
    for year, team, rows in lines:
        for row in rows:
            stat = row["stat"]
            role = row["split"]["code"]
            n = stat["plateAppearances" if role == "bat" else "battersFaced"]
            history.append(
                dict(
                    **(
                        {"tendencies": tendencies(row["player"]["id"])}
                        if role == "bat"
                        else {
                            "holdRunners": pitchers[row["player"]["id"]],
                            "pitches": stat["pitches"],
                        }
                    ),
                    year=year,
                    name=row["player"]["fullName"],
                    games=stat["gamesPlayed"],
                    saves=stat["saves"],
                    holds=stat["holds"],
                    team=team,
                    id=row["player"]["id"],
                    role=role,
                    pa=n,
                    hand=row["hand"],
                    splits=row["splits"],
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
        cards=cards,
        positions={k: sorted(v) for k, v in positions.items() if v},
    )
    (ROOT / f"{decade}s.json").write_text(json.dumps(result, separators=(",", ":")))
    print(decade, len(cards), "cards", flush=True)


def build():
    ROOT.mkdir(parents=True, exist_ok=True)
    prepare_logs()
    export_calendar(download("teamstats"), ROOT / "calendar.json", CODES)
    for decade in DECADES:
        build_decade(decade)


if __name__ == "__main__":
    build()
