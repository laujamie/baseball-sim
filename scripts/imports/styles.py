"""Pitching styles and opponent-adjusted hitter splits from Retrosheet."""

from collections import Counter, defaultdict


def style(profile):
    # Scale departures from the decade mix so rare outcomes can compete
    # with common ones. These are descriptive labels, not pitch types.
    scores = {
        "whiff": (profile["S"] - 1) / 0.18,
        "called": (profile["C"] - 1) / 0.12,
        "ground": (profile["ground"] - 1) / 0.12,
        "fly": (profile["fly"] - 1) / 0.12,
        "control": (1 - profile["B"]) / 0.05,
        "contact": (profile["X"] - 1) / 0.10,
    }
    return max(scores, key=scores.get)


def baseline_odds(players, event, opportunity="pa", priors=(100, 150)):
    """Batter odds times pitcher odds relative to league average."""
    league = Counter()
    for (role, _), line in players.items():
        if role == "bat":
            league.update(line)
    rate = league[event] / league[opportunity]
    result = {}
    for key, line in players.items():
        prior = priors[0] if key[0] == "bat" else priors[1]
        p = (line[event] + prior * rate) / (line[opportunity] + prior)
        odds = p / (1 - p)
        result[key] = odds if key[0] == "bat" else odds / (rate / (1 - rate))
    return result


def responses(pairs, styles, base, event, opportunity="pa"):
    """One regularized logistic update, centered within hitter and style."""
    cells = defaultdict(Counter)
    totals = defaultdict(Counter)
    for (bat, arm), line in pairs.items():
        if arm not in styles or not line[opportunity]:
            continue
        kind = styles[arm]
        odds = base["bat", bat] * base["arm", arm]
        p = odds / (1 + odds)
        diff = line[event] - line[opportunity] * p
        info = line[opportunity] * p * (1 - p)
        for cell in (cells[bat, kind], totals[kind]):
            cell["diff"] += diff
            cell["info"] += info
    # Remove systematic baseline misses shared by everyone facing that style.
    hitters = defaultdict(Counter)
    for (bat, kind), cell in cells.items():
        group = totals[kind]
        cell["diff"] -= cell["info"] * group["diff"] / group["info"]
        hitters[bat].update(cell)
    # A 500-unit information prior keeps noisy splits close to neutral.
    result = defaultdict(dict)
    centers = Counter()
    for (bat, kind), cell in cells.items():
        total = hitters[bat]
        diff = cell["diff"] - cell["info"] * total["diff"] / total["info"]
        value = diff / (cell["info"] + 500)
        result[bat][kind] = value
        centers[bat] += value * cell["info"] / total["info"]
    for bat, values in result.items():
        for kind in values:
            values[kind] = round(values[kind] - centers[bat], 6)
    return result
