import pytest

from forgemind.domain.models import ApprovalDecision


@pytest.mark.parametrize("mode", ["parallel_workflow", "manager_tools", "single_agent"])
@pytest.mark.parametrize("decision", ["approved", "rejected"])
async def test_approval(service, make_run, mode, decision):
    s = make_run(mode=mode)
    await service.investigate(s)
    assert s.status == "waiting_for_approval", (s.error, service.store.events(s.id)[-5:])
    assert s.ticket_id is None and service.store.checkpoint(s.id)
    s = service.store.get(s.id)
    await service.resume(s, ApprovalDecision(decision=decision, reason="Test review"))
    assert s.status == "completed" and bool(s.ticket_id) == (decision == "approved")


async def test_abstention(service, make_run):
    s = make_run(case_id="SC-010")
    await service.investigate(s)
    assert s.status == "completed"
    assert s.report.critic_verdict.verdict == "insufficient_evidence"


async def test_pending_decision_can_resume_after_transient_restore_failure(
    service, make_run, monkeypatch
):
    from agents import RunState

    state = make_run()
    await service.investigate(state)
    decision = ApprovalDecision(decision="approved", reason="Review complete")

    async def fail_restore(*args, **kwargs):
        raise RuntimeError("unavailable")

    with monkeypatch.context() as patch:
        patch.setattr(RunState, "from_json", fail_restore)
        with pytest.raises(ValueError, match="resume failed"):
            await service.resume(state, decision)
    restored = service.store.get(state.id)
    assert restored.decision == decision and restored.ticket_id is None
    with pytest.raises(ValueError, match="different decision"):
        await service.resume(
            restored, ApprovalDecision(decision="rejected", reason="Different review")
        )
    await service.resume(restored, decision)
    assert restored.ticket_id and restored.report.approval_status == "approved"


@pytest.mark.parametrize("decision", ["approved", "rejected"])
async def test_ticket_review_after_switching_investigation_mode(service, make_run, decision):
    state = make_run()
    await service.investigate(state)
    # Ticket checkpoints are deterministic for both live and mock investigations.
    service.cfg.mock_mode = False
    assert service.client is None
    restored = service.store.get(state.id)
    await service.resume(restored, ApprovalDecision(decision=decision, reason="Operator review"))
    assert restored.report.approval_status == decision
    assert bool(restored.ticket_id) == (decision == "approved")
