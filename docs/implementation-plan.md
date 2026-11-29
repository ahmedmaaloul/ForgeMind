# Implementation checklist

| Phase | Deliverable | Verification |
| --- | --- | --- |
| 1 | Repository, SDK review, architecture and conventions | Inspect installed API and effective Git author |
| 2 | Typed evidence, seeded cases, scoped read tools and SQLite store | Dataset reproducibility, contracts and tools |
| 3 | Scripted offline model and live Responses adapter, parallel synthesis | Offline SDK integration |
| 4 | Bounded refinement, manager delegation, approval checkpoint | Interrupt, restore, reject and approve |
| 5 | FastAPI and durable event stream | API lifecycle and reconnect |
| 6 | Operator dashboard, workflow, report and benchmarks | Type check, build and browser smoke |
| 7 | Evaluator, failure tests and measured results | Pytest, coverage and CLI exports |
| 8 | Compose, CI, README and decisions | Clean-install checks and repository review |

## Design

One API process owns investigation tasks. SQLite stores snapshots, an ordered event journal and private SDK checkpoints. A restarted worker marks interrupted running tasks failed and retains pending approvals. Evaluation labels live outside the tool corpus. Agents receive a capability scoped to one scenario. Deterministic evidence and the report use stable IDs. The SDK owns model/tool turns and approval interruptions. Application code owns concurrency, budgets, evidence checks and transitions. A scripted SDK model exercises the same tool and persistence paths offline. Live model selection is explicit because account availability varies.

## SDK review

Reviewed the official introduction and guides for [agents](https://openai.github.io/openai-agents-python/agents/), [orchestration](https://openai.github.io/openai-agents-python/multi_agent/), [tools](https://openai.github.io/openai-agents-python/tools/), [guardrails](https://openai.github.io/openai-agents-python/guardrails/), [tracing](https://openai.github.io/openai-agents-python/tracing/) and [approval](https://openai.github.io/openai-agents-python/human_in_the_loop/). Inspected the installed signatures for Agent.as_tool, Runner.run, function_tool, RunConfig and RunState serialization, decisions and restoration.

Phases 1–2 checked. The empty repository resolved to the owner's Git identity. The locked SDK exposes native approval restoration. The seeded generator produced 25 windows across five assets. The initial deterministic tool and scope test passed.

Phases 3–4 checked. Eight tests passed through SDK planning, fan-out, nested manager tools, baseline, abstention and serialized approval/rejection. Rate-limit retries belong to the Responses adapter. Each agent gets a case-scoped capability and each run owns its ledger. Live provider behavior still requires an authorized integration run.

Phase 5 checked. Nine tests passed, including HTTP validation, restart with a pending approval and SSE cursor replay. One process owns running tasks. The API reads a durable journal for reconnects.

Phase 6 checked. The TypeScript check and optimized Next build passed. Chromium started an investigation, opened its report, approved a ticket, displayed measured benchmark results and navigated reports at 390 px without horizontal overflow. The production frontend proxies same-origin API and SSE requests.

Phase 7 checked. The offline suite passed 25 tests and skipped the opt-in paid test. Coverage was 99.11% over the deterministic domain, tools, orchestration, persistence and evaluation metric modules, and 94% across the backend. Tests cover malformed and invented references, unauthorized tool selection, modified manuals, concurrent investigations, timeouts, bounded retries and refinements, and checkpoint restoration failures. One benchmark repetition recorded 75 simulated investigations across the three modes. Live diagnostic accuracy and cost remain unmeasured.
