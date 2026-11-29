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
