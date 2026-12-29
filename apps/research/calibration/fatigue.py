"""Estimate pitch-count associations from the same regular seasons as the engine.

Run with Python 3.10+ and NumPy/SciPy after pnpm data:retro.
The information used here was obtained free of charge from and is copyrighted
by Retrosheet. Interested parties may contact Retrosheet at "www.retrosheet.org".
"""

import csv
import io
import json
import subprocess
import sys
import zipfile
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from scipy import sparse
from scipy.sparse.linalg import splu

PROJECT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(PROJECT / "scripts/imports"))
from play_rows import play_rows  # noqa: E402
from retrosheet import LAST_YEAR, ROOT, player_id, verify_archive  # noqa: E402

OUTPUT = PROJECT / "data/research/fatigue"
PITCHES = set("BCFHIKLMOPQRSTUXY")
YEARS = range(2000, LAST_YEAR + 1)


def extract(year):
    path = ROOT / f"{year}.zip"
    verify_archive(path, year)
    records = []
    ids = {}
    with zipfile.ZipFile(path) as archive:
        with archive.open(f"{year}pitching.csv") as raw:
            lines = csv.DictReader(io.TextIOWrapper(raw, encoding="utf-8-sig"))
            starters = {(r["gid"], r["id"]) for r in lines if r["p_gs"] == "1"}
        rows = play_rows(archive, year)
        header = next(rows)

        def columns(names):
            return [header.index(name) for name in names.split()]

        game, kind, pa, arm, bat, seq, before, after = columns(
            "gid gametype pa pitcher batter pitches outs_pre outs_post"
        )
        left, right, iw, bunt, xi = columns("bathand pithand iw bunt xi")
        first, second, third = columns("br1_pre br2_pre br3_pre")
        k, walk, hbp, single, double, triple, hr = columns(
            "k walk hbp single double triple hr"
        )
        pitches, faced, seen = Counter(), Counter(), Counter()
        for r in rows:
            if r[kind] != "regular":
                continue
            key = r[game], r[arm]
            prior = pitches[key]
            # Count runner-only prefixes once, as in the roster import.
            if r[pa] == "1" or r[after] == "3":
                pitches[key] += sum(code in PITCHES for code in r[seq])
            if r[pa] != "1":
                continue
            opponent = key, r[bat]
            encounters = seen[opponent]
            previous = faced[key]
            seen[opponent] += 1
            faced[key] += 1
            if r[iw] == "1" or r[bunt] == "1" or r[xi] == "1" or not r[seq]:
                continue
            for code in (r[arm], r[bat]):
                if code not in ids:
                    ids[code] = player_id(code)
            state = (
                int(r[before]) * 8
                + bool(r[first])
                + 2 * bool(r[second])
                + 4 * bool(r[third])
            )
            same = r[left] == r[right]
            hits = sum(r[i] == "1" for i in (single, double, triple, hr))
            reach = hits + (r[walk] == "1") + (r[hbp] == "1")
            records.append(
                (
                    key in starters,
                    ids[r[arm]],
                    ids[r[bat]],
                    prior,
                    encounters,
                    previous,
                    state,
                    same,
                    r[k] == "1",
                    r[walk] == "1",
                    hits,
                    r[hr] == "1",
                    reach,
                )
            )
    np.save(OUTPUT / f"{year}.npy", np.array(records, dtype=np.int64))
    print(year, len(records), flush=True)


METRICS = ["K", "BB", "H", "HR", "reach"]
BINS = {"starter": [25, 50, 75, 100, 115], "reliever": [10, 20, 30, 40]}


def residualize(values, controls):
    """Project out season-specific fixed effects from outcomes and regressors."""
    indicators = []
    for control in controls:
        keys = np.unique(control, return_inverse=True)[1].ravel()
        indicators.append(
            sparse.csr_matrix((np.ones(len(keys)), (np.arange(len(keys)), keys)))
        )
    design = sparse.hstack(indicators, format="csr")
    gram = (design.T @ design).tocsc()
    # Redundant indicator columns make the coefficients non-unique. A tiny
    # diagonal stabilizes the solve. Verify orthogonality of the residuals.
    solver = splu(gram + 1e-9 * sparse.eye(gram.shape[0], format="csc"))
    fitted = design @ solver.solve(design.T @ values.T)
    values -= fitted.T
    if np.abs(design.T @ values.T).max() > 1e-6:
        raise ValueError("Fixed effects did not converge")


def summarize(year):
    data = np.load(OUTPUT / f"{year}.npy")
    results = {}
    for role, cuts in BINS.items():
        rows = data[data[:, 0] == (role == "starter")].T
        _, pitcher, hitter, prior, seen, faced, state, same = rows[:8]
        outcomes = rows[8:]
        bins = np.searchsorted(cuts, prior, side="right")
        design = [bins == i for i in range(1, len(cuts) + 1)]
        # Actual meetings include pinch hitters and substitutions.
        design.extend([seen == 1, seen == 2, seen >= 3])
        raw = np.array(
            [np.bincount(bins, weights=y, minlength=len(cuts) + 1) for y in outcomes]
        ).T
        values = np.ascontiguousarray(np.vstack([*design, *outcomes]), dtype=float)
        controls = [pitcher, hitter, state, same]
        residualize(values, controls)
        # Store the cross-products for each pitcher to cluster uncertainty
        # across multiple games and years by the same pitcher.
        ids, groups = np.unique(pitcher, return_inverse=True)

        def cross():
            return np.array(
                [
                    [np.bincount(groups, weights=x * y) for y in values]
                    for x in values[: len(design)]
                ]
            ).transpose(2, 0, 1)

        base = cross()
        residualize(values, [*controls, faced])
        results[role] = (
            ids,
            np.bincount(bins, minlength=len(cuts) + 1),
            raw,
            base,
            cross(),
        )
    return results


def fit(products, clusters):
    n = products.shape[1]
    sums = products.sum(axis=0)
    inverse = np.linalg.inv(sums[:, :n])
    beta = inverse @ sums[:, n:]
    scores = products[:, :, n:] - products[:, :, :n] @ beta
    influence = inverse @ scores
    unique, index = np.unique(clusters, return_inverse=True)
    by_pitcher = np.zeros((len(unique), *beta.shape))
    np.add.at(by_pitcher, index, influence)
    se = np.sqrt((by_pitcher**2).sum(axis=0))
    return {"pp": (100 * beta).tolist(), "ci95_half_width": (196 * se).tolist()}


def report(annual):
    result = {}
    for role, cuts in BINS.items():
        ids, counts, totals, base, exact = zip(*(item[role] for item in annual))
        volume = np.sum(counts, axis=0)
        rates = np.sum(totals, axis=0) / volume[:, None]
        labels = [f"{a}–{b - 1}" for a, b in zip([0] + cuts, cuts)] + [f"{cuts[-1]}+"]
        result[role] = dict(
            bins=labels,
            n=volume.tolist(),
            raw_pct=(rates * 100).tolist(),
            contrasts=labels[1:] + ["2nd meeting", "3rd meeting", "4th+ meeting"],
            adjusted=fit(np.concatenate(base), np.concatenate(ids)),
            same_bf=fit(np.concatenate(exact), np.concatenate(ids)),
        )
    return result


def engine_effects(results):
    """Export probability shifts, centered on the mix already in player cards."""
    model = {}
    for role, cuts in BINS.items():
        starter = role == "starter"
        estimates = results["all"][role]
        main = np.array(estimates["adjusted"]["pp"]) / 100
        sensitivity = np.array(estimates["same_bf"]["pp"]) / 100

        # Split hits into mutually exclusive categories. Average both pitch-count
        # specifications to temper the uncertain contribution of extra pitches.
        # Ignore reversals in the sparse tail rather than rewarding overuse.
        bands = len(cuts) - 1 if starter else len(cuts)
        contact = (main[:bands] + sensitivity[:bands]) / 2
        hits = np.maximum.accumulate(np.maximum(0, contact[:, METRICS.index("H")]))
        homers = np.maximum.accumulate(np.maximum(0, contact[:, METRICS.index("HR")]))
        homers = np.minimum(hits, homers)
        changes = np.vstack([[0, 0], np.column_stack([hits - homers, homers])])

        # Hold the reliever estimate at meeting three. Very few relief outings
        # include a fourth matchup with the same hitter.
        repeats = 3 if starter else 2
        strikeouts = np.r_[0, main[len(cuts) : len(cuts) + repeats, METRICS.index("K")]]
        pitch_hist = Counter()
        meeting_hist = Counter()
        for year in YEARS:
            rows = np.load(OUTPUT / f"{year}.npy", mmap_mode="r")
            role_rows = rows[rows[:, 0] == starter]
            pitch_hist.update(dict(enumerate(np.bincount(role_rows[:, 3]))))
            meeting_hist.update(
                dict(enumerate(np.bincount(np.minimum(role_rows[:, 4], repeats))))
            )
        counts = np.arange(max(pitch_hist) + 1)
        frequencies = np.array([pitch_hist[n] for n in counts])
        bins = np.searchsorted(cuts, counts, side="right")
        knots = [
            np.average(counts[bins == i], weights=frequencies[bins == i])
            for i in range(bands + 1)
        ]
        for column in changes.T:
            curve = np.interp(counts, knots, column)
            column -= np.average(curve, weights=frequencies)
        strikeouts -= np.average(
            strikeouts, weights=[meeting_hist[i] for i in range(repeats + 1)]
        )
        model[role] = {
            "workload": [
                {
                    "pitches": round(pitches, 4),
                    "nonHR": round(other, 8),
                    "HR": round(hr, 8),
                }
                for pitches, (other, hr) in zip(knots, changes)
            ],
            "strikeoutByMeeting": strikeouts.round(8).tolist(),
        }
    target = PROJECT / "packages/engine/src/pitch-effects.json"
    target.write_text(json.dumps(model, indent=2) + "\n")
    subprocess.run([PROJECT / "node_modules/.bin/oxfmt", "--write", target], check=True)
    print(target)


if __name__ == "__main__":
    OUTPUT.mkdir(exist_ok=True, parents=True)
    with ProcessPoolExecutor(5) as pool:
        if "--reuse" not in sys.argv:
            list(pool.map(extract, YEARS))
        annual = list(pool.map(summarize, YEARS))
    results = {"metrics": METRICS, "all": report(annual)}
    for start in (2000, 2010, 2020):
        results[start] = report(annual[start - 2000 : start - 1990])
    (OUTPUT / "estimates.json").write_text(json.dumps(results, indent=2))
    print(OUTPUT / "estimates.json")
    if "--export" in sys.argv:
        engine_effects(results)
