from collections import defaultdict

MIN_HITTER_PA = 200
MIN_PITCHING_WORKLOAD = {
    "sp": (10, 80),
    "rp": (20, 30),
}
OUTS_PER_INNING = 3


def eligible(role, stats, decade):
    if role == "rp" and decade < 1910:
        return stats["gamesPlayed"] >= 4 and stats["outs"] >= 30
    if role == "bat":
        return stats["plateAppearances"] >= MIN_HITTER_PA
    games, innings = MIN_PITCHING_WORKLOAD[role]
    return stats["gamesPlayed"] >= games and stats["outs"] >= innings * OUTS_PER_INNING


def compile_cards(data):
    groups = defaultdict(dict)
    for year, team, rows in data:
        for row in rows:
            role = row.get("split", {}).get("code", "bat")
            pid = row["player"]["id"]
            key = year // 10 * 10, team, pid, role
            assert year not in groups[key]
            groups[key][year] = row
    for (decade, team, pid, role), rows in groups.items():
        if not any(eligible(role, row["stat"], decade) for row in rows.values()):
            continue
        stats = [row["stat"] for row in rows.values()]
        unit = "plateAppearances" if role == "bat" else "battersFaced"
        card = dict(
            decade=decade,
            team=team,
            id=pid,
            role=role,
            name=next(reversed(rows.values()))["player"]["fullName"],
            years=sorted(rows),
            pa=sum(s[unit] for s in stats),
        )
        if role != "bat":
            card.update(
                pitches=sum(s["pitches"] for s in stats),
                g=sum(s["gamesPlayed"] for s in stats),
                sv=sum(s["saves"] for s in stats),
                holds=sum(s["holds"] for s in stats),
            )
        yield card
