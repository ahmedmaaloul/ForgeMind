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

Phase 8 checked. Both lockfiles installed. Ruff, TypeScript and the optimized frontend build passed. Dataset regeneration produced byte-identical public data, manual digests and evaluator answers. The local Compose stack built and served the dashboard and API. This workspace's TLS inspection required its CA bundle during dependency installation. Non-root container users own the files they read. A browser regression test uncovered compression buffering on the SSE proxy. The API now serves that stream with identity encoding and no-transform, and Chromium completed approval while the stream remained open. Desktop and phone operator tests passed.

The console review removed duplicate headings, enlarged measurement labels and simplified the fleet summary. Keyboard users can inspect the chart data in a table. The original README screenshot showed an offline simulation.

All eight implementation phases have a local verification record. The hosted backend and frontend jobs also passed on main at `c8b3be5`. [GitHub Actions run](https://github.com/ahmedmaaloul/ForgeMind/actions/runs/46291542168)

At that revision, the backend suite passed 28 tests in simulation and skipped the opt-in live test.

On 2026-11-29, a single direct Responses request to `gpt-6-luna` returned the requested word `OK`. The API reported 13 input tokens and 17 output tokens. At the locally configured rates, the estimated cost was USD 0.0000098. The request used a synthetic prompt with retries disabled. ForgeMind continued serving the local simulation.

A live parallel SC-001 investigation reached document search and stopped with an SDK `UserError` before producing a report. The run recorded five model calls, 968 input tokens and 438 output tokens. The estimated cost for recorded usage was USD 0.0003158. Concurrent requests were cancelled, so this figure may omit provider usage. The run used a separate SQLite database.

An offline regression reproduced a document search failure with a 161-character query. The event journal did not retain the original query. The tool now exposes the 160-character limit and lets the agent correct invalid search arguments within its existing turn and budget limits. The offline suite passed 29 tests and skipped the paid test.

On 2026-11-29, a fresh live parallel SC-001 investigation at `4f4d5ff` produced a report and persisted its human approval checkpoint in a separate database. All three specialists finished. The critic accepted the report, and the report’s citations resolved against the 13 collected evidence records. The report identified 11 vibration excursions above 4.5 mm/s and ranked insufficient evidence first for the root cause. The run recorded 16 model calls, 27,369 input tokens, 10,992 output tokens and zero retries. Estimated cost at the configured rates was USD 0.0082329 against a USD 0.018 run ceiling.

The portfolio run on 2026-11-29 covered the remaining 24 scenarios once each through the live parallel workflow. All 24 produced reports. Recorded usage for the batch was 315 model calls and an estimated USD 0.1622278. With the earlier successful SC-001 run, the portfolio has 25 reports and 11 approved local tickets. The evaluator matched the expected root causes in 15 of 25 cases. This single-mode sample uses seeded fleet data. Multi-user deployment remains unverified. [Case-level results](../benchmarks/live-portfolio.csv)

On 2026-12-06, the console moved to shadcn/ui components and a premium minimal design recorded in [DESIGN.md](../DESIGN.md). A new digital twin route replays a seeded window on a procedural three.js model of each asset type. It shows measurements only and never the evaluation labels. The TypeScript check and the optimized Next build passed. Three Chromium operator tests passed against the production build and the offline API, including a twin replay. Layouts were checked at 390, 786 and 1440 pixels in both themes, with no horizontal overflow. The README screenshots were recaptured from copies of the two live databases, served with the engine offline. The offline backend suite passed 29 tests and skipped the opt-in paid test, and Ruff passed. The twin's stress mapping in `frontend/lib/twin.ts` is still a placeholder, so its heat, vibration and glow effects stay at baseline.

On 2026-12-06, the digital twin gained a sandbox simulator. `forgemind.simulation` couples speed, power, a first-order thermal lag, vibration and pump-law pressure, and injects bearing wear, lubrication failure, cooling fouling, misalignment, transducer drift or signal dropout at a chosen severity and onset. `POST /api/v1/sandbox` returns a deterministic window without storing it. The backend suite passed 66 tests and skipped the opt-in paid test. The 37 new tests cover determinism, every fault's signature on all five assets, healthy baselines across 50 seeds, dropout, input validation, SBX identifiers and the absence of SDK imports. Ruff passed. Four Chromium operator tests passed against the production build, including a simulated cooling fault. Regenerating the dataset left the corpus, digests and ground truth byte-identical. Agents cannot yet investigate simulated windows, because their tools close over a catalog case scope.

On 2026-12-06, operators gained three ways to go beyond the seeded data. The twin's Import source accepts a CSV of their own readings. `POST /api/v1/imports/telemetry` validates it, returns every problem by row and column, and stores nothing. Any window, including recorded ones, downloads as CSV in the same format. Live runs now accept any OpenAI-compatible server through `OPENAI_BASE_URL`, with `MODEL_API=chat_completions` for servers that do not implement the Responses API. Zero token pricing is accepted only on a custom endpoint, and tracing is refused there because traces upload to OpenAI. No live request to a local model was made, so local-model behaviour remains unverified. CI now runs the Chromium operator tests against the offline API and the production build, and builds and starts the Docker images. The offline backend suite passed 80 tests and skipped the opt-in paid test, and Ruff passed. Five Chromium operator tests passed locally against the production build with software WebGL. Dataset regeneration stayed byte-identical. The Docker images were not built locally because the Docker daemon was not running; CI builds them.

## Community release

On 13 December 2026, the home page added a motor replay and an interactive service cost comparison. The digital twin now supports investigations of imported and simulated readings. The hydraulic lab and engine experiments compare calibration methods. The wind farm benchmark tests duration estimates against a later year of recorded stops. See the [public guide](../README.md) for reproduction steps and limits.

The [release checks](https://github.com/ahmedmaaloul/ForgeMind/actions/runs/49139819951) passed on the public branch. They include 102 offline backend tests, 18 browser tests against Docker, dataset regeneration, formatting, type checks and the production build.
