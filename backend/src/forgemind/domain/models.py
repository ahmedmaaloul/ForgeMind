from __future__ import annotations

from datetime import UTC, datetime
from typing import Literal, Self
from uuid import uuid4

from pydantic import BaseModel, ConfigDict, Field, model_validator

Mode = Literal["single_agent", "parallel_workflow", "manager_tools"]
Role = Literal["sensor", "knowledge", "maintenance"]
Status = Literal["queued", "running", "waiting_for_approval", "resuming", "completed", "failed"]
Severity = Literal["nominal", "elevated", "critical"]
Cause = Literal[
    "normal",
    "pump_leakage",
    "bearing_degradation",
    "lubrication_failure",
    "cooling_degradation",
    "misalignment",
    "sensor_malfunction",
    "insufficient_evidence",
]


def now() -> datetime:
    return datetime.now(UTC)


class Contract(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class IndustrialIncident(Contract):
    scenario_id: str = Field(pattern=r"^(SC-\d{3}|(SBX|CSV)-[0-9a-f]{10}|RIG-\d{3}A?)$")
    equipment_id: str = Field(pattern=r"^[A-Z]{3}-\d{3}$")
    summary: str = Field(min_length=1, max_length=1500)


class InvestigationPlan(Contract):
    specialists: list[Role] = Field(min_length=1, max_length=3)
    objective: str


class Evidence(Contract):
    id: str
    source: Role
    tool: str
    summary: str
    values: dict = Field(default_factory=dict)


class Claim(Contract):
    text: str = Field(min_length=1)
    evidence_ids: list[str] = Field(min_length=1)


class SensorFinding(Contract):
    observations: list[Claim]


class KnowledgeFinding(Contract):
    documented_matches: list[Claim]


class MaintenanceFinding(Contract):
    service_observations: list[Claim]


class DiagnosticHypothesis(Claim):
    cause: Cause
    confidence: Literal["low", "moderate", "high"]


class Diagnosis(Contract):
    observed_anomalies: list[Claim]
    ranked_hypotheses: list[DiagnosticHypothesis] = Field(min_length=1)
    contradictory_evidence: list[Claim]
    confidence_assessment: Claim
    recommended_actions: list[Claim]
    missing_information: list[str]


class CriticVerdict(Contract):
    verdict: Literal["accepted", "needs_revision", "insufficient_evidence"]
    supported_claims: list[Claim]
    unsupported_claims: list[Claim]
    contradictions: list[Claim]
    missing_evidence: list[str]
    alternative_hypotheses: list[DiagnosticHypothesis]
    revision_instructions: list[str]
    revisit: list[Role]


class DiagnosticReport(Diagnosis):
    incident_summary: str
    equipment_id: str
    severity: Severity
    supporting_evidence: list[Evidence]
    critic_verdict: CriticVerdict
    approval_status: Literal["not_required", "pending", "approved", "rejected"]


class ApprovalDecision(Contract):
    decision: Literal["approved", "rejected"]
    reason: str = Field(default="", max_length=500)

    @model_validator(mode="after")
    def rejection_reason(self) -> Self:
        if self.decision == "rejected" and not self.reason.strip():
            raise ValueError("Provide a rejection reason")
        return self


class ExecutionMetrics(Contract):
    latency_ms: float = 0
    agent_latency_ms: dict[str, float] = Field(default_factory=dict)
    model_calls: int = 0
    tool_calls: int = 0
    retries: int = 0
    refinements: int = 0
    input_tokens: int | None = None
    output_tokens: int | None = None
    estimated_cost_usd: float | None = None


class Window(Contract):
    source: Literal["simulator", "import", "rig"]
    samples: list[dict[str, float | None]]
    analysis: dict


class InvestigationState(Contract):
    window: Window | None = None
    id: str = Field(default_factory=lambda: uuid4().hex)
    incident: IndustrialIncident
    mode: Mode
    mock: bool
    model: str
    status: Status = "queued"
    started_at: datetime = Field(default_factory=now)
    plan: InvestigationPlan | None = None
    findings: dict[str, list[Claim]] = Field(default_factory=dict)
    evidence: dict[str, Evidence] = Field(default_factory=dict)
    metrics: ExecutionMetrics = Field(default_factory=ExecutionMetrics)
    report: DiagnosticReport | None = None
    decision: ApprovalDecision | None = None
    ticket_id: str | None = None
    error: str | None = None


class AgentExecutionEvent(Contract):
    sequence: int
    investigation_id: str
    timestamp: datetime = Field(default_factory=now)
    kind: str
    actor: str
    detail: str


def validate_references(value: BaseModel, ledger: dict[str, Evidence]) -> None:
    def visit(node):
        if isinstance(node, dict):
            for key, child in node.items():
                if key == "evidence_ids" and set(child) - ledger.keys():
                    raise ValueError("Unknown evidence reference")
                visit(child)
        elif isinstance(node, list):
            for child in node:
                visit(child)

    visit(value.model_dump())
