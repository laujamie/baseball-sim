from collections import defaultdict

MIN_HITTER_PA = 200
MIN_PITCHING_WORKLOAD = {
    "sp": (10, 80),
    "rp": (20, 30),
}
OUTS_PER_INNING = 3
# Keep these in sync with the prior reversal in ratings/profiles.ts.
HITTER_PRIOR_PA = 100
PITCHER_PRIOR_BF = 80


def eligible(role, stats):
    if role == "bat":
        return stats["plateAppearances"] >= MIN_HITTER_PA
    games, innings = MIN_PITCHING_WORKLOAD[role]
    return stats["gamesPlayed"] >= games and stats["outs"] >= innings * OUTS_PER_INNING


def compile_cards(data, annual_rates):
    groups = defaultdict(dict)
    for year, team, rows in data:
        for row in rows:
            role = row.get("split", {}).get("code", "bat")
            pid = row["player"]["id"]
            key = year // 10 * 10, team, pid, role
            assert year not in groups[key]
            groups[key][year] = row
    for (decade, team, pid, role), rows in groups.items():
        qualified = sorted(y for y, r in rows.items() if eligible(role, r["stat"]))
        if not qualified:
            continue
        actual = defaultdict(int)
        expected = defaultdict(float)
        pa = g = sv = holds = 0
        for year, row in rows.items():
            s = row["stat"]
            n = s["plateAppearances" if role == "bat" else "battersFaced"]
            pa += n
            g += s["gamesPlayed"]
            sv += s.get("saves", 0)
            holds += s.get("holds", 0)
            counts = dict(
                K=s["strikeOuts"],
                BB=s["baseOnBalls"],
                HBP=s["hitByPitch"],
                HR=s["homeRuns"],
            )
            if role == "bat":
                counts["2B"] = s["doubles"]
                counts["3B"] = s["triples"]
                counts["1B"] = s["hits"] - s["doubles"] - s["triples"] - s["homeRuns"]
            for event, count in counts.items():
                actual[event] += count
                expected[event] += n * annual_rates[year][event]
        prior = HITTER_PRIOR_PA if role == "bat" else PITCHER_PRIOR_BF
        ratios = {
            k: round((actual[k] / expected[k] * pa + prior) / (pa + prior), 7)
            for k in actual
        }
        card = dict(
            decade=decade,
            team=team,
            id=pid,
            role=role,
            name=row["player"]["fullName"],
            years=sorted(rows),
            qualified=qualified,
            pa=pa,
            actual=actual,
            ratios=ratios,
        )
        if role != "bat":
            card.update(
                g=g,
                sv=sv,
                holds=holds,
            )
        yield card
