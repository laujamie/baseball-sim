"""Forward tests of Retrosheet batted-ball interactions. Requires NumPy.

The information used here was obtained free of charge from and is copyrighted
by Retrosheet. Interested parties may contact Retrosheet at "www.retrosheet.org".
"""

from argparse import ArgumentParser
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from zipfile import ZipFile

import numpy as np
from pitches import decode, pitcher_styles, player_profiles
from play_rows import play_rows
from retrosheet import LAST_YEAR, ROOT, player_id, verify_archive

CACHE = ROOT.parent / "research" / "batted"
BAT, ARM, LEFT, LHP, CONTACT, HR, HIT, G, F, LOC, PULL, B, C, S, FOUL, X, GO, FO, LO = (
    range(19)
)


def extract(year):
    path = ROOT / f"{year}.zip"
    verify_archive(path, year)
    records = []
    ids = {}
    with ZipFile(path) as archive:
        rows = play_rows(archive, year)
        header = next(rows)
        (
            kind,
            pa,
            iw,
            seq,
            bat,
            arm,
            side,
            throws,
            k,
            bb,
            hbp,
            bunt,
            xi,
            hr,
            single,
            double,
            triple,
            hit,
            out,
            loc,
        ) = map(
            header.index,
            "gametype pa iw pitches batter pitcher bathand pithand k walk hbp bunt xi hr single double triple hittype othout loc".split(),
        )
        for r in rows:
            if (
                r[kind] != "regular"
                or r[pa] != "1"
                or r[iw] == "1"
                or r[side] not in ("L", "R", "B")
                or r[throws] not in ("L", "R")
            ):
                continue
            pitches = decode(r[seq])
            if not pitches:
                continue
            last = pitches[-1][1]
            expected = (
                "CS"
                if r[k] == "1"
                else "B"
                if r[bb] == "1"
                else "H"
                if r[hbp] == "1"
                else "X"
            )
            if last not in expected:
                continue
            for code in (r[bat], r[arm]):
                if code not in ids:
                    ids[code] = player_id(code)
            contact = last == "X" and r[bunt] != "1" and r[xi] != "1"
            ground = r[hit] == "G"
            fly = r[hit] in ("F", "P")
            left = r[side] == "L" or (r[side] == "B" and r[throws] == "R")
            location = r[loc][:1]
            located = contact and bool(location) and location in "345679"
            pulled = located and location in ("349" if left else "567")
            counts = [0] * 5
            for _, pitch in pitches:
                if pitch != "H":
                    counts["BCSFX".index(pitch)] += 1
            other = r[out] == "1"
            records.append(
                (
                    ids[r[bat]],
                    ids[r[arm]],
                    left,
                    r[throws] == "L",
                    contact,
                    contact and r[hr] == "1",
                    contact and any(r[i] == "1" for i in (single, double, triple)),
                    contact and ground,
                    contact and fly,
                    located,
                    pulled,
                    *counts,
                    other and ground,
                    other and fly,
                    other and r[hit] == "L",
                )
            )
    np.save(CACHE / f"{year}.npy", np.asarray(records, dtype=np.int64))
    print(year, len(records), flush=True)


def rebuild():
    CACHE.mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor(5) as pool:
        list(pool.map(extract, range(2000, LAST_YEAR + 1)))


STYLES = ["whiff", "called", "ground", "fly", "control", "contact"]


def totals(rows, role):
    ids, index = np.unique(rows[:, role], return_inverse=True)
    stats = np.column_stack(
        [np.bincount(index, weights=rows[:, col]) for col in range(2, 19)]
    )
    return ids, np.column_stack([np.bincount(index), np.zeros(len(ids)), stats])


def relative(num, den, prior):
    league = num.sum() / den.sum()
    return (num + prior * league) / (den + prior) - league


def features(year, mode):
    history = np.concatenate(
        [np.load(CACHE / f"{y}.npy") for y in range(year - 4, year)]
    )
    rows = np.load(CACHE / f"{year}.npy")
    rows = rows[rows[:, CONTACT] == 1]
    bid, b = totals(history, BAT)
    pid, p = totals(history, ARM)
    mask = np.isin(rows[:, BAT], bid[b[:, 0] >= 100]) & np.isin(
        rows[:, ARM], pid[p[:, 0] >= 100]
    )
    if mode == "one-side":
        # Exclude hitters seen on both sides in the four previous seasons.
        mask &= np.isin(rows[:, BAT], bid[(b[:, LEFT] == 0) | (b[:, LEFT] == b[:, 0])])
    rows = rows[mask]
    bi = np.searchsorted(bid, rows[:, BAT])
    pi = np.searchsorted(pid, rows[:, ARM])
    profiles = {
        ("arm", i): Counter(
            dict(
                zip(
                    ["pa", "B", "C", "S", "F", "X", "ground", "fly", "line"],
                    line[[0, B, C, S, FOUL, X, GO, FO, LO]],
                )
            )
        )
        for i, line in enumerate(p)
    }
    kinds = pitcher_styles(player_profiles(profiles))
    labels = np.array([kinds.get(i, "") for i in range(len(p))])[pi]

    # Classify above-average tendencies using prior seasons alone.
    def tendency(index, num, den, prior):
        value = relative(num, den, prior)[index]
        return value if mode != "binary" else (value > 0).astype(float)

    def shape(t, index, col):
        if mode == "outs":
            # Same smoothing and denominator as the existing card profiles.
            return tendency(
                index, t[:, FO if col == F else GO], t[:, GO] + t[:, FO] + t[:, LO], 400
            )
        return tendency(index, t[:, col], t[:, CONTACT], 200)

    fly, ground = shape(b, bi, F), shape(b, bi, G)
    air, sinker = shape(p, pi, F), shape(p, pi, G)
    power = tendency(bi, b[:, HR], b[:, CONTACT], 200)
    contact = tendency(pi, p[:, X], p[:, X] + p[:, S] + p[:, FOUL], 200)
    if mode == "swings":
        contact = tendency(
            pi, p[:, X] + p[:, FOUL], p[:, X] + p[:, FOUL] + p[:, S], 200
        )
    pull = tendency(bi, b[:, PULL], b[:, LOC], 200)
    # Main effects for each interaction and handedness are in both models.
    base = [
        np.ones(len(rows)),
        rows[:, LEFT],
        rows[:, LHP],
        rows[:, LEFT] == rows[:, LHP],
        fly,
        air,
        ground,
        sinker,
        power,
        contact,
        pull,
    ]
    indicators = [(labels == s).astype(float) for s in STYLES[:-1]]
    base.extend(indicators)
    cross = {
        "fly": [fly * air],
        "ground": [ground * sinker],
        "power": [power * contact],
        "pull": [pull * i for i in indicators],
    }

    if mode != "binary":
        # A single contrast avoids stacking two correlated adjustments.
        cross["balance"] = [(fly - ground) * (air - sinker) / 4]
        cross["both"] = [fly * air, ground * sinker]

    def logits(index, num, den, prior):
        avg = num.sum() / den.sum()
        rate = (num + prior * avg) / (den + prior)
        return np.log(rate / (1 - rate))[index] - np.log(avg / (1 - avg))

    for t, index, hprior, bprior in [(b, bi, 200, 450), (p, pi, 350, 900)]:
        base.append(logits(index, t[:, HR], t[:, CONTACT], hprior))
        base.append(logits(index, t[:, HIT], t[:, CONTACT] - t[:, HR], bprior))
    return (
        np.column_stack(base),
        {k: np.column_stack(v) for k, v in cross.items()},
        rows[:, [HR, HIT]],
    )


def fit(x, y):
    coef = np.zeros(x.shape[1])
    coef[0] = np.log(y.mean() / (1 - y.mean()))
    for _ in range(8):
        p = 1 / (1 + np.exp(-(x @ coef)))
        hessian = (x.T * (p * (1 - p))) @ x
        delta = np.linalg.solve(hessian, x.T @ (y - p))
        coef += delta
        if abs(delta).max() < 1e-7:
            break
    return coef


def audit(mode):
    training = [features(y, mode) for y in range(2004, 2015)]
    x = np.vstack([row[0] for row in training])
    candidates = {
        key: np.vstack([row[1][key] for row in training]) for key in training[0][1]
    }
    outcomes = np.vstack([row[2] for row in training])
    del training
    models = {}
    for event in [0, 1]:
        use = outcomes[:, 0] == 0 if event else slice(None)
        y = outcomes[use, event]
        models[event] = {"base": fit(x[use], y)}
        for name, extra in candidates.items():
            models[event][name] = fit(np.column_stack((x[use], extra[use])), y)
            print("Fit", event, name, models[event][name][x.shape[1] :], flush=True)
        if mode == "outs":
            # Apply the game coefficients without refitting the baseline.
            models[event]["game"] = np.append(
                models[event]["base"], -4.02 if event else -8.58
            )
    summary = {}
    for year in range(2015, LAST_YEAR + 1):
        base, extras, results = features(year, mode)
        if mode == "outs":
            extras["game"] = extras["balance"]
        for event in [0, 1]:
            use = results[:, 0] == 0 if event else slice(None)
            y = results[use, event]

            def scores(z):
                return y * z - np.logaddexp(0, z), (y - 1 / (1 + np.exp(-z))) ** 2

            ref, err = scores(base[use] @ models[event]["base"])
            for name, extra in extras.items():
                z = np.column_stack((base[use], extra[use])) @ models[event][name]
                ll, se = scores(z)
                gain = (ll - ref).sum()
                score = (err - se).sum()
                label = "non-HR hit" if event else "HR"
                result = summary.setdefault((label, name), Counter())
                result.update(
                    opportunities=len(y),
                    improved=int(gain > 0),
                    log_gain=float(gain),
                    brier_gain=float(score),
                )
                print(
                    year,
                    label,
                    name,
                    len(y),
                    round(gain, 4),
                    round(score, 4),
                    flush=True,
                )
    for key, stats in summary.items():
        print("Total", *key, dict(stats))


if __name__ == "__main__":
    parser = ArgumentParser()
    parser.add_argument("--rebuild", action="store_true")
    parser.add_argument(
        "--mode",
        choices=("binary", "continuous", "one-side", "outs", "swings"),
        default="continuous",
    )
    args = parser.parse_args()
    if args.rebuild or any(
        not (CACHE / f"{year}.npy").exists() for year in range(2000, LAST_YEAR + 1)
    ):
        rebuild()
    audit(args.mode)
