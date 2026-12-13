"""Reference integrity is exact. Semantic support is scored for coded hypotheses."""

from statistics import mean

from forgemind.domain.models import InvestigationState


def supports(hypothesis, evidence):
    records = [evidence[k] for k in hypothesis.evidence_ids if k in evidence]
    values = {e.tool: e.values for e in records}
    readings = values.get("detect_anomalies")
    if readings is None:
        return False
    channels = set(readings["channels"])
    changes = readings.get("trends", {})
    channels.update(k for k, v in changes.items() if v["direction"] == "rising")
    gauge = values.get("get_maintenance_history", {})
    match hypothesis.cause:
        case "pump_leakage":
            return "flow" in channels and readings.get("low_flow") is True
        case "normal":
            return (
                not channels
                and not readings["missing"]
                and all(v["direction"] == "steady" for v in changes.values())
            )
        case "bearing_degradation":
            return "vibration" in channels
        case "lubrication_failure":
            return {"temperature", "vibration"} <= channels and (
                values.get("check_maintenance_schedule", {}).get("overdue", False)
                or all(
                    changes.get(k, {}).get("direction") == "rising"
                    for k in ("temperature", "vibration")
                )
            )
        case "misalignment":
            return {"vibration", "power"} <= channels
        case "cooling_degradation":
            return "temperature" in channels
        case "sensor_malfunction":
            return "pressure" in channels and gauge.get("calibration_check") == "failed"
        case "insufficient_evidence":
            return bool(readings["missing"]) or (
                "pressure" in channels and gauge.get("reference_gauge") == "nominal"
            )
    return False


def refs(data):
    if isinstance(data, dict):
        for key, value in data.items():
            if key == "evidence_ids":
                yield from value
            else:
                yield from refs(value)
    elif isinstance(data, list):
        for value in data:
            yield from refs(value)


def score(state: InvestigationState, expected: dict):
    r = state.report
    complete = r is not None and state.status in ("completed", "waiting_for_approval")
    hypotheses = r.ranked_hypotheses if r else []
    codes = [h.cause for h in hypotheses]
    reference_ids = list(refs(r.model_dump(exclude={"supporting_evidence"}))) if r else []
    m = state.metrics
    return dict(
        id=state.id,
        scenario=state.incident.scenario_id,
        mode=state.mode,
        mock=state.mock,
        model=state.model,
        status=state.status,
        accuracy=int(complete and set(codes[: len(expected["causes"])]) == set(expected["causes"])),
        completion_rate=int(complete),
        failure_rate=int(not complete),
        evidence_validity=mean(k in state.evidence for k in reference_ids)
        if reference_ids
        else None,
        unsupported_claim_rate=mean(not supports(h, state.evidence) for h in hypotheses)
        if hypotheses
        else None,
        contradiction_detection=int(bool(r and r.contradictory_evidence))
        if expected["contradiction"]
        else None,
        abstention_accuracy=int(
            complete
            and (r.critic_verdict.verdict == "insufficient_evidence") == expected["abstain"]
        ),
        latency_ms=m.latency_ms,
        tokens=None
        if m.input_tokens is None or m.output_tokens is None
        else m.input_tokens + m.output_tokens,
        estimated_cost_usd=m.estimated_cost_usd,
        tool_calls=m.tool_calls,
        error=state.error,
    )


def percentile(values, q):
    ordered = sorted(values)
    pos = (len(ordered) - 1) * q
    lower = int(pos)
    return ordered[lower] + (ordered[min(lower + 1, len(ordered) - 1)] - ordered[lower]) * (
        pos - lower
    )


def aggregate(rows):
    result = []
    for mode, model, mock in sorted({(r["mode"], r["model"], r["mock"]) for r in rows}):
        group = [r for r in rows if (r["mode"], r["model"], r["mock"]) == (mode, model, mock)]
        summary = dict(mode=mode, model=model, mock=mock, n=len(group))
        for name in (
            "accuracy",
            "completion_rate",
            "evidence_validity",
            "unsupported_claim_rate",
            "contradiction_detection",
            "abstention_accuracy",
            "failure_rate",
            "tokens",
            "estimated_cost_usd",
            "tool_calls",
        ):
            values = [r[name] for r in group if r[name] is not None]
            key = {
                "tokens": "mean_tokens",
                "estimated_cost_usd": "mean_cost_usd",
                "tool_calls": "mean_tool_calls",
            }.get(name, name)
            summary[key] = mean(values) if values else None
        for q in (50, 95):
            summary[f"p{q}_ms"] = percentile([r["latency_ms"] for r in group], q / 100)
        result.append(summary)
    return result
