import asyncio
from time import monotonic

from agents import Runner, RunState, set_tracing_export_api_key
from openai import AsyncOpenAI

from forgemind.application.config import Settings
from forgemind.domain.models import ApprovalDecision, InvestigationState
from forgemind.engines.openai.harness import Harness
from forgemind.infrastructure.store import Store
from forgemind.orchestration.workflow import investigate
from forgemind.tools.catalog import Catalog


class SDKEngine:
    def __init__(self, cfg: Settings, store: Store, catalog: Catalog):
        self.cfg, self.store, self.catalog = cfg, store, catalog
        self.slots = asyncio.Semaphore(cfg.max_concurrent_agents)
        self.specialist_slots = asyncio.Semaphore(cfg.max_concurrent_agents)
        self.client = None

    async def setup(self) -> None:
        if self.cfg.mock_mode:
            return
        if not self.cfg.openai_api_key or not self.cfg.openai_model:
            raise ValueError("Live mode requires a key and an explicit model ID")
        if self.cfg.enable_tracing and self.cfg.openai_base_url:
            # Traces upload to OpenAI, which a local or third-party setup should not do silently.
            raise ValueError("Turn tracing off when using a custom model endpoint")
        self.client = AsyncOpenAI(
            api_key=self.cfg.openai_api_key.get_secret_value(),
            base_url=self.cfg.openai_base_url or None,
            max_retries=0,
        )
        if self.cfg.enable_tracing:
            set_tracing_export_api_key(self.cfg.openai_api_key.get_secret_value())
        for model in {self.cfg.openai_model, self.cfg.openai_critic_model or self.cfg.openai_model}:
            await self.client.models.retrieve(model)
            if model not in self.cfg.model_pricing:
                raise ValueError("Configure verified pricing for every selected model")

    def harness(self, state: InvestigationState) -> Harness:
        return Harness(
            state,
            self.cfg,
            self.store,
            self.catalog.scope(
                state.incident.scenario_id, state.incident.equipment_id, state.window
            ),
            self.client,
            self.slots,
            self.specialist_slots,
        )

    async def investigate(self, state: InvestigationState) -> None:
        start = monotonic()
        state.status = "running"
        self.store.record(state, "investigation_started", "workflow", expected="queued")
        try:
            async with asyncio.timeout(self.cfg.workflow_timeout_seconds):
                if state.mock != self.cfg.mock_mode:
                    raise ValueError("Investigation mode differs from the configured engine")
                checkpoint = await investigate(self.harness(state))
            state.status = "waiting_for_approval" if checkpoint else "completed"
            kind = "approval_requested" if checkpoint else "investigation_completed"
        except Exception as exc:
            state.report = None
            state.error = safe_error(exc)
            state.status = "failed"
            self.store.record(state, "guardrail_triggered", "workflow", state.error)
            kind, checkpoint = "investigation_failed", None
        state.metrics.latency_ms += (monotonic() - start) * 1000
        self.store.record(state, kind, "workflow", checkpoint=checkpoint)

    async def resume(self, state: InvestigationState, decision: ApprovalDecision) -> None:
        if state.decision and state.decision != decision:
            raise ValueError("A different decision was already recorded")
        if state.status != "waiting_for_approval":
            if state.status == "completed" and state.decision == decision:
                return
            raise ValueError("No pending approval")
        h = self.harness(state)
        checkpoint = self.store.checkpoint(state.id)
        start = monotonic()
        state.status = "resuming"
        state.decision = decision
        self.store.record(
            state,
            "approval_decided",
            "operator",
            decision.decision,
            expected="waiting_for_approval",
        )
        try:
            async with asyncio.timeout(
                min(self.cfg.agent_timeout_seconds, self.cfg.workflow_timeout_seconds)
            ):
                agent = h.agent("ticket")
                saved = await RunState.from_json(agent, checkpoint)
                (item,) = saved.get_interruptions()
                if item.name != "create_simulated_ticket":
                    raise ValueError("Unexpected approval tool")
                if decision.decision == "approved":
                    saved.approve(item)
                else:
                    saved.reject(item, rejection_message="Operator declined this action.")
                result = await Runner.run(
                    agent,
                    saved,
                    hooks=h.hooks,
                    run_config=h.run_config,
                    max_turns=self.cfg.max_agent_turns,
                )
                if result.interruptions or bool(state.ticket_id) != (
                    decision.decision == "approved"
                ):
                    raise ValueError("Ticket decision did not settle")
            state.report.approval_status = decision.decision
            state.status = "completed"
            state.metrics.latency_ms += (monotonic() - start) * 1000
            self.store.record(state, "investigation_completed", "workflow", checkpoint=None)
        except Exception as exc:
            # Keep the reviewed checkpoint and bind any retry to the recorded decision.
            state.status = "waiting_for_approval"
            state.ticket_id = None
            self.store.record(state, "agent_failed", "approval", safe_error(exc))
            raise ValueError("Approval resume failed; retry the recorded decision") from exc


def safe_error(error):
    if isinstance(error, BaseExceptionGroup):
        return safe_error(error.exceptions[0])
    if isinstance(error, ValueError) and type(error).__module__.startswith("forgemind"):
        return str(error)[:120]
    return type(error).__name__
