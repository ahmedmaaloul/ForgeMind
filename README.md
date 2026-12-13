# ForgeMind

**Learn Physical AI by investigating a motor fault.** Replay sensor readings on a 3D twin, find the moment vibration crosses its limit and test whether slowing down or scheduling service costs less.

I built ForgeMind to learn how much we can infer from a machine's measurements. You can run the experiments locally without a model key. The app includes pump measurements from a test rig, simulated NASA engine histories and recorded downtime at a wind farm. Equipment controls and tickets are simulated.

[Run locally](#run-locally) · [Contribute](CONTRIBUTING.md) · [Suggest an experiment](https://github.com/ahmedmaaloul/ForgeMind/issues/new?template=experiment.yml) · [CI results](https://github.com/ahmedmaaloul/ForgeMind/actions/workflows/ci.yml)

![A simulated motor bearing reaches 5.87 mm/s of vibration, above its 4.5 mm/s limit](docs/screenshots/home.png)

## Run locally

With Git, Docker and Compose 2.24+ installed, run the following.

```sh
git clone https://github.com/ahmedmaaloul/ForgeMind.git
cd ForgeMind
docker compose up --build
```

Open the [home page](http://localhost:3000) to replay a motor fault. Drag the timeline and select **Inspect in 3D** to open the twin at that reading. Select **Compare costs** to see how the rate of bearing wear changes the cheapest option over seven days. The example uses simulated readings and illustrative costs.

Go straight to the [fleet console](http://localhost:3000/fleet) or [interactive API reference](http://localhost:8000/docs). The default engine runs locally without credentials. SQLite initializes on startup and persists in the Compose volume. Set `WEB_PORT` and `API_PORT` to change the published ports.

### Try a maintenance decision

1. Open [Prognostics](http://localhost:3000/prognostics) and select engine 24. At cycle 186 the adaptive model estimates 24 remaining cycles, with a range of 12 to 36.
2. Select **Compare maintenance costs**. Under the example assumptions, planned service costs €2,200 over seven days. Continuing at full output costs €10,500. Switch to **Late** and see why continuing becomes the cheapest option.
3. Open [Industrial validation](http://localhost:3000/planning?view=history). Select turbine KEL05 and compare the largest miss with the estimate from the previous year.

The engine example illustrates how assumptions change a decision. The turbine data test stop durations separately. Neither experiment establishes savings at your site.

![Fleet overview showing four assets needing attention and motor vibration above its limit](docs/overview.png)

## Try a community experiment

Can you improve the remaining life estimate for the NASA engines? Start with [the calibration method](docs/prognostics.md). Change one assumption and compare the average error and interval coverage on the same 100 test engines. Include a case where your change made the estimate worse.

[Share your experiment](https://github.com/ahmedmaaloul/ForgeMind/issues/new?template=experiment.yml) or [open your first pull request](CONTRIBUTING.md). If ForgeMind helped you learn something, a star on [GitHub](https://github.com/ahmedmaaloul/ForgeMind) helps others discover it.

## Industrial validation

ForgeMind uses 269 stops from 2017 to estimate the duration of 224 stops in 2018 at the [Kelmarsh wind farm](https://doi.org/10.5281/zenodo.16807551). The **Median** estimate missed scheduled downtime by 1.31 hours per stop on average and forced outages by 0.82 hours. One outage accounted for 39.08 of the 88.29 recorded forced outage hours. Compare **Median** with **Average** to see how long stops affect the totals.

Select a turbine, inspect the largest errors and export the underlying stops. The field logs contain no invoices, so they cannot validate the planner's cost assumptions. [How to reproduce the comparison](docs/maintenance.md).

![Industrial validation with recorded stop durations and the largest estimation errors](docs/screenshots/validation.png)

## Maintenance planning

Open **Planning** to compare continued operation, reduced output, scheduled service and reduced output until service. Edit the service hour, costs and production assumptions. Inspect the cost breakdown, find the break even service quote and export all three sensitivity cases.

Start from a **Digital Twin** simulation to explore load, temperature, energy and assumed fault growth. Start from **Prognostics** to compare costs across the remaining life range for a simulated engine. The examples use illustrative prices and schedule no work. [Worked example and assumptions](docs/planning.md).

![Operating strategies and maintenance costs for a simulated bearing fault](docs/screenshots/planning.png)

## Prognostics

Explore 100 simulated test engines from the [NASA Ames turbofan dataset](https://doi.org/10.5281/zenodo.15346912). Move the observation slider to forecast degradation from an earlier cycle. Compare **Adaptive** with **Fleet** calibration, inspect the remaining life range and export the forecast as CSV.

At the final observation for each engine, mean absolute error was 15.05 cycles with adaptive calibration, 18.59 with the fleet reference and 30.88 using age alone. The adaptive range included the actual remaining life for 93 of the 100 simulated engines. These results apply only to FD001. [Method, uncertainty and reproduction](docs/prognostics.md).

![Degradation forecast and remaining life for simulated engine 24](docs/screenshots/prognostics.png)

## Hydraulic lab

Open **Hydraulic lab** and select cycle 1. Compare measured and expected flow, switch to **Residual** and inspect the five intervals. Choose **Investigate readings** to start a blind investigation. Open the report and follow a citation to see the values used. **View cycle** returns to the same case.

The lab contains 489 shuffled experimental cycles. Choose **Adaptive** to adjust the flow model using reference cycles at similar temperatures. The fixed reference remains the default because adaptation missed one leakage case in evaluation. In the validation panel, switch between withholding a cooler setting and withholding an accumulator pressure. The pressure model is sensitive to cooling conditions. It raised 146 false alarms in the first test and 12 in the second, each across the same 475 eligible cycles without leakage. These are exploratory detector results on one rig. [Method, exclusions and reproduction](docs/hydraulics.md).

![Hydraulic lab showing measured pump flow, expected flow and validation across cooler settings](docs/screenshots/hydraulics.png)

## Live results

The parallel workflow used the OpenAI Responses API with `gpt-6-luna` on 25 seeded scenarios across five equipment types. Each row in the results file represents one completed investigation.

| Measure | Result |
| --- | --- |
| Reports produced | 25 of 25 scenarios |
| Root causes matched against the scenario labels | 15 of 25 (60%) |
| Critic verdicts | 11 accepted · 8 still needed revision at the limit · 6 had insufficient evidence |
| Local inspection tickets approved | 11 |
| Model usage | 331 calls · estimated USD 0.17046 for the 25 reported runs |

The evaluator compares the leading cause codes with the expected set for each scenario. The first scenario ran separately before the remaining 24. The cost estimate uses recorded tokens and the configured rates. The screenshots reopen these recorded runs in the console with the engine offline. [Results by scenario](benchmarks/live-portfolio.csv) · [Scoring rules](docs/evaluation.md)

## Case studies

### Scenario 008 · Conflicting compressor readings

Pressure peaked at **11.26 bar** against a limit of **8.48 bar**. The reference gauge read nominal, but its calibration was unverified. The critic found insufficient evidence to establish the cause, and the investigation closed without a ticket.

![Scenario 008 report showing the pressure measurements, competing explanations and evidence links](docs/screenshots/pressure-evidence.png)

<details>
<summary><strong>Scenario 001 · Follow a vibration anomaly through the agent workflow</strong></summary>

The specialists found 11 motor vibration readings above the operating limit. The critic accepted the report with the root cause still unresolved. The screenshot shows the proposed inspection waiting for review.

![Scenario 001 workflow with three completed specialists, their findings and the pending inspection approval](docs/screenshots/live-workflow.png)

</details>

<details>
<summary><strong>Scenario 004 · Trace an approved inspection back to its evidence</strong></summary>

Bearing temperature and vibration rose together, and lubrication service was overdue. The report proposed an inspection. After approval, ForgeMind recorded the decision and issued a local simulated ticket.

![Scenario 004 maintenance review showing the approved inspection, cited records and simulated ticket ID](docs/screenshots/approved-inspection.png)

</details>

## Digital twin

The twin maps each channel to its component on a 3D motor, pump, compressor, bearing line or cooling unit. Shafts and fans follow the recorded speed. A component with no signal goes dark and stops. Space toggles playback and the arrow keys move one reading at a time.

1. **Recorded**. Select **Compressor** and scenario 008. Choose **Jump to crossing** to see pressure exceed its limit. Check the same readings against the [investigation report](#case-studies).
2. **Simulator**. Choose a fault, severity, onset and seed. Run a cooling fault to watch the temperature rise, or compare lubrication failure with transducer drift. The former raises temperature and vibration together. The latter affects only the pressure reading. The same inputs reproduce the same window.
3. **Import**. Download any window as a CSV template. Include `minute`, `vibration` in mm/s, `temperature` in °C, `pressure` in bar, `power` in kW and `speed` in rpm. Empty cells represent missing readings. The importer accepts commas, semicolons, tabs, decimal commas and extra columns.

The trend check compares the first 16 readings with the final six. Previewing a CSV or running `POST /api/v1/sandbox` saves nothing. **Investigate readings** saves the displayed measurements and report locally. Agents receive the readings without the injected fault settings. Live mode asks for confirmation before sharing measurements with the configured model service. These investigations stay separate from the 25 seeded scenarios.

For a guided investigation, select **New investigation**, choose scenario 001 and start a **parallel workflow**. Open **View report**, inspect the vibration evidence and review the proposed action. Approval creates a local ticket ID. Rejection requires a reason. Scenario 005 covers normal operation and scenario 010 has no usable readings.

![Scenario 008 replayed on the compressor twin, with receiver pressure at 11.26 bar against its limit of 8.48 bar and the readings over the limit marked in red on the timeline](docs/screenshots/digital-twin.png)

## How an investigation runs

```mermaid
flowchart LR
    UI[Next.js console] -->|HTTP and SSE| API[FastAPI]
    API --> Engine[AgentEngine]
    Engine --> SDK[OpenAI Agents SDK Runner]
    SDK --> Models[Responses API or deterministic model]
    SDK --> Tools[Python tools for one case]
    Tools --> Data[Selected readings and available reference records]
    Engine --> DB[(SQLite snapshots, events and checkpoints)]
    API --> DB
    CLI[Benchmark CLI] --> Engine
    CLI --> Labels[Answers reserved for evaluation]
    CLI --> Exports[JSON and CSV]
```

| Role | Responsibility |
| --- | --- |
| Supervisor | Select specialists, plan the investigation and synthesize a cited diagnosis from collected evidence. |
| Sensor intelligence | Retrieve time series, compare thresholds and use deterministic Python statistics for deviations and correlations. |
| Technical knowledge | Search a local manual corpus and identify documented signatures and reference incidents. |
| Maintenance intelligence | Retrieve available service records, intervals and earlier incidents for the selected equipment. |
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
| `single_agent` | One diagnostic role uses the available tools and reviews its own findings. This measures the cost and outcome of adding specialists. |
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

Local verification on 13 December 2026 passed **102 backend tests** and **18 Chromium tests**. The paid integration test was excluded. Ruff, TypeScript checks and the frontend production build passed.

GitHub Actions installs locked dependencies, checks seeded case generation, runs Ruff and pytest, checks TypeScript and builds the frontend. Chromium runs against the offline Docker stack from a fresh checkout. [Contributor guide](CONTRIBUTING.md).

## Model configuration and budgets

Copy `.env.example` to `.env` for local overrides. For a deliberate live run, set `MOCK_MODE=false`, supply an API key and choose a model ID that supports the Responses API, structured output and function calls. Live startup checks access to the selected model and optional critic model. Model access depends on the account, so the default model field is empty.

Set `MODEL_PRICING` to a JSON object mapping each selected model to its verified input and output prices in USD per million text tokens. The operator supplies these rates using current account pricing. Admission reserves a conservative allowance for input tokens and the configured output limit before dispatching concurrent requests. The estimator settles against returned usage and standard text rates. Discounts, pricing for cached inputs, taxes and billing adjustments are outside the estimate. Missing pricing blocks live execution. Unavailable usage and offline cost are displayed as unavailable.

### Run live on a local model

Live runs also work without an OpenAI account. Use a server that implements the OpenAI API, such as [Ollama](https://ollama.com), LM Studio or vLLM. The example below uses Chat Completions. Choose a model that supports tool calls and structured outputs with JSON Schema.

```sh
MOCK_MODE=false
OPENAI_BASE_URL=http://localhost:11434/v1   # http://host.docker.internal:11434/v1 from Docker
OPENAI_API_KEY=ollama                       # any value for servers that ignore keys
OPENAI_MODEL=qwen3:8b                       # use the exact name your server lists
MODEL_API=chat_completions
MODEL_PRICING={"qwen3:8b":[0,0]}
```

Zero pricing is accepted only with a custom endpoint, and the token ceiling still applies. Tracing is refused with a custom endpoint, because traces upload to OpenAI. ForgeMind has not been benchmarked on local models, and results depend on how reliably the model follows the output schema and cites evidence.

The environment file documents the turn and timeout limits for each agent, workflow timeout, tool count, concurrency, refinement limit, token allowance and dollar ceiling. The live adapter retries requests after rate limiting with bounded backoff. Other ambiguous provider errors end the run. The optional paid integration test additionally requires `FORGEMIND_ALLOW_PAID_TEST=yes`.

## Evaluation

```sh
make bench
cd backend
PYTHONPATH=src uv run python -m forgemind.evaluation.cli \
  --mode parallel_workflow --scenarios 10 --repetitions 2 \
  --max-budget 1 --output ../benchmarks
```

The CLI defaults to offline execution, even when the application is configured for live runs. `--mode all` compares the three modes. A live comparison additionally requires `--live` and an explicitly configured model. `--model` overrides the model for all roles, including the critic. `--max-budget` limits the aggregate estimated spend across the benchmark. The CLI writes one row per investigation to CSV and writes those rows plus mode summaries to JSON. The dashboard reads the most recent export. Rebuild the container to include a new local export.

The repository includes **75 mock investigations** across 25 cases, three modes and one repetition. These measurements exercise execution, scoring and reference validation. The deterministic model and fixtures encode related signatures, so the results cannot establish diagnostic performance for a live model. Inspect the [individual investigation records](benchmarks/results.csv) and [evaluation definitions](docs/evaluation.md).

## Observability and operator approval

The API assigns a correlation ID to each investigation. Structured events capture agent and tool lifecycles, evidence IDs, critic decisions, refinement and approvals. The SSE endpoint replays durable events after `Last-Event-ID` or an `after` cursor. Reopening a run reads its state. The console can follow an open approval through to the final operator decision. Metrics include latency by agent, tool and model calls, usage, retries and estimated cost. With `ENABLE_TRACING=true`, live SDK traces share the investigation ID as their group and exclude sensitive generation and tool payloads.

The ticket function requires operator approval. The API stores the SDK checkpoint on the server, accepts one human decision, restores the run and approves or rejects the exact interrupted call. A second application check protects the ticket tool. Ticket IDs are unique per investigation. The only effect is a local simulated record.

## Operating boundaries

1. **Equipment**. The five seeded assets use synthetic telemetry and local reference documents. All equipment operations are simulated.
2. **Evidence**. Each agent tool operates on one case and asset. ForgeMind checks reference documents against a digest manifest and validates evidence IDs against the current investigation. Specialists cannot approve actions or access the filesystem directly.
3. **Deployment**. The console assumes a single trusted local operator. Shared deployments need authentication, authorization, network access controls and protection for stored checkpoints.
4. **Recovery**. SQLite and one API process manage the lifecycle. A restart preserves approval checkpoints and marks interrupted investigations as failed.
5. **Confidence**. Confidence is qualitative. A valid citation and critic review cannot prove that every claim follows from the evidence.
6. **Agent framework**. ForgeMind ships the OpenAI SDK adapter. Other adapters can reuse the application protocol, tools, contracts, API and evaluator.

See the [architecture notes](docs/architecture.md), [decision records](docs/adr), [implementation checklist](docs/implementation-plan.md), [design system](DESIGN.md) and [development commands](#development).

## License and data sources

ForgeMind code is released under the [MIT License](LICENSE).

The derived hydraulic measurements in `datasets/hydraulics.json` are adapted from [Condition monitoring of hydraulic systems](https://doi.org/10.24432/C5CW21) by Nikolai Helwig, Eliseo Pignanelli and Andreas Schütze, ZeMA, via UCI under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The adaptation selects stable cycles, averages intervals and shuffles case order.

The derived engine trajectories in `datasets/prognostics.json` come from [NASA Ames turbofan simulations](https://doi.org/10.5281/zenodo.15346912), subset FD001, published by NASA under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The application includes transformed indices and evaluation summaries. [Processing and credits](docs/prognostics.md).

The selected stop intervals in `datasets/kelmarsh.csv` come from [Kelmarsh wind farm data, version 4](https://doi.org/10.5281/zenodo.16807551) by Charlie Plumley and Roberta Takeuchi, released by Cubico Sustainable Investments Ltd under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The adaptation normalizes timestamps and labels and adds source references.
