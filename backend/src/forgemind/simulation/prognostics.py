"""Causal trajectory matching for the simulated FD001 fleet."""

import json
from functools import cache
from math import ceil
from statistics import median

from forgemind.application.config import ROOT

MIN_HISTORY = 30
BASELINE = 15
NEIGHBORS = 15
MODES = ("adaptive", "fleet")


@cache
def fleet():
    return json.loads((ROOT / "datasets/prognostics.json").read_text())


def offset(series, mode):
    # Freeze the initial correction so subsequent wear cannot move the baseline.
    return 0.6 * sum(series[:BASELINE]) / BASELINE if mode == "adaptive" else 0.0


def calibrated(series, mode):
    adjustment = offset(series, mode)
    result = []
    for end in range(BASELINE, len(series) + 1):
        result.append(round(sum(series[end - 10 : end]) / 10 - adjustment, 3))
    return result


def closest(history, reference):
    """One match per reference engine, comparing level, shape and operating age."""
    age = len(history)
    recent, middle, past = history[-1], history[-6], history[-11]
    matches = []
    for curve in reference:
        best = float("inf")
        for i in range(MIN_HISTORY - BASELINE, len(curve) - 1):
            distance = (
                (curve[i] - recent) ** 2
                + 0.5 * (curve[i - 5] - middle) ** 2
                + 0.25 * (curve[i - 10] - past) ** 2
                + ((i + 1 - age) * 0.075) ** 2
            )
            if distance < best:
                best = distance
                position = i
        matches.append((best, len(curve) - 1 - position, position, curve))
    return sorted(matches, key=lambda item: item[0])[:NEIGHBORS]


def estimate(series, reference, mode):
    if mode not in MODES or len(series) < MIN_HISTORY:
        raise ValueError("A valid calibration and at least 30 observed cycles are required")
    history = calibrated(series, mode)
    matches = closest(history, reference)
    life = median([life for _, life, _, _ in matches])
    # Align each neighbor's remaining path by fraction of its life. Anchor
    # changes to the query's last index so the forecast joins the observation.
    projection = []
    for step in range(1, life + 1):
        changes = [
            curve[pos + round(step * remaining / life)] - curve[pos]
            for _, remaining, pos, curve in matches
        ]
        projection.append(round(history[-1] + median(changes), 3))
    return dict(
        observed=history,
        forecast=projection,
        remaining=life,
        correction=round(offset(series, mode), 3),
    )


def margin(model, life):
    return ceil(model["relative_error"] * max(MIN_HISTORY, life))


def prognosis(engine, cycle=None, mode="adaptive"):
    data = fleet()
    if not 1 <= engine <= len(data["engines"]):
        raise KeyError("Unknown engine")
    series = data["engines"][engine - 1]
    end = len(series) if cycle is None else cycle
    if not MIN_HISTORY <= end <= len(series):
        raise ValueError("Observation cycle outside this engine history")
    model = data["models"][mode]
    result = estimate(series[:end], model["reference"], mode)
    life = result["remaining"]
    radius = margin(model, life)
    return dict(
        **result,
        engine=engine,
        count=len(data["engines"]),
        cycle=end,
        available=len(series),
        first=BASELINE,
        minimum=MIN_HISTORY,
        mode=mode,
        neighbors=NEIGHBORS,
        lower=max(0, life - radius),
        upper=life + radius,
        validation=data["validation"],
    )
