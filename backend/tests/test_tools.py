import pytest
from forgemind.tools.catalog import Catalog, TOOLS
from forgemind.domain.models import Claim, validate_references, ApprovalDecision

def test_tools_and_scope():
    catalog=Catalog()
    for case in catalog.scenarios.values():
        scope=catalog.scope(case["id"],case["equipment_id"])
        for role,names in TOOLS.items():
            for name in names:
                evidence=scope.read(role,name)
                assert evidence.values and evidence.id.startswith(case["id"])
    with pytest.raises(ValueError):
        catalog.scope("SC-001","BAD-999")
    with pytest.raises(ValueError):
        scope.read("sensor","get_maintenance_history")
    with pytest.raises(ValueError):
        validate_references(Claim(text="Claim",evidence_ids=["unknown"]),{})
    with pytest.raises(ValueError):
        ApprovalDecision(decision="rejected")
    assert catalog.scope("SC-001","MTR-101").stats["vibration"]["excursions"]>0
