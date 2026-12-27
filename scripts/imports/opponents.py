from collections import Counter


def equal_workload_slots(players, role, size, used):
    rows = [r["stat"] for r in players]
    contributions = []
    unit = "plateAppearances" if role == "bat" else "gamesPlayed"
    total = sum(s[unit] for s in rows)
    width = total / size
    bins = [Counter() for _ in range(size)]
    start = 0
    ordered = sorted(players, key=lambda x: -x["stat"][unit])
    for row in ordered:
        s = row["stat"]
        end = start + s[unit]
        for j, b in enumerate(bins):
            overlap = min(end, (j + 1) * width) - max(start, j * width)
            if overlap <= 0:
                continue
            contributions.append((overlap, j, row["player"]["fullName"]))
            frac = overlap / s[unit]
            b.update({k: v * frac for k, v in s.items() if type(v) is int})
        start = end
    names = {}
    for _, slot, name in sorted(contributions, key=lambda entry: -entry[0]):
        if slot not in names and name not in used:
            names[slot] = name
            used.add(name)
    # A high-volume reliever can cover multiple slots. Use the next regular once.
    remaining = (
        r["player"]["fullName"] for r in ordered if r["player"]["fullName"] not in used
    )
    result = []
    for j, b in enumerate(bins):
        name = names.get(j) or next(remaining)
        used.add(name)
        n = b["plateAppearances" if role == "bat" else "battersFaced"]
        events = dict(
            K=b["strikeOuts"],
            BB=b["baseOnBalls"],
            HBP=b["hitByPitch"],
            HR=b["homeRuns"],
        )
        events["2B"] = b["doubles"]
        events["3B"] = b["triples"]
        events["1B"] = b["hits"] - events["HR"] - events["2B"] - events["3B"]
        assert n > 0 and sum(events.values()) < n and min(events.values()) >= -1e-7
        result.append(
            dict(
                name=name,
                pa=n,
                events={k: max(0, v) for k, v in events.items()},
                g=b["gamesPlayed"],
                sv=b["saves"],
                holds=b["holds"],
            )
        )
    for k in ["hits", "homeRuns", "strikeOuts", unit]:
        assert abs(sum(b[k] for b in bins) - sum(s[k] for s in rows)) < 1e-5
    return result
