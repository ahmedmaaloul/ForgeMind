"""Steady flow model for the ZeMA rig. Never reads the evaluation labels."""

import json
from functools import cache
from statistics import mean, median, quantiles

from forgemind.application.config import ROOT


@cache
def rig():
    return json.loads((ROOT / "datasets/hydraulics.json").read_text())


def adapt(model, temperature, reference):
    """Adjust the flow offset using other verified cycles at similar temperatures."""
    pool = sorted(
        (abs(t - temperature), error) for t, error in reference if abs(t - temperature) <= 2
    )
    if len(pool) < 20:
        raise ValueError("Too few reference cycles within 2 °C")
    errors = [error for _, error in pool[:60]]
    shift = median(errors)
    cutoff = quantiles(errors, n=100, method="inclusive")[0]
    # A small local pool may widen the alarm tolerance, never tighten it.
    return dict(
        model,
        intercept=round(model["intercept"] + shift, 8),
        lower_limit=min(model["lower_limit"], round(cutoff - shift, 5)),
        adjustment=round(shift, 6),
        temperature=temperature,
        local_count=len(errors),
    )


def trial(cycle, adaptive=False):
    fold = rig()[0]
    if not 1 <= cycle <= len(fold["cases"]):
        raise ValueError("Unknown hydraulic cycle")
    model = fold["model"]
    if adaptive:
        key, temperature = fold["conditions"][cycle - 1]
        bank = rig()[key]
        model = adapt(bank["model"], temperature, bank["reference"])
    return analyze(model, fold["cases"][cycle - 1])


def predict(model, pressure):
    return model["intercept"] - model["loss_per_bar"] * pressure


def analyze(model, samples):
    points = []
    for row in samples:
        expected = predict(model, row["pressure"])
        points.append(
            {**row, "expected": round(expected, 5), "residual": round(row["flow"] - expected, 5)}
        )
    residual = round(mean(p["residual"] for p in points), 5)
    return {
        "points": points,
        "mean_flow": round(mean(p["flow"] for p in points), 5),
        "mean_expected": round(mean(p["expected"] for p in points), 5),
        "mean_residual": residual,
        "low_flow": residual < model["lower_limit"],
        "model": model,
    }
