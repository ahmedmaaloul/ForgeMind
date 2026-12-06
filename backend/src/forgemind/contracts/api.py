from pydantic import Field

from forgemind.domain.models import Contract, Mode
from forgemind.ingest import MAX_BYTES
from forgemind.simulation import Fault
from forgemind.simulation.physics import WINDOW_MINUTES


class CreateInvestigation(Contract):
    scenario_id: str = Field(pattern=r"^SC-\d{3}$")
    equipment_id: str | None = Field(None, pattern=r"^[A-Z]{3}-\d{3}$")
    summary: str | None = Field(None, min_length=1, max_length=1500)
    mode: Mode = "parallel_workflow"


class SandboxRequest(Contract):
    """An operator-chosen fault to simulate. Sandbox windows never enter the scenario corpus."""

    equipment_id: str = Field(pattern=r"^[A-Z]{3}-\d{3}$")
    fault: Fault = "none"
    severity: float = Field(0.7, ge=0, le=1)
    onset_minute: int = Field(180, ge=0, lt=WINDOW_MINUTES)
    seed: int = Field(1, ge=0, le=2_147_483_647)


class TelemetryImport(Contract):
    """An operator's own telemetry as CSV text. It is validated, replayed and never stored."""

    equipment_id: str = Field(pattern=r"^[A-Z]{3}-\d{3}$")
    csv: str = Field(min_length=1, max_length=MAX_BYTES)
