from collections import Counter


def equal_workload_slots(rows, role, size):
    unit = "plateAppearances" if role == "bat" else "gamesPlayed"
    total = sum(s[unit] for s in rows)
    width = total / size
    bins = [Counter() for _ in range(size)]
    start = 0
    for s in sorted(rows, key=lambda x: -x[unit]):
        end = start + s[unit]
        for j, b in enumerate(bins):
            overlap = min(end, (j + 1) * width) - max(start, j * width)
            if overlap <= 0:
                continue
            frac = overlap / s[unit]
            b.update({k: v * frac for k, v in s.items() if type(v) is int})
        start = end
    result = []
    for b in bins:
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
