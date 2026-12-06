# ForgeMind

ForgeMind is a local console for investigating industrial equipment anomalies. Given a window of simulated telemetry, agents compare sensor readings with service records and equipment manuals. An operator can follow the investigation, inspect the evidence behind each claim, and approve a proposed maintenance ticket.

[Live results](#live-results) · [Case studies](#case-studies) · [Digital twin](#digital-twin) · [Run locally](#run-locally) · [Architecture](docs/architecture.md)

![Fleet overview of the 25 live investigations: four of five assets need attention, and the electric motor's vibration reading of 5.87 mm/s sits above its 4.5 mm/s limit](docs/overview.png)

## Live results

The parallel workflow used the OpenAI Responses API with `gpt-6-luna` on 25 seeded scenarios across five equipment types. Each row in the results file represents one completed investigation.

| Measure | Result |
| --- | --- |
| Reports produced | 25 of 25 scenarios |
| Root causes matched against the scenario labels | 15 of 25 (60%) |
| Critic verdicts | 11 accepted · 8 still needed revision at the limit · 6 had insufficient evidence |
| Local inspection tickets approved | 11 |
| Model usage | 331 calls · estimated USD 0.17046 for the 25 reported runs |

The evaluator compares the leading cause codes with the expected set for each scenario. SC-001 was run separately before the remaining 24. The cost estimate uses recorded tokens and the configured rates. The screenshots reopen these recorded runs in the console with the engine offline. [Per-scenario results](benchmarks/live-portfolio.csv) · [Scoring rules](docs/evaluation.md)

## Case studies

### SC-008 · Conflicting compressor readings

Pressure peaked at **11.26 bar** against an **8.48-bar** limit. The reference gauge read nominal, but its calibration was unverified. The critic found insufficient evidence to establish the cause, and the investigation closed without a ticket.

![SC-008 report showing the pressure measurements, competing explanations and evidence links](docs/screenshots/pressure-evidence.png)

<details>
<summary><strong>SC-001 · Follow a vibration anomaly through the agent workflow</strong></summary>

The specialists found 11 motor vibration readings above the operating limit. The critic accepted the report with the root cause still unresolved. The screenshot shows the proposed inspection waiting for review.

![SC-001 workflow with three completed specialists, their findings and the pending inspection approval](docs/screenshots/live-workflow.png)

</details>

<details>
<summary><strong>SC-004 · Trace an approved inspection back to its evidence</strong></summary>

Bearing temperature and vibration rose together, and lubrication service was overdue. The report proposed an inspection. After approval, ForgeMind recorded the decision and issued a local simulated ticket.

![SC-004 maintenance review showing the approved inspection, cited records and simulated ticket ID](docs/screenshots/approved-inspection.png)

</details>

## Digital twin

The digital twin replays any seeded operating window on a procedural 3D model of the asset: an electric motor, hydraulic pump, compressor, bearing line or cooling unit. Each channel is tied to the component it is measured on. Shafts and fans turn in proportion to the recorded speed, the pressure gauge follows the reading, and a component with no signal goes dark and stops. Labels and the fault timeline under the scrubber mark every reading above its limit. **Jump to crossing** moves to the first reading over the limit. Space plays and pauses, and the arrow keys step one reading. The twin shows measurements only and never the evaluation labels, so diagnosis stays with the investigation.

Switch the twin to **Simulator** to inject a fault instead of replaying a recorded window. Pick bearing wear, lubrication failure, cooling fouling, shaft misalignment, pressure transducer drift or signal dropout, then a severity and an onset time, and press **Run simulation** to watch it develop. Small coupled physical models drive the channels, so a lubrication fault raises both temperature and vibration while transducer drift moves only the pressure reading. The same inputs and seed always produce the same window. `POST /api/v1/sandbox` computes each window on request and stores nothing. Simulated windows stay out of the 25 benchmark scenarios, and the agents never see them.

Switch to **Import** to replay your own readings. Upload a CSV with a `minute` column and the five channels. Commas, semicolons, decimal commas and extra columns are accepted, and empty cells count as missing readings. The server checks the file, lists every problem by row and column, and stores nothing. Every window, recorded, simulated or imported, downloads as CSV in the same format, so any of them works as a template.

![SC-008 replayed on the compressor twin, with receiver pressure at 11.26 bar against its 8.48-bar limit and the readings over the limit marked in red on the timeline](docs/screenshots/digital-twin.png)

## Run locally

With Docker and Compose 2.24+ installed, run this command from the repository root.

```sh
docker compose up
```

Open the [dashboard](http://localhost:3000) or [interactive API reference](http://localhost:8000/docs). The default engine runs locally without credentials. SQLite initializes on startup and persists in the Compose volume. Set `WEB_PORT` and `API_PORT` to change the published ports.

Select **New investigation**, choose **SC-001** and start a **parallel workflow**. Open **View report**, inspect the vibration evidence and review the proposed action. Approval creates a local ticket ID. Rejection requires a reason. **SC-005** exercises normal operation, **SC-008** presents conflicting instruments and **SC-010** has no usable readings. Open **Digital Twin**, choose **Compressor** and **SC-008**, then press **Jump to crossing** to watch the pressure pass its limit. Switch to **Simulator** and run a severe **Cooling fouling** fault to watch a temperature rise develop.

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

| Execution mode | Delegation and review |
| --- | --- |
| `single_agent` | One diagnostic role reads all eleven tools and self-reviews. This measures the cost and outcome of adding specialists. |
| `parallel_workflow` | The supervisor selects specialists. An asyncio task group runs them concurrently. The critic can send individual specialists back for more evidence. |
| `manager_tools` | The manager chooses specialist calls through native `Agent.as_tool()`. A separate critic reviews its synthesis. Delegation is experimental. |

## Development

The backend uses Python 3.12+, uv, FastAPI, Pydantic v2, SQLAlchemy and SQLite. The frontend uses Next.js, TypeScript, Tailwind, shadcn/ui, React Flow, Recharts and three.js through React Three Fiber. Use Node 24 for the frontend. [DESIGN.md](DESIGN.md) records the design system.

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

The local verification run passed 25 offline backend tests and two Chromium operator tests. Backend line coverage measured 94% overall and 99.11% across the deterministic domain, tools, workflow, persistence and scoring modules. The paid live test was skipped. The operator suite has since grown to three Chromium tests, including a digital twin replay.

The GitHub Actions workflow installs both lockfiles, checks reproducible dataset generation, runs Ruff and pytest, type-checks TypeScript and builds the frontend. It also runs the Chromium operator tests against the offline API and the production build, and builds and starts the Docker images the way a fresh clone does.

## Model configuration and budgets

Copy `.env.example` to `.env` for local overrides. For a deliberate live run, set `MOCK_MODE=false`, supply an API key and choose an exact Responses-compatible model ID with structured output and function-tool support. Live startup checks access to the selected model and optional critic model. Model access depends on the account, so the default model field is empty.

Set `MODEL_PRICING` to a JSON object mapping each selected model to its verified input and output prices in USD per million text tokens. The operator supplies these rates using current account pricing. Admission reserves a conservative text-input allowance and the configured output limit before dispatching concurrent requests. The estimator settles against returned usage and standard text rates. Discounts, cached-input pricing, taxes and billing adjustments are outside the estimate. Missing pricing blocks live execution. Unavailable usage and offline cost are displayed as unavailable.

### Run live on a local model

Live runs also work without an OpenAI account. Point ForgeMind at any OpenAI-compatible server, such as [Ollama](https://ollama.com), LM Studio or vLLM. Choose a model that supports tool calling and JSON-schema structured outputs, then set:

```sh
MOCK_MODE=false
OPENAI_BASE_URL=http://localhost:11434/v1   # http://host.docker.internal:11434/v1 from Docker
OPENAI_API_KEY=ollama                       # any non-empty value for servers that ignore keys
OPENAI_MODEL=qwen3:8b                       # an example; use the exact name your server lists
MODEL_API=chat_completions
MODEL_PRICING={"qwen3:8b":[0,0]}
```

Zero pricing is accepted only with a custom endpoint, and the token ceiling still applies. Tracing is refused with a custom endpoint, because traces upload to OpenAI. ForgeMind has not been benchmarked on local models, and small models may fail the structured-output and evidence checks more often.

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

See the [architecture notes](docs/architecture.md), [decision records](docs/adr), [implementation checklist](docs/implementation-plan.md), [design system](DESIGN.md) and [development commands](#development).

## License

ForgeMind is released under the [MIT License](LICENSE).
