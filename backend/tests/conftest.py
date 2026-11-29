import pytest

from forgemind.application.config import Settings
from forgemind.domain.models import IndustrialIncident, InvestigationState
from forgemind.engines.openai.engine import SDKEngine
from forgemind.infrastructure.store import Store
from forgemind.tools.catalog import Catalog


@pytest.fixture
def service():
    cfg = Settings(_env_file=None, mock_mode=True)
    return SDKEngine(cfg, Store("sqlite:///:memory:"), Catalog())


@pytest.fixture
def make_run(service):
    return lambda **kw: new(service, **kw)


def new(service, mode="parallel_workflow", case_id="SC-001"):
    case = service.catalog.scenarios[case_id]
    s = InvestigationState(
        incident=IndustrialIncident(
            scenario_id=case_id, equipment_id=case["equipment_id"], summary=case["summary"]
        ),
        mode=mode,
        mock=True,
        model="offline",
    )
    service.store.create(s)
    return s
