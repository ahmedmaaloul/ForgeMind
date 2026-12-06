import asyncio
import json
from collections import defaultdict, deque
from time import monotonic
from typing import Annotated

from agents import Agent, ModelSettings, RunConfig, RunHooks, Runner, function_tool
from agents.exceptions import ModelBehaviorError
from agents.retry import ModelRetrySettings
from pydantic import Field

from forgemind.agents import critic, supervisor
from forgemind.domain.models import CriticVerdict, Diagnosis, InvestigationPlan, validate_references
from forgemind.engines.openai.evidence_schema import EvidenceOutputSchema
from forgemind.engines.openai.meter import Budget, LimitReached, metered_model
from forgemind.engines.openai.offline import SPECIALISTS, OfflineModel
from forgemind.prompts import BOUNDARY
from forgemind.tools.catalog import MAX_QUERY_LENGTH, TOOLS


class Hooks(RunHooks):
    def __init__(self, harness):
        self.h = harness
        self.starts = defaultdict(deque)

    async def on_agent_start(self, context, agent):
        self.starts[agent.name].append(monotonic())
        self.h.emit("agent_started", agent.name)

    async def on_agent_end(self, context, agent, output):
        self.finish(agent.name)
        self.h.emit("agent_completed", agent.name)

    def finish(self, name):
        start = self.starts[name].popleft() if self.starts[name] else None
        if start is not None:
            metrics = self.h.state.metrics.agent_latency_ms
            metrics[name] = metrics.get(name, 0) + (monotonic() - start) * 1000

    async def on_llm_start(self, context, agent, system_prompt, input_items):
        if self.h.state.mock:
            self.h.state.metrics.model_calls += 1


class Harness:
    def __init__(self, state, cfg, store, scope, client, slots, specialist_slots):
        self.state, self.cfg, self.store, self.scope = state, cfg, store, scope
        self.client = client
        self.specialist_slots = specialist_slots
        self.budget = Budget(state, cfg, slots)
        self.hooks = Hooks(self)
        self.run_config = RunConfig(
            workflow_name="ForgeMind investigation",
            group_id=state.id,
            tracing_disabled=state.mock or not cfg.enable_tracing,
            trace_include_sensitive_data=False,
        )
        self.draft = None

    def emit(self, kind, actor, detail=""):
        self.store.record(self.state, kind, actor, detail)

    def bounded_tool(self, tool, actor):
        invoke = tool.on_invoke_tool

        async def checked(context, arguments):
            if self.state.metrics.tool_calls >= self.cfg.max_tool_calls:
                raise LimitReached("Tool execution limit reached")
            self.state.metrics.tool_calls += 1
            self.emit("tool_called", actor, tool.name)
            result = await invoke(context, arguments)
            self.emit("tool_completed", actor, tool.name)
            return result

        tool.on_invoke_tool = checked
        return tool

    def read_tool(self, role, name):
        def collect(query):
            ev = self.scope.read(role, name, query)
            self.state.evidence[ev.id] = ev
            self.emit("evidence_collected", role, ev.id)
            return ev.model_dump_json()

        async def read():
            return collect("")

        async def search(query: Annotated[str, Field(max_length=MAX_QUERY_LENGTH)]):
            return collect(query)

        def search_error(context, error):
            if isinstance(error, ModelBehaviorError):
                return f"Provide a query string of at most {MAX_QUERY_LENGTH} characters."
            raise error

        is_search = name == "search_technical_documents"
        return function_tool(
            search if is_search else read,
            name_override=name,
            description_override=f"{name.replace('_', ' ')} for the current simulated asset and window.",
            failure_error_function=search_error if is_search else None,
        )

    def agent(self, phase):
        tools = []
        actor = phase
        if phase in SPECIALISTS:
            spec = SPECIALISTS[phase]
            instructions, output = spec.INSTRUCTIONS, spec.OUTPUT
            tools = [self.read_tool(phase, n) for n in TOOLS[phase]]
        elif phase == "plan":
            actor, instructions, output = "supervisor", supervisor.PLAN, InvestigationPlan
        elif phase == "critic":
            actor = "baseline" if self.state.mode == "single_agent" else "critic"
            instructions, output = critic.INSTRUCTIONS, CriticVerdict
        elif phase == "ticket":
            actor, instructions, output = (
                "approval",
                "Request the exact reviewed simulated inspection using the ticket tool once.",
                None,
            )

            @function_tool(needs_approval=True, failure_error_function=None)
            async def create_simulated_ticket() -> str:
                """Create the reviewed local simulation ticket after human approval."""
                if (
                    self.state.status != "resuming"
                    or not self.state.decision
                    or self.state.decision.decision != "approved"
                ):
                    raise ValueError("Human approval required")
                # Persistent ticket identity is the unique investigation ID.
                self.state.ticket_id = "SIM-" + self.state.id
                return self.state.ticket_id

            tools = [create_simulated_ticket]
        else:
            actor, instructions, output = "supervisor", supervisor.SYNTHESIS, Diagnosis
            if phase == "baseline":
                actor = "baseline"
                instructions = supervisor.BASELINE + instructions
                tools = [self.read_tool(r, n) for r, names in TOOLS.items() for n in names]
            if phase == "manager":
                instructions = supervisor.MANAGER + instructions
                tools = [self.delegate(role) for role in SPECIALISTS]
        name = (
            self.cfg.openai_critic_model
            if phase == "critic"
            and self.state.mode != "single_agent"
            and self.cfg.openai_critic_model
            else self.state.model
        )
        model = (
            OfflineModel(phase, self.state, self.draft)
            if self.state.mock or phase == "ticket"
            else metered_model(self.cfg.model_api, name, self.client, self.budget)
        )
        settings = ModelSettings(
            retry=ModelRetrySettings(max_retries=0),
            max_tokens=self.cfg.max_output_tokens,
            # Stored responses are a Responses API feature; other servers may reject the field.
            store=False if self.cfg.model_api == "responses" else None,
            tool_choice="required" if phase == "ticket" else None,
            parallel_tool_calls=False if phase == "ticket" else None,
        )
        if not self.state.mock and output and phase != "plan":

            def available_ids():
                return sorted(
                    ev.id
                    for ev in self.state.evidence.values()
                    if phase not in SPECIALISTS or ev.source == phase
                )

            output = EvidenceOutputSchema(output, available_ids)
        return Agent(
            name=actor,
            instructions=BOUNDARY + instructions,
            model=model,
            tools=[self.bounded_tool(t, actor) for t in tools],
            output_type=output,
            model_settings=settings,
            tool_use_behavior="stop_on_first_tool" if phase == "ticket" else "run_llm_again",
        )

    def delegate(self, role):
        async def extract(result):
            self.accept_finding(role, result.final_output)
            return result.final_output.model_dump_json()

        tool = self.agent(role).as_tool(
            "delegate_" + role,
            SPECIALISTS[role].INSTRUCTIONS,
            max_turns=self.cfg.max_agent_turns,
            hooks=self.hooks,
            run_config=self.run_config,
            custom_output_extractor=extract,
            failure_error_function=None,
        )
        invoke = tool.on_invoke_tool

        async def limited_delegate(context, arguments):
            async with self.specialist_slots:
                return await invoke(context, arguments)

        tool.on_invoke_tool = limited_delegate
        tool.timeout = self.cfg.agent_timeout_seconds
        tool.timeout_behavior = "raise_exception"
        return tool

    def accept_finding(self, role, value):
        result = SPECIALISTS[role].OUTPUT.model_validate(value)
        validate_references(
            result, {k: e for k, e in self.state.evidence.items() if e.source == role}
        )
        self.state.findings[role] = getattr(result, next(iter(type(result).model_fields)))

    async def run(self, phase, payload, *, raw=False):
        if phase == "ticket" and self.state.metrics.tool_calls >= self.cfg.max_tool_calls:
            raise LimitReached("Insufficient tool budget for a maintenance ticket")
        agent = self.agent(phase)
        try:
            async with asyncio.timeout(self.cfg.agent_timeout_seconds):
                result = await Runner.run(
                    agent,
                    json.dumps(payload, default=str),
                    hooks=self.hooks,
                    run_config=self.run_config,
                    max_turns=self.cfg.max_agent_turns,
                )
            if raw:
                if result.interruptions:
                    self.hooks.finish(agent.name)
                return result
            value = result.final_output  # Runner already parsed the declared Pydantic output.
            validate_references(value, self.state.evidence)
            return value
        except BaseException as exc:
            self.hooks.finish(agent.name)
            self.emit("agent_failed", agent.name, type(exc).__name__)
            raise
