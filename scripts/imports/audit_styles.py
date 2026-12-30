"""Forward test against a binary batter/pitcher odds baseline.

The information used here was obtained free of charge from and is copyrighted
by Retrosheet. Interested parties may contact Retrosheet at "www.retrosheet.org".
"""

from argparse import ArgumentParser
from collections import Counter, defaultdict, deque
from concurrent.futures import ProcessPoolExecutor
from functools import partial
from math import exp, log

from pitches import collect, pitcher_styles, player_profiles
from retrosheet import LAST_YEAR
from styles import baseline_odds, responses

# Separate homers from hits in play so a change to the strikeout or walk
# rate cannot masquerade as an improvement in contact outcomes.
CONTACT = {"HR": ("contact", (200, 350)), "hit": ("in_play", (450, 900))}
PLATE = {"K": ("pa", (100, 150)), "BB": ("pa", (100, 150))}


def score(players, pairs, test, styles, event, opportunity, priors):
    base = baseline_odds(players, event, opportunity, priors)
    effects = responses(pairs, styles, base, event, opportunity)
    totals = Counter()
    for (bat, arm), line in test.items():
        n = line[opportunity]
        if not n or bat not in effects or arm not in styles:
            continue
        adjustment = effects[bat].get(styles[arm], 0)
        odds = base["bat", bat] * base["arm", arm]
        adjusted = odds * exp(adjustment)
        p = odds / (1 + odds)
        q = adjusted / (1 + adjusted)
        successes = line[event]
        totals["opportunities"] += n
        totals["events"] += successes
        totals["log_gain"] += adjustment * successes - n * log(
            (1 + adjusted) / (1 + odds)
        )
        totals["brier_gain"] += (q - p) * (2 * successes - n * (q + p))
        totals["absolute_change"] += n * abs(q - p)
    return totals


def audit(contact=False, per_pa=False):
    events = CONTACT if contact else PLATE
    if per_pa:
        events = {"HR": ("pa", CONTACT["HR"][1])}
    read = partial(collect, contact_audit=contact or per_pa)
    history = deque()
    players = defaultdict(Counter)
    pairs = defaultdict(Counter)
    totals = defaultdict(Counter)
    with ProcessPoolExecutor(5) as pool:
        years = range(2000, LAST_YEAR + 1)
        for year, (_, lines, matchups) in zip(years, pool.map(read, years)):
            if len(history) == 4:
                styles = pitcher_styles(player_profiles(players))
                for event, (opportunity, priors) in events.items():
                    result = score(
                        players, pairs, matchups, styles, event, opportunity, priors
                    )
                    totals[event].update(result)
                    totals[event]["improved"] += result["log_gain"] > 0
                    print(year, event, dict(result), flush=True)
                old_lines, old_pairs = history.popleft()
                for data, old in ((players, old_lines), (pairs, old_pairs)):
                    for key, line in old.items():
                        data[key].subtract(line)
                        if not data[key]["pa"]:
                            del data[key]
            history.append((lines, matchups))
            for data, latest in ((players, lines), (pairs, matchups)):
                for key, line in latest.items():
                    data[key].update(line)
    for event, summary in totals.items():
        print("Total", event, dict(summary))


if __name__ == "__main__":
    parser = ArgumentParser()
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument(
        "--contact",
        action="store_true",
        help="Test home runs per contact and hits per non-homer in play",
    )
    mode.add_argument(
        "--hr-per-pa",
        action="store_true",
        help="Check home runs per completed plate appearance",
    )
    args = parser.parse_args()
    audit(args.contact, args.hr_per_pa)
