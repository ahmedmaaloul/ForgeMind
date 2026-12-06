from pathlib import Path
from typing import Literal

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[4]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT / ".env", extra="ignore", allow_inf_nan=False)
    mock_mode: bool = True
    openai_api_key: SecretStr | None = None
    openai_model: str = ""
    openai_critic_model: str = ""
    # Any OpenAI-compatible server: Ollama, LM Studio, vLLM or a hosted router.
    openai_base_url: str | None = None
    # Servers that only implement Chat Completions need "chat_completions".
    model_api: Literal["responses", "chat_completions"] = "responses"
    max_agent_turns: int = Field(8, ge=1, le=50)
    max_refinement_iterations: int = Field(2, ge=0, le=5)
    workflow_timeout_seconds: float = Field(180, gt=0)
    agent_timeout_seconds: float = Field(50, gt=0)
    max_concurrent_agents: int = Field(3, ge=1, le=16)
    max_retries: int = Field(1, ge=0, le=3)
    max_tool_calls: int = Field(60, ge=1)
    max_run_tokens: int = Field(150000, ge=1)
    max_output_tokens: int = Field(3000, ge=1)
    max_run_budget_usd: float = Field(1, gt=0)
    # Verified operator-supplied per-million token rates by exact model ID.
    model_pricing: dict[str, tuple[float, float]] = {}
    database_url: str = "sqlite:///./forgemind.db"
    enable_tracing: bool = False
    benchmark_dir: Path = ROOT / "benchmarks"
