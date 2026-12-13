"""Rebuild blind rig cases and aggregate evaluation from the original UCI zip."""

import hashlib
import json
import sys
from pathlib import Path
from statistics import linear_regression, mean, quantiles
from zipfile import ZipFile

from forgemind.application.config import ROOT
from forgemind.simulation.hydraulics import adapt, analyze, predict

SHA256 = "24128aad2ee45eea7e6b63ebbd9992cdf25d0483a2cebefbfc13bc69079af1f2"


def plateau(line, hz, start):
    return round(mean(map(float, line[hz * start : hz * (start + 6)])), 5)


def fingerprint(samples):
    return hashlib.sha256(json.dumps(samples, sort_keys=True).encode()).digest()


def extract(path):
    if hashlib.sha256(path.read_bytes()).hexdigest() != SHA256:
        raise ValueError("Unexpected UCI archive digest")
    groups = {
        "cooler": {3: [], 20: [], 100: []},
        "accumulator": {90: [], 100: [], 115: [], 130: []},
    }
    temperatures = {}
    with ZipFile(path) as archive, archive.open("PS1.txt") as ps, archive.open("FS1.txt") as fs:
        ts = archive.read("TS1.txt").splitlines()
        profiles = archive.read("profile.txt").splitlines()
        for profile, p, f, temp in zip(profiles, ps, fs, ts, strict=True):
            cooler, _, leak, accumulator, unstable = map(int, profile.split())
            if unstable:
                continue
            pressure, flow, thermal = p.split(), f.split(), temp.split()
            if len(pressure) != 6000 or len(flow) != 600 or len(thermal) != 60:
                raise ValueError("Unexpected sampling rate")
            samples = [
                dict(second=t, pressure=plateau(pressure, 100, t), flow=plateau(flow, 10, t))
                for t in range(12, 60, 10)
            ]
            key = fingerprint(samples)
            if key in temperatures:
                raise ValueError("Duplicate sensor window")
            temperatures[key] = round(mean(plateau(thermal, 1, t) for t in range(12, 60, 10)), 4)
            groups["cooler"][cooler].append((samples, leak))
            groups["accumulator"][accumulator].append((samples, leak))
    return groups, temperatures


def in_range(samples):
    # The open flow plateaus sit below the rig's blocked phase near 190 bar.
    return all(row["pressure"] <= 175 for row in samples)


def fit(reference):
    rows = [r for cycle in reference for r in cycle]
    slope, intercept = linear_regression([r["pressure"] for r in rows], [r["flow"] for r in rows])
    model = dict(
        intercept=round(intercept, 8),
        loss_per_bar=round(-slope, 8),
        reference_cycles=len(reference),
    )
    errors = [mean(r["flow"] - predict(model, r["pressure"]) for r in cycle) for cycle in reference]
    flows = [mean(r["flow"] for r in cycle) for cycle in reference]
    model["lower_limit"] = round(quantiles(errors, n=100, method="inclusive")[0], 5)
    model["flow_limit"] = round(quantiles(flows, n=100, method="inclusive")[0], 5)
    return model


def evaluate(model, evaluation):
    totals = {name: dict(tp=0, fp=0, tn=0, fn=0) for name in ("residual", "flow")}
    cases = []
    for samples, leak in evaluation:
        report = analyze(model, samples)
        for name, alarm in (
            ("residual", report["low_flow"]),
            ("flow", report["mean_flow"] < model["flow_limit"]),
        ):
            totals[name][("t" if bool(leak) == alarm else "f") + ("p" if alarm else "n")] += 1
        cases.append(samples)
    # Blind ordering breaks the source's contiguous runs of equal fault labels.
    cases.sort(key=fingerprint)
    return dict(model=model, scores=totals, cases=cases)


def build(groups, dimension):
    folds = []
    for setting in sorted(groups, reverse=True):
        reference = [
            rows
            for other, cycles in groups.items()
            if other != setting
            for rows, leak in cycles
            if not leak and in_range(rows)
        ]
        evaluation = [(rows, leak) for rows, leak in groups[setting] if in_range(rows)]
        result = evaluate(fit(reference), evaluation)
        if dimension != "cooler" or setting != 100:
            del result["cases"]
        folds.append(
            dict(
                dimension=dimension,
                setting=setting,
                skipped=len(groups[setting]) - len(evaluation),
                **result,
            )
        )
    return folds


def prepare(path):
    groups, temperatures = extract(path)
    data = [fold for dimension, cycles in groups.items() for fold in build(cycles, dimension)]
    conditions = {}
    for index, fold in enumerate(data):
        if fold["dimension"] != "accumulator":
            continue
        model = fold["model"]
        pool = []
        for setting, cycles in groups["accumulator"].items():
            if setting == fold["setting"]:
                continue
            for rows, leak in cycles:
                if not leak and in_range(rows):
                    pool.append(
                        [temperatures[fingerprint(rows)], analyze(model, rows)["mean_residual"]]
                    )
        fold["reference"] = pool
        scores = dict(tp=0, fp=0, tn=0, fn=0, unavailable=0)
        for rows, leak in groups["accumulator"][fold["setting"]]:
            if not in_range(rows):
                continue
            temp = temperatures[fingerprint(rows)]
            conditions[fingerprint(rows)] = [index, temp]
            try:
                local = adapt(model, temp, pool)
            except ValueError:
                scores["unavailable"] += 1
                continue
            alarm = analyze(local, rows)["low_flow"]
            scores[("t" if bool(leak) == alarm else "f") + ("p" if alarm else "n")] += 1
        fold["scores"]["adaptive"] = scores
    data[0]["conditions"] = [conditions[fingerprint(rows)] for rows in data[0]["cases"]]
    return data


if __name__ == "__main__":
    data = prepare(Path(sys.argv[1]))
    for fold in data:
        print(fold["dimension"], fold["setting"], fold["scores"], fold["skipped"])
    (ROOT / "datasets/hydraulics.json").write_text(json.dumps(data, separators=(",", ":")) + "\n")
