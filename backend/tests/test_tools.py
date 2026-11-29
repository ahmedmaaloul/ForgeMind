import pytest

from forgemind.domain.models import ApprovalDecision, Claim, validate_references
from forgemind.tools.catalog import TOOLS, Catalog


def test_tools_and_scope():
    catalog = Catalog()
    for case in catalog.scenarios.values():
        scope = catalog.scope(case["id"], case["equipment_id"])
        for role, names in TOOLS.items():
            for name in names:
                evidence = scope.read(role, name)
                assert evidence.values and evidence.id.startswith(case["id"])
    with pytest.raises(ValueError):
        catalog.scope("SC-001", "BAD-999")
    with pytest.raises(ValueError):
        scope.read("sensor", "get_maintenance_history")
    with pytest.raises(ValueError):
        validate_references(Claim(text="Claim", evidence_ids=["unknown"]), {})
    with pytest.raises(ValueError):
        ApprovalDecision(decision="rejected")
    assert catalog.scope("SC-001", "MTR-101").stats["vibration"]["excursions"] > 0


def test_measurement_math_and_missingness():
    scope = Catalog().scope("SC-001", "MTR-101")
    samples = scope.case["samples"]
    for i, row in enumerate(samples):
        row["vibration"] = 1 if i % 2 == 0 else 3
    samples[-1]["vibration"] = 8
    result = scope.stats["vibration"]
    assert result["count"] == 48 and result["peak"] == 8 and result["excursions"] == 1
    assert result["baseline_sd"] == 1 and result["peak_z"] == 6
    assert result["mean"] == round((24 + 23 * 3 + 8) / 48, 3)
    case = Catalog().scenarios["SC-010"]
    gap = Catalog().scope(case["id"], case["equipment_id"])
    assert gap.stats["speed"]["mean"] is None
    assert set(gap.read("sensor", "detect_anomalies").values["missing"]) == set(
        gap.catalog.channels
    )
