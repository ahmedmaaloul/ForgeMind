import asyncio

import httpx
import pytest
from agents import ModelResponse, ModelSettings, OpenAIResponsesModel, Usage
from agents.models.interface import ModelTracing
from openai import AsyncOpenAI, RateLimitError

from forgemind.engines.openai.meter import Budget, LimitReached, MeteredResponses


async def test_responses_retry_and_accounting(service, make_run, monkeypatch):
    s = make_run()
    service.cfg.model_pricing = {"fixture": (1, 2)}
    budget = Budget(s, service.cfg, asyncio.Semaphore(1))
    client = AsyncOpenAI(api_key="unused-for-test", max_retries=0)
    model = MeteredResponses("fixture", client, budget)
    calls = 0

    async def respond(*args, **kwargs):
        nonlocal calls
        calls += 1
        if calls == 1:
            raise RateLimitError(
                "test",
                response=httpx.Response(
                    429, request=httpx.Request("POST", "https://example.invalid")
                ),
                body=None,
            )
        return ModelResponse(
            output=[],
            usage=Usage(input_tokens=50, output_tokens=10, total_tokens=60),
            response_id=None,
        )

    monkeypatch.setattr(OpenAIResponsesModel, "get_response", respond)
    await model.get_response("test", "test", ModelSettings(), [], None, [], ModelTracing.DISABLED)
    assert (
        s.metrics.retries == 1
        and s.metrics.model_calls == 2
        and s.metrics.estimated_cost_usd == pytest.approx(0.00007)
    )
    assert budget.tokens == 0
    with pytest.raises(LimitReached):
        budget.reserve("unknown", 1, 1)
    service.cfg.max_run_tokens = 10
    with pytest.raises(LimitReached):
        budget.reserve("fixture", 1, 1)
    await client.close()


def test_response_schema_tracks_evidence_between_tool_turns():
    from forgemind.domain.models import Diagnosis
    from forgemind.engines.openai.evidence_schema import EvidenceOutputSchema

    ledger = []
    schema = EvidenceOutputSchema(Diagnosis, lambda: list(ledger))

    def items(model):
        return model["$defs"]["DiagnosticHypothesis"]["properties"]["evidence_ids"]["items"]

    initial = schema.json_schema()
    assert "enum" not in items(initial)
    ledger.append("SC-001/detect_anomalies")
    assert items(schema.json_schema())["enum"] == ledger
    assert "enum" not in items(initial)


async def test_chat_completions_models_are_metered_like_responses(service, make_run, monkeypatch):
    from agents import OpenAIChatCompletionsModel

    from forgemind.engines.openai.meter import MeteredChatCompletions, metered_model

    s = make_run()
    service.cfg.model_pricing = {"local": (0.5, 1)}
    budget = Budget(s, service.cfg, asyncio.Semaphore(1))
    client = AsyncOpenAI(api_key="unused-for-test", max_retries=0)
    model = metered_model("chat_completions", "local", client, budget)
    assert isinstance(model, MeteredChatCompletions)
    assert isinstance(metered_model("responses", "local", client, budget), MeteredResponses)

    async def respond(*args, **kwargs):
        return ModelResponse(
            output=[],
            usage=Usage(input_tokens=100, output_tokens=20, total_tokens=120),
            response_id=None,
        )

    monkeypatch.setattr(OpenAIChatCompletionsModel, "get_response", respond)
    await model.get_response("test", "test", ModelSettings(), [], None, [], ModelTracing.DISABLED)
    assert s.metrics.model_calls == 1 and s.metrics.input_tokens == 100
    assert s.metrics.estimated_cost_usd == pytest.approx(0.00007)
    assert budget.tokens == 0
    await client.close()


def test_zero_pricing_needs_a_custom_endpoint(service, make_run):
    budget = Budget(make_run(), service.cfg, asyncio.Semaphore(1))
    service.cfg.model_pricing = {"free": (0, 0), "negative": (-1, 1)}
    with pytest.raises(LimitReached):
        budget.reserve("free", 1, 1)
    service.cfg.openai_base_url = "http://localhost:11434/v1"
    assert budget.reserve("free", 1, 1) == 0
    with pytest.raises(LimitReached):
        budget.reserve("negative", 1, 1)
    # The token ceiling still applies when the model is free.
    service.cfg.max_run_tokens = 1
    with pytest.raises(LimitReached):
        budget.reserve("free", 1, 1)


async def test_custom_endpoints_refuse_tracing_before_any_request():
    from pydantic import SecretStr

    from forgemind.application.config import Settings
    from forgemind.engines.openai.engine import SDKEngine
    from forgemind.infrastructure.store import Store
    from forgemind.tools.catalog import Catalog

    cfg = Settings(
        _env_file=None,
        mock_mode=False,
        openai_api_key=SecretStr("local"),
        openai_model="local",
        openai_base_url="http://localhost:11434/v1",
        model_api="chat_completions",
        enable_tracing=True,
        model_pricing={"local": (0, 0)},
    )
    engine = SDKEngine(cfg, Store("sqlite:///:memory:"), Catalog())
    with pytest.raises(ValueError, match="tracing"):
        await engine.setup()
    assert engine.client is None
