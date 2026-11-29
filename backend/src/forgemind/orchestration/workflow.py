import asyncio

from forgemind.domain.models import DiagnosticReport


async def collect_specialists(h, plan_roles, incident, instruction):
    async def specialist(role):
        async with h.specialist_slots:
            return await h.run(
                role,
                {"incident": incident, "plan": h.state.plan.model_dump(), "revision": instruction},
            )

    async with asyncio.TaskGroup() as group:
        jobs = {role: group.create_task(specialist(role)) for role in plan_roles}
    for role, job in jobs.items():
        h.accept_finding(role, job.result())


async def investigate(h):
    s = h.state
    incident = s.incident.model_dump()
    instruction = []
    plan_roles = []
    if s.mode == "parallel_workflow":
        s.plan = await h.run("plan", incident)
        plan_roles = list(dict.fromkeys(s.plan.specialists))
    for iteration in range(h.cfg.max_refinement_iterations + 1):
        if s.mode == "parallel_workflow":
            await collect_specialists(h, plan_roles, incident, instruction)
        phase = {
            "parallel_workflow": "synthesis",
            "single_agent": "baseline",
            "manager_tools": "manager",
        }[s.mode]
        packet = {
            "incident": incident,
            "findings": {r: [c.model_dump() for c in claims] for r, claims in s.findings.items()},
            "evidence": [e.model_dump() for e in s.evidence.values()],
            "revision": instruction,
        }
        h.draft = await h.run(phase, packet)
        verdict = await h.run(
            "critic",
            {
                "diagnosis": h.draft.model_dump(),
                "evidence": [e.model_dump() for e in s.evidence.values()],
            },
        )
        h.emit(
            "critic_verdict_received",
            "baseline" if s.mode == "single_agent" else "critic",
            verdict.verdict,
        )
        if verdict.verdict != "needs_revision" or iteration == h.cfg.max_refinement_iterations:
            break
        s.metrics.refinements += 1
        instruction = verdict.revision_instructions
        plan_roles = verdict.revisit or plan_roles
        h.emit("refinement_started", "supervisor", str(iteration + 1))
    draft = h.draft.model_dump()
    if verdict.verdict != "accepted":
        draft["recommended_actions"] = []
    anomalies = len(draft["observed_anomalies"])
    action = bool(draft["recommended_actions"])
    s.report = DiagnosticReport(
        **draft,
        incident_summary=s.incident.summary,
        equipment_id=s.incident.equipment_id,
        severity="critical"
        if anomalies >= 2
        else "elevated"
        if anomalies or verdict.verdict != "accepted"
        else "nominal",
        supporting_evidence=list(s.evidence.values()),
        critic_verdict=verdict,
        approval_status="pending" if action else "not_required",
    )
    if action:
        result = await h.run("ticket", draft["recommended_actions"], raw=True)
        if (
            len(result.interruptions) != 1
            or result.interruptions[0].name != "create_simulated_ticket"
        ):
            raise ValueError("Expected exactly one ticket approval")
        return result.to_state().to_json()
    return None
