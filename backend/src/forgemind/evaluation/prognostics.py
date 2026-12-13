"""Derive a compact reference bank and measure endpoint errors on NASA FD001."""

import hashlib
import json
import random
import sys
from math import ceil, sqrt
from pathlib import Path
from statistics import mean, median
from zipfile import ZipFile

from forgemind.application.config import ROOT
from forgemind.simulation.prognostics import (
    BASELINE,
    MIN_HISTORY,
    MODES,
    calibrated,
    estimate,
    margin,
)

SHA256 = "74bef434a34db25c7bf72e668ea4cd52afe5f2cf8e44367c55a82bfd91a5a34f"
SENSORS = (2, 3, 4, 7, 11, 12, 15, 17, 20, 21)
HORIZON = 10


def read(archive, split):
    engines = {}
    for line in archive.read(f"{split}_FD001.txt").splitlines():
        fields = line.split()
        if not fields:
            continue
        rows = engines.setdefault(int(fields[0]), [])
        if len(fields) != 26 or int(fields[1]) != len(rows) + 1:
            raise ValueError("Unexpected FD001 format")
        rows.append([float(fields[4 + i]) for i in SENSORS])
    return [engines[i] for i in range(1, 101)]


def index_model(training):
    def centers(rows):
        return [mean(col) for col in zip(*rows, strict=True)]

    early = centers([row for unit in training for row in unit[:BASELINE]])
    late = centers([row for unit in training for row in unit[-10:]])
    return list(zip(early, late, strict=True))


def transform(model, unit):
    return [
        round(
            100 * sum((x - a) / (b - a) for x, (a, b) in zip(row, model, strict=True)) / len(model),
            4,
        )
        for row in unit
    ]


def train(reference, calibration, mode):
    curves = [calibrated(unit, mode) for unit in reference]
    rng = random.Random(73021)
    errors = []
    for unit in calibration:
        end = rng.randrange(MIN_HISTORY, len(unit))
        result = estimate(unit[:end], curves, mode)
        errors.append(
            abs(result["remaining"] - (len(unit) - end)) / max(MIN_HISTORY, result["remaining"])
        )
    relative = sorted(errors)[ceil(0.8 * (len(errors) + 1)) - 1]
    return dict(reference=curves, relative_error=relative)


def evaluate(models, units, targets, typical_life):
    baseline = [max(0, typical_life - len(unit)) for unit in units]
    results = {
        "age_mae": round(mean(abs(p - t) for p, t in zip(baseline, targets, strict=True)), 2),
        "count": len(units),
    }
    for mode, model in models.items():
        errors, forecast, persistence = [], [], []
        covered = 0
        for unit, target in zip(units, targets, strict=True):
            result = estimate(unit, model["reference"], mode)
            errors.append(result["remaining"] - target)
            covered += int(abs(errors[-1]) <= margin(model, result["remaining"]))
            if len(unit) >= MIN_HISTORY + HORIZON:
                earlier = estimate(unit[:-HORIZON], model["reference"], mode)
                if len(earlier["forecast"]) >= HORIZON:
                    end = result["observed"][-1]
                    forecast.append(abs(earlier["forecast"][HORIZON - 1] - end))
                    persistence.append(abs(earlier["observed"][-1] - end))
        results[mode] = dict(
            mae=round(mean(map(abs, errors)), 2),
            rmse=round(sqrt(mean(e * e for e in errors)), 2),
            covered=covered,
            forecast_mae=round(mean(forecast), 2),
            persistence_mae=round(mean(persistence), 2),
            forecast_count=len(forecast),
            horizon=HORIZON,
        )
    return results


def build(path):
    if hashlib.sha256(path.read_bytes()).hexdigest() != SHA256:
        raise ValueError("Unexpected NASA archive digest")
    with ZipFile(path) as archive:
        training = read(archive, "train")
        scale = index_model(training[:75])
        curves = [transform(scale, unit) for unit in training]
        models = {mode: train(curves[:75], curves[75:], mode) for mode in MODES}
        units = [transform(scale, unit) for unit in read(archive, "test")]
        targets = list(map(int, archive.read("RUL_FD001.txt").split()))
        validation = evaluate(models, units, targets, median(map(len, curves[:75])))
    return dict(models=models, engines=units, validation=validation)


if __name__ == "__main__":
    data = build(Path(sys.argv[1]))
    print(data["validation"])
    (ROOT / "datasets/prognostics.json").write_text(json.dumps(data, separators=(",", ":")) + "\n")
