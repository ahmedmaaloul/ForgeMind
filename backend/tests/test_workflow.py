import pytest
from forgemind.application.config import Settings
from forgemind.domain.models import ApprovalDecision, IndustrialIncident, InvestigationState
from forgemind.engines.openai.engine import SDKEngine
from forgemind.infrastructure.store import Store
from forgemind.tools.catalog import Catalog

@pytest.fixture
def service():
    cfg=Settings(_env_file=None,mock_mode=True)
    return SDKEngine(cfg,Store("sqlite:///:memory:"),Catalog())

def new(service,mode="parallel_workflow",case_id="SC-001"):
    case=service.catalog.scenarios[case_id]
    s=InvestigationState(incident=IndustrialIncident(scenario_id=case_id,equipment_id=case["equipment_id"],summary=case["summary"]),mode=mode,mock=True,model="offline")
    service.store.create(s)
    return s

@pytest.mark.parametrize("mode",["parallel_workflow","manager_tools","single_agent"])
@pytest.mark.parametrize("decision",["approved","rejected"])
async def test_approval(service,mode,decision):
    s=new(service,mode)
    await service.investigate(s)
    assert s.status=="waiting_for_approval", (s.error,service.store.events(s.id)[-5:])
    assert s.ticket_id is None and service.store.checkpoint(s.id)
    s=service.store.get(s.id)
    await service.resume(s,ApprovalDecision(decision=decision,reason="Test review"))
    assert s.status=="completed" and bool(s.ticket_id)==(decision=="approved")

async def test_abstention(service):
    s=new(service,case_id="SC-010")
    await service.investigate(s)
    assert s.status=="completed"
    assert s.report.critic_verdict.verdict=="insufficient_evidence"
