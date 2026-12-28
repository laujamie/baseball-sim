import json
from collections import Counter, defaultdict
from pathlib import Path


def equal_workload_slots(rows, role, size, used):
    contributions = []
    unit = "pa" if role == "bat" else "games"
    total = sum(s[unit] for s in rows)
    width = total / size
    bins = [Counter() for _ in range(size)]
    start = 0
    ordered = sorted(rows, key=lambda x: -x[unit])
    for s in ordered:
        end = start + s[unit]
        for j, b in enumerate(bins):
            overlap = min(end, (j + 1) * width) - max(start, j * width)
            if overlap <= 0:
                continue
            contributions.append((overlap, j, s["name"]))
            frac = overlap / s[unit]
            b.update({k: v * frac for k, v in s.items() if type(v) is int})
        start = end
    names = {}
    for _, slot, name in sorted(contributions, key=lambda entry: -entry[0]):
        if slot not in names and name not in used:
            names[slot] = name
            used.add(name)
    # A high-volume reliever can cover multiple slots. Use the next regular once.
    remaining = (r["name"] for r in ordered if r["name"] not in used)
    result = []
    for j, b in enumerate(bins):
        name = names.get(j) or next(remaining)
        used.add(name)
        n = b["pa"]
        events = dict(
            K=b["K"],
            BB=b["BB"],
            HBP=b["HBP"],
            HR=b["HR"],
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
                g=b["games"],
                sv=b["saves"],
                holds=b["holds"],
            )
        )
    for k in ["hits", "HR", "K", unit]:
        assert abs(sum(b[k] for b in bins) - sum(s[k] for s in rows)) < 1e-5
    return result


def build():
    data = Path(__file__).resolve().parents[3] / "data"
    output = data / "research"
    output.mkdir(exist_ok=True)
    for source in sorted((data / "retrosheet").glob("????s.json")):
        groups = defaultdict(list)
        for line in json.loads(source.read_text())["history"]:
            groups[line["year"], line["team"]].append(line)
        opponents = defaultdict(dict)
        for (year, team), players in groups.items():
            staff = set()
            club = opponents[year][team] = {}
            for role, size in [("bat", 9), ("sp", 5), ("rp", 8)]:
                group = [r for r in players if r["role"] == role]
                club[role] = equal_workload_slots(
                    group, role, size, set() if role == "bat" else staff
                )
        (output / source.name).write_text(json.dumps(opponents, separators=(",", ":")))


if __name__ == "__main__":
    build()
