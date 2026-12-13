from typing import Literal, Self

from pydantic import Field, model_validator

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
    """An operator's own telemetry as CSV text. Only an investigation persists the parsed measurements."""

    equipment_id: str = Field(pattern=r"^[A-Z]{3}-\d{3}$")
    csv: str = Field(min_length=1, max_length=MAX_BYTES)


class RigRequest(Contract):
    adaptive: bool = False
    cycle: int = Field(ge=1)


class WindowInvestigation(Contract):
    window: TelemetryImport | SandboxRequest | RigRequest
    mode: Mode = "parallel_workflow"
    allow_live: bool = Field(False, strict=True)


class TwinPlan(SandboxRequest):
    kind: Literal["twin"]
    fault: Literal[
        "none", "bearing_degradation", "lubrication_failure", "cooling_degradation", "misalignment"
    ]
    daily_wear: float = Field(ge=0, le=100)
    energy_rate: float = Field(ge=0, le=100)


class EnginePlan(Contract):
    kind: Literal["engine"]
    engine: int = Field(ge=1)
    cycle: int | None = Field(None, ge=30)
    mode: Literal["adaptive", "fleet"]
    cycles_per_day: float = Field(ge=0.1, le=100)


class PlanningRequest(Contract):
    source: TwinPlan | EnginePlan = Field(discriminator="kind")
    days: int = Field(ge=1, le=30)
    reduction: float = Field(ge=0, le=50)
    service_hour: int = Field(ge=0)
    planned_hours: float = Field(ge=0, le=720)
    repair_hours: float = Field(ge=0, le=720)
    planned_cost: float = Field(ge=0, le=1e8)
    repair_cost: float = Field(ge=0, le=1e8)
    margin_per_hour: float = Field(ge=0, le=1e7)

    @model_validator(mode="after")
    def check_time(self) -> Self:
        if self.service_hour >= self.days * 24:
            raise ValueError("Service must start inside the horizon")
        return self
