import argparse
import csv
import json

import pytest

from forgemind.application.config import ROOT
from forgemind.evaluation.cli import benchmark
from forgemind.evaluation.metrics import aggregate, percentile, score, supports


async def test_cause_scoring(service, make_run):
    labels = json.loads((ROOT / "benchmarks/ground-truth.json").read_text())
    rows = []
    for key in list(labels)[:10]:
        s = make_run(case_id=key)
        await service.investigate(s)
        rows.append(score(s, labels[key]))
    summary = aggregate(rows)[0]
    assert summary["n"] == 10 and summary["accuracy"] == 1 and summary["abstention_accuracy"] == 1
    assert summary["evidence_validity"] == 1 and summary["mean_cost_usd"] is None
    assert summary["unsupported_claim_rate"] == 0
    assert not supports(s.report.ranked_hypotheses[0], {})
    assert percentile([10, 20, 30, 40], 0.5) == 25
    assert percentile([10, 20, 30, 40], 0.95) == pytest.approx(38.5)


async def test_benchmark_export(tmp_path):
    args = argparse.Namespace(
        mode="all",
        scenarios=1,
        repetitions=1,
        max_budget=1,
        output=tmp_path,
        live=False,
        model=None,
    )
    await benchmark(args)
    data = json.loads((tmp_path / "results.json").read_text())
    assert len(data["summary"]) == 3 and all(r["mock"] for r in data["runs"])
    with (tmp_path / "results.csv").open() as f:
        assert len(list(csv.DictReader(f))) == 3
    args.scenarios = 0
    with pytest.raises(ValueError):
        await benchmark(args)
