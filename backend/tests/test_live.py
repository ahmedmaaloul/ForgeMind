import os

import pytest

from forgemind.application.config import Settings
from forgemind.application.runtime import runtime
from forgemind.domain.models import IndustrialIncident, InvestigationState


@pytest.mark.live
@pytest.mark.skipif(
    os.getenv("FORGEMIND_ALLOW_PAID_TEST") != "yes", reason="Explicit paid-test opt-in required"
)
async def test_live_responses(tmp_path):
    cfg = Settings(mock_mode=False, database_url="sqlite:///" + str(tmp_path / "live.db"))
    async with runtime(cfg) as app:
        c = app.catalog.scenarios["SC-001"]
        s = InvestigationState(
            incident=IndustrialIncident(
                scenario_id=c["id"], equipment_id=c["equipment_id"], summary=c["summary"]
            ),
            mode="parallel_workflow",
            model=cfg.openai_model,
            mock=False,
        )
        app.store.create(s)
        await app.engine.investigate(s)
        assert s.report and s.metrics.input_tokens and s.ticket_id is None
