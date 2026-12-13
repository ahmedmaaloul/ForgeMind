"""A deterministic model double. The SDK still dispatches every tool and approval."""

from uuid import uuid4

from agents import Model, ModelResponse, Usage
from agents.testing import assistant_message, function_call

from forgemind.agents import knowledge, maintenance, sensor
from forgemind.domain.models import (
    Claim,
    CriticVerdict,
    Diagnosis,
    DiagnosticHypothesis,
    InvestigationPlan,
)
from forgemind.engines.openai.window_diagnosis import screen

SPECIALISTS = {"sensor": sensor, "knowledge": knowledge, "maintenance": maintenance}


def review(draft: Diagnosis, evidence) -> CriticVerdict:
    causes = {h.cause for h in draft.ranked_hypotheses}
    gap = "insufficient_evidence" in causes
    readings = next((e.values for e in evidence.values() if e.tool == "detect_anomalies"), {})
    reasons = []
    if "normal" in causes and (readings.get("channels") or readings.get("missing")):
        reasons.append("Reconcile the nominal diagnosis with abnormal or missing channels.")
    if "pressure" in readings.get("channels", []) and not draft.contradictory_evidence and not gap:
        reasons.append("Cross-check the independent reference gauge.")
    return CriticVerdict(
        verdict="needs_revision" if reasons else "insufficient_evidence" if gap else "accepted",
        supported_claims=[] if reasons else list(draft.ranked_hypotheses),
        unsupported_claims=list(draft.ranked_hypotheses) if reasons else [],
        contradictions=draft.contradictory_evidence,
        missing_evidence=draft.missing_information,
        alternative_hypotheses=[
            DiagnosticHypothesis(
                cause="misalignment",
                text="Verify shaft alignment during inspection to distinguish an alternative vibration source.",
                confidence="low",
                evidence_ids=draft.ranked_hypotheses[0].evidence_ids,
            )
        ]
        if causes == {"bearing_degradation"}
        else [],
        revision_instructions=reasons,
        revisit=["sensor", "maintenance"] if reasons else [],
    )


def diagnose(evidence) -> Diagnosis:
    by_tool = {e.tool: e for e in evidence.values()}
    sensor_record = by_tool["detect_anomalies"]
    if "trends" in sensor_record.values or "mean_residual" in sensor_record.values:
        return screen(sensor_record)
    history = by_tool["get_maintenance_history"]
    schedule = by_tool["check_maintenance_schedule"]
    manual = by_tool["get_known_failure_modes"]
    channels = set(sensor_record.values["channels"])
    missing = sensor_record.values["missing"]
    refs = [sensor_record.id, manual.id]
    gaps, contradictions = [], []
    if "pressure" in channels and history.values["reference_gauge"] == "nominal":
        contradictions.append(
            Claim(
                text="The pressure channel exceeds its limit while the reference gauge reads nominal.",
                evidence_ids=[sensor_record.id, history.id],
            )
        )
    if missing or (contradictions and history.values["calibration_check"] != "failed"):
        causes = ["insufficient_evidence"]
        if contradictions:
            refs.append(history.id)
        gaps = [
            "Recover the missing channels."
            if missing
            else "Obtain a calibrated pressure measurement."
        ]
    elif contradictions:
        causes = ["sensor_malfunction"]
        refs.append(history.id)
    elif "power" in channels and "vibration" in channels:
        causes = ["misalignment"]
        if "temperature" in channels:
            causes.append("cooling_degradation")
    elif {"vibration", "temperature"} <= channels and schedule.values["overdue"]:
        causes = ["lubrication_failure", "bearing_degradation"]
        refs.append(schedule.id)
    elif "vibration" in channels:
        causes = ["bearing_degradation"]
    elif "temperature" in channels:
        causes = ["cooling_degradation"]
    else:
        causes = ["normal"]
    hypoth = [
        DiagnosticHypothesis(
            cause=c,
            text=c.replace("_", " ").capitalize(),
            confidence="moderate" if i == 0 and not gaps else "low",
            evidence_ids=refs,
        )
        for i, c in enumerate(causes)
    ]
    return Diagnosis(
        observed_anomalies=[
            Claim(
                text=f"{c.capitalize()} exceeded its operating limit.",
                evidence_ids=[sensor_record.id],
            )
            for c in sorted(channels)
        ],
        ranked_hypotheses=hypoth,
        contradictory_evidence=contradictions,
        confidence_assessment=Claim(
            text="Acquisition or instrument agreement is incomplete."
            if gaps
            else "The measured pattern agrees with the cited operating record. Physical confirmation is unavailable.",
            evidence_ids=refs,
        ),
        recommended_actions=[]
        if gaps or causes == ["normal"]
        else [
            Claim(
                text="Schedule a simulated inspection for " + causes[0].replace("_", " ") + ".",
                evidence_ids=refs,
            )
        ],
        missing_information=gaps,
    )


class OfflineModel(Model):
    def __init__(self, phase, state, draft=None):
        self.phase = phase
        self.state = state
        self.draft = draft

    async def get_response(
        self,
        system_instructions,
        input,
        model_settings,
        tools,
        output_schema,
        handoffs,
        tracing,
        **kwargs,
    ):
        seen = (
            any(isinstance(i, dict) and i.get("type") == "function_call_output" for i in input)
            if isinstance(input, list)
            else False
        )
        if tools and not seen:
            calls = []
            for tool in tools:
                args = {}
                if tool.name.startswith("delegate_"):
                    args = {"input": "Collect scoped evidence and return your findings."}
                if tool.name == "search_technical_documents":
                    args = {"query": "vibration temperature pressure"}
                calls.append(function_call(tool.name, args, call_id="call_" + uuid4().hex))
            items = calls
        else:
            items = [assistant_message(self.answer(), item_id="msg_" + uuid4().hex)]
        return ModelResponse(output=items, usage=Usage(), response_id=None)

    def answer(self):
        if self.phase == "plan":
            value = InvestigationPlan(
                specialists=list(SPECIALISTS),
                objective="Compare measured excursions with service records and documented equipment limits.",
            )
        elif self.phase in SPECIALISTS:
            records = [e for e in self.state.evidence.values() if e.source == self.phase]
            claims = []
            for e in records:
                if e.values.get("available") is False:
                    if e.tool != "get_maintenance_history":
                        continue
                    message = "No service records were supplied."
                elif "interpretation" in e.values:
                    if e.tool != "get_known_failure_modes":
                        continue
                    message = e.values["interpretation"]
                elif e.tool == "detect_anomalies" and "mean_residual" in e.values:
                    message = f"Mean flow was {e.values['mean_flow']:.3f} L/min against an expected {e.values['mean_expected']:.3f} L/min."
                elif e.tool == "detect_anomalies":
                    detail = ", ".join(e.values["channels"]) or "none"
                    message = f"Channels exceeding limits: {detail}. Missing channels: {', '.join(e.values['missing']) or 'none'}."
                elif e.tool == "search_technical_documents":
                    message = "Relevant manual entries: " + ", ".join(
                        d["id"] + " " + d["title"] for d in e.values["documents"]
                    )
                elif e.tool == "check_maintenance_schedule":
                    message = f"Service age is {e.values['elapsed_days']} days against a {e.values['interval_days']}-day interval."
                else:
                    continue
                claims.append(Claim(text=message, evidence_ids=[e.id]))
            cls = SPECIALISTS[self.phase].OUTPUT
            value = cls(**{next(iter(cls.model_fields)): claims})
        elif self.phase == "critic":
            value = review(self.draft, self.state.evidence)
        elif self.phase == "ticket":
            return "Decision recorded."
        else:
            value = diagnose(self.state.evidence)
        return value.model_dump_json()

    def stream_response(self, *args, **kwargs):
        raise NotImplementedError("ForgeMind streams its durable application event journal")
