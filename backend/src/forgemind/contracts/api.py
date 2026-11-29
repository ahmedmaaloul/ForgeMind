from pydantic import Field

from forgemind.domain.models import Contract, Mode


class CreateInvestigation(Contract):
    scenario_id: str = Field(pattern=r"^SC-\d{3}$")
    equipment_id: str | None = Field(None, pattern=r"^[A-Z]{3}-\d{3}$")
    summary: str | None = Field(None, min_length=1, max_length=1500)
    mode: Mode = "parallel_workflow"
