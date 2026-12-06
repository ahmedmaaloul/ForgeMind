import asyncio
import json

from agents import OpenAIChatCompletionsModel, OpenAIResponsesModel
from openai import RateLimitError


class LimitReached(ValueError):
    pass


class Budget:
    """Reserve before each concurrent request. Settle against provider-reported usage."""

    def __init__(self, state, settings, slots):
        self.metrics = state.metrics
        self.cfg = settings
        self.slots = slots
        self.tokens = 0
        self.dollars = 0.0

    def reserve(self, model, inputs, output):
        price = self.cfg.model_pricing.get(model)
        # Free local models may price at zero, but only on a custom endpoint, so a zero rate
        # can never switch off the dollar ceiling for a paid OpenAI model by mistake.
        free_allowed = bool(self.cfg.openai_base_url)
        if (
            not price
            or any(rate < 0 for rate in price)
            or (not free_allowed and any(rate == 0 for rate in price))
        ):
            raise LimitReached("Verified model pricing is required for live budgeting")
        cost = (inputs * price[0] + output * price[1]) / 1e6
        used = (self.metrics.input_tokens or 0) + (self.metrics.output_tokens or 0)
        if (
            used + self.tokens + inputs + output > self.cfg.max_run_tokens
            or (self.metrics.estimated_cost_usd or 0) + self.dollars + cost
            > self.cfg.max_run_budget_usd
        ):
            raise LimitReached("Run budget exhausted")
        self.tokens += inputs + output
        self.dollars += cost
        return cost

    def release(self, tokens, cost):
        self.tokens -= tokens
        self.dollars -= cost


class Metered:
    """Budget, retry and usage accounting around any SDK model's get_response."""

    def __init__(self, name, client, budget):
        super().__init__(name, client)
        self.budget = budget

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
        b = self.budget
        schema = output_schema.json_schema() if output_schema else {}
        wire = [
            system_instructions,
            input,
            schema,
            [(t.name, t.description, t.params_json_schema) for t in tools],
        ]
        # Conservative UTF-8 byte allowance including protocol overhead for text-only requests.
        bound = len(json.dumps(wire, default=str).encode()) + 2048
        output = b.cfg.max_output_tokens
        async with b.slots:
            cost = b.reserve(self.model, bound, output)
            try:
                for attempt in range(b.cfg.max_retries + 1):
                    b.metrics.model_calls += 1
                    try:
                        response = await super().get_response(
                            system_instructions,
                            input,
                            model_settings,
                            tools,
                            output_schema,
                            handoffs,
                            tracing,
                            **kwargs,
                        )
                        break
                    except RateLimitError:
                        if attempt == b.cfg.max_retries:
                            raise
                        b.metrics.retries += 1
                        await asyncio.sleep(0.25 * 2**attempt)
                usage = response.usage
                if not usage.total_tokens:
                    b.metrics.estimated_cost_usd = None
                    raise LimitReached("Provider usage unavailable")
                b.metrics.input_tokens = (b.metrics.input_tokens or 0) + usage.input_tokens
                b.metrics.output_tokens = (b.metrics.output_tokens or 0) + usage.output_tokens
                rates = b.cfg.model_pricing[self.model]
                b.metrics.estimated_cost_usd = (b.metrics.estimated_cost_usd or 0) + (
                    usage.input_tokens * rates[0] + usage.output_tokens * rates[1]
                ) / 1e6
                return response
            finally:
                b.release(bound + output, cost)


class MeteredResponses(Metered, OpenAIResponsesModel):
    """OpenAI's Responses API."""


class MeteredChatCompletions(Metered, OpenAIChatCompletionsModel):
    """Chat Completions, which most OpenAI-compatible servers (Ollama, vLLM) implement."""


def metered_model(api, name, client, budget):
    model = MeteredChatCompletions if api == "chat_completions" else MeteredResponses
    return model(name, client, budget)
