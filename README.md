# ForgeMind

ForgeMind investigates anomalies in a simulated industrial fleet. An operator selects an equipment window, follows the agents as they collect evidence, reviews the diagnosis and decides whether to create a simulated maintenance ticket. Each diagnostic claim links back to the measurements, manual entries or service records available in that investigation.

![Fleet overview after 25 live investigations on simulated telemetry, with five assets and zero pending approvals](docs/overview.png)

## Run locally

With Docker and Compose 2.24+ installed, run this command from the repository root.

```sh
docker compose up
```

Open the [dashboard](http://localhost:3000) or [interactive API reference](http://localhost:8000/docs). The default engine runs locally without credentials. SQLite initializes on startup and persists in the Compose volume. Set `WEB_PORT` and `API_PORT` to change the published ports.

Select **New investigation**, choose **SC-001** and start a **parallel workflow**. Open **View report**, inspect the vibration evidence and review the proposed action. Approval creates a local ticket ID. Rejection requires a reason. **SC-005** exercises normal operation, **SC-008** presents conflicting instruments and **SC-010** has no usable readings.

## How an investigation runs

```mermaid
flowchart LR
    UI[Next.js console] -->|HTTP and SSE| API[FastAPI]
    API --> Engine[AgentEngine]
    Engine --> SDK[OpenAI Agents SDK Runner]
    SDK --> Models[Responses API or deterministic model]
    SDK --> Tools[Case-scoped Python tools]
    Tools --> Data[Seeded telemetry, manuals and service records]
    Engine --> DB[(SQLite snapshots, events and checkpoints)]
    API --> DB
    CLI[Benchmark CLI] --> Engine
    CLI --> Labels[Evaluation-only answers]
    CLI --> Exports[JSON and CSV]
```

| Role | Responsibility |
| --- | --- |
| Supervisor | Select specialists, plan the investigation and synthesize a cited diagnosis from collected evidence. |
| Sensor intelligence | Retrieve time series, compare thresholds and use deterministic Python statistics for deviations and correlations. |
| Technical knowledge | Search a local manual corpus and identify documented signatures and reference incidents. |
| Maintenance intelligence | Retrieve work orders, service intervals, lifecycle information and earlier incidents. |
| Critic | Audit the proposed diagnosis, identify gaps and contradictions, consider alternatives and request targeted revision. |

```mermaid
flowchart TD
    I[Validate incident] --> P[Supervisor plan]
    P --> S[Sensor]
    P --> K[Knowledge]
    P --> M[Maintenance]
    S & K & M --> J[Validate references and join findings]
    J --> D[Supervisor draft]
    D --> C[Critic review]
    C -->|Revision and budget available| R[Rerun selected specialists]
    R --> J
    C --> F[Assemble reviewed report]
    F -->|Accepted proposed action| H[Persist SDK approval interruption]
    F -->|No action or unresolved diagnosis| End[Complete investigation]
    H -->|Approve| T[Resume and create simulated ticket]
    H -->|Reject| X[Resume and record rejection]
```

The application controls parallelism, lifecycle and the refinement ceiling. Every run owns a serializable state and evidence ledger. The model controls planning, specialist interpretation and synthesis in live mode. The offline model drives the same SDK tools and interruption paths with deterministic responses.

### Live portfolio results

ForgeMind produced 25 reports across the 25 seeded scenarios using `gpt-6-luna` and the parallel workflow. The leading cause codes matched the expected set on **15 of 25 cases (60%)** under the repository’s scoring rule. The critic accepted 11 reports, requested further revision on 8 at the refinement limit, and found insufficient evidence on 6. The 11 accepted reports led to approved local inspection tickets. These 25 runs recorded 331 model calls and an estimated USD 0.17046 at the configured token rates. SC-001 had been run separately before the other 24. [Per-scenario results](benchmarks/live-portfolio.csv) · [Scoring rules](docs/evaluation.md)

In SC-001, the specialists found 11 motor vibration readings above the operating limit. The critic accepted the report with the root cause still unresolved. This capture shows the proposed inspection awaiting review, before its ticket was approved.

![Live SC-001 workflow with three completed specialists, their findings and the pending inspection approval](docs/screenshots/live-workflow.png)

In SC-008, compressor pressure peaked at 11.26 bar against an 8.48-bar limit, while the reference gauge was recorded as nominal. Its calibration was unverified. The critic found the evidence insufficient to establish the cause, and the workflow closed the investigation without a ticket.

![SC-008 live diagnostic report showing pressure excursions, ranked explanations and evidence links](docs/screenshots/pressure-evidence.png)

In SC-004, bearing temperature and vibration rose together and lubrication service was overdue. The report proposed an inspection. After approval, ForgeMind recorded the decision and generated a local ticket ID.

![SC-004 maintenance review showing the approved inspection, cited records and simulated ticket ID](docs/screenshots/approved-inspection.png)

| Execution mode | Delegation and review |
| --- | --- |
| `single_agent` | One diagnostic role reads all eleven tools and self-reviews. This measures the cost and outcome of adding specialists. |
| `parallel_workflow` | The supervisor selects specialists. An asyncio task group runs them concurrently. The critic can send individual specialists back for more evidence. |
| `manager_tools` | The manager chooses specialist calls through native `Agent.as_tool()`. A separate critic reviews its synthesis. Delegation is experimental. |

## Development

The backend uses Python 3.12+, uv, FastAPI, Pydantic v2, SQLAlchemy and SQLite. The frontend uses Next.js, TypeScript, Tailwind, shadcn/ui component conventions, React Flow and Recharts. Use Node 24 for the frontend.

```sh
make setup             # install locked backend and frontend dependencies
make api               # terminal one, FastAPI on 8000
make web               # terminal two, Next.js on 3000
make data              # regenerate all 25 cases and the isolated answers
make lint              # Ruff and frontend type checking
make test              # offline backend tests and measured coverage
cd frontend && npm run build
```

To exercise the operator journey against a running mock stack, use the following commands from the frontend directory. `FORGE_WEB_URL` overrides the base URL. `CHROMIUM_PATH` selects an existing browser installation.

```sh
npx playwright install chromium
npm run test:e2e
```

The local verification run passed 25 offline backend tests and two Chromium operator tests. Backend line coverage measured 94% overall and 99.11% across the deterministic domain, tools, workflow, persistence and scoring modules. The paid live test was skipped.

The GitHub Actions workflow installs both lockfiles, checks reproducible dataset generation, runs Ruff and pytest, type-checks TypeScript and builds the frontend.

## Model configuration and budgets

Copy `.env.example` to `.env` for local overrides. For a deliberate live run, set `MOCK_MODE=false`, supply an API key and choose an exact Responses-compatible model ID with structured output and function-tool support. Live startup checks access to the selected model and optional critic model. Model access depends on the account, so the default model field is empty.

Set `MODEL_PRICING` to a JSON object mapping each selected model to its verified input and output prices in USD per million text tokens. The operator supplies these rates using current account pricing. Admission reserves a conservative text-input allowance and the configured output limit before dispatching concurrent requests. The estimator settles against returned usage and standard text rates. Discounts, cached-input pricing, taxes and billing adjustments are outside the estimate. Missing pricing blocks live execution. Unavailable usage and offline cost are displayed as unavailable.

The environment file documents the per-agent turn and timeout limits, workflow timeout, tool count, concurrency, refinement limit, token allowance and dollar ceiling. The live adapter retries rate-limit responses with bounded backoff. Other ambiguous provider errors end the run. The opt-in paid integration test additionally requires `FORGEMIND_ALLOW_PAID_TEST=yes`.

## Evaluation

```sh
make bench
cd backend
PYTHONPATH=src uv run python -m forgemind.evaluation.cli \
  --mode parallel_workflow --scenarios 10 --repetitions 2 \
  --max-budget 1 --output ../benchmarks
```

The CLI defaults to offline execution, even on a live-configured installation. `--mode all` compares the three modes. A live comparison additionally requires `--live` and an explicitly configured model. `--model` overrides the model for all roles, including the critic. `--max-budget` limits the aggregate estimated spend across the benchmark. The CLI writes one row per investigation to CSV and writes those rows plus mode summaries to JSON. The dashboard reads the most recent export. Rebuild the container to include a new local export.

The checked-in run contains **75 mock investigations** across 25 cases, three modes and one repetition. These measurements exercise execution, scoring and reference validation. The deterministic model and fixtures encode related signatures, so the results cannot establish diagnostic performance for a live model. Inspect the [per-investigation records](benchmarks/results.csv) and [evaluation definitions](docs/evaluation.md).

## Observability and operator approval

The API assigns a correlation ID to each investigation. Structured events capture agent and tool lifecycles, evidence IDs, critic decisions, refinement and approvals. The SSE endpoint replays durable events after `Last-Event-ID` or an `after` cursor. Reopening a run reads its state. The console can follow an open approval through to the final operator decision. Metrics include latency by agent, tool and model calls, usage, retries and estimated cost. With `ENABLE_TRACING=true`, live SDK traces share the investigation ID as their group and exclude sensitive generation and tool payloads.

A deterministic ticket-request step invokes a native approval-required SDK function. The API stores the SDK checkpoint server-side, accepts one human decision, restores the run and approves or rejects the exact interrupted call. A second application check protects the ticket tool. Ticket IDs are unique per investigation. The only effect is a local simulated record.

## Operating boundaries

- The application contains synthetic telemetry and local reference documents for five equipment types. All equipment operations are simulated.
- Agent tools receive one case and equipment scope. The document corpus has a reviewed digest manifest. Evidence IDs are validated against the current ledger. Approval and filesystem capabilities are absent from specialist tools.
- The UI and API assume a single trusted local operator. Network-facing use needs authentication, authorization, ingress controls and protection for stored checkpoints.
- SQLite and a single API process own the lifecycle. A restart preserves approval checkpoints and marks interrupted investigations failed. Run histories and payload sizes suit a small local fleet.
- Confidence is a qualitative assessment. Citation integrity, deterministic support checks and critic review cannot prove that every natural-language claim follows from the evidence.
- A future Google ADK adapter can implement the same application protocol and reuse the tools, contracts, API and evaluator. V1 ships the OpenAI SDK adapter.

See the [architecture notes](docs/architecture.md), [decision records](docs/adr), [implementation checklist](docs/implementation-plan.md) and [contributor commands](CLAUDE.md).
